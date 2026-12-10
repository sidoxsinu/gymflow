import { analyzerSnapshotSchema, PUBLISH_INTERVAL_MS, publicMachineSchema } from '../../../shared/api.js';
import type { Mode, PublicMachine } from '../../../shared/api.js';
import type { EquipmentConfig, EquipmentEvent, ManualReport, Observation, ObservedUtilization, Zone } from '../../../shared/domain.js';
import { cameraError, enumerateCameras, openCamera } from '../cameras/media.js';
import type { CameraRuntime } from '../cameras/media.js';
import { loadDetector } from '../detection/detector.js';
import type { PersonDetector } from '../detection/detector.js';
import { defaultConfig, normalizeConfig, readConfig, saveConfig } from '../equipment/config.js';
import { DEFAULT_THRESHOLDS, fuseEvidence, publicState, reduceEquipment } from '../occupancy/engine.js';
import type { MachineMemory } from '../occupancy/engine.js';
import { observeZone } from '../occupancy/engine.js';

export class OwnerSession {
  config: EquipmentConfig;
  error: string | null;
  storageWarning: string | null = null;
  devices: MediaDeviceInfo[] = [];
  cameras = new Map<string, CameraRuntime>();
  machines: PublicMachine[] = [];
  events: EquipmentEvent[] = [];
  utilization: ObservedUtilization[] = [];
  mode: Mode = 'live';
  modelState = 'Not loaded';
  publishing = false;
  publisherState = 'Not connected';
  selectedCameraId: string | null = null;
  selectedEquipmentId: string | null = null;
  setupOpen = true;
  busy = false;
  private listeners = new Set<() => void>();
  private observations = new Map<string, Observation>();
  private memories = new Map<string, MachineMemory>();
  private reports = new Map<string, ManualReport>();
  private detector: PersonDetector | null = null;
  private loading: Promise<void> | null = null;
  private active = false;
  private generation = 0;
  private evidenceEpoch = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  private inferTimer: ReturnType<typeof setTimeout> | null = null;
  private inFlight = false;
  private roundRobin = 0;
  private token = '';
  private producerSessionId = crypto.randomUUID();
  private sequence = 0;
  private lastPublishAt = -Infinity;
  private publishedSignature = '';
  private publishRequest: AbortController | null = null;
  private lastTickAt = performance.now();
  private totalById = new Map<string, { known: number; occupied: number; unknown: number }>();
  private readonly deviceChange = () => {
    const generation = this.generation;
    void navigator.mediaDevices.enumerateDevices().then((devices) => {
      if (!this.active || generation !== this.generation) return;
      this.devices = devices.filter((device) => device.kind === 'videoinput');
      for (const camera of this.cameras.values()) {
        if (camera.deviceId && !this.devices.some((device) => device.deviceId === camera.deviceId)) this.stopCamera(camera.id);
      }
      this.notify();
    }).catch(() => { if (this.active) { this.error = 'Camera list changed but could not be refreshed. Check permissions and retry.'; this.notify(); } });
  };

  constructor() {
    let loaded;
    try { loaded = readConfig(localStorage); }
    catch { loaded = { config: defaultConfig(), error: 'Local storage is unavailable. Configuration works in memory only for this tab.' }; }
    this.config = loaded.config; this.error = loaded.error;
    this.machines = this.config.equipment.map((machine) => ({ ...machine, status: 'unknown', conflict: false,
      source: 'none', reason: 'No fresh camera evidence; demo registry only', lastObservedAgeMs: null }));
  }
  subscribe(listener: () => void) { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  notify() { for (const listener of this.listeners) listener(); }
  mount() {
    this.active = true; this.lastTickAt = performance.now();
    this.timer = setInterval(() => this.tick(), 250);
    navigator.mediaDevices?.addEventListener?.('devicechange', this.deviceChange);
    this.scheduleInference();
  }
  dispose() {
    this.active = false; this.generation++; this.publishing = false; this.token = '';
    if (this.timer) clearInterval(this.timer);
    if (this.inferTimer) clearTimeout(this.inferTimer);
    navigator.mediaDevices?.removeEventListener?.('devicechange', this.deviceChange);
    this.publishRequest?.abort();
    for (const camera of this.cameras.values()) camera.stop();
    this.cameras.clear(); this.observations.clear(); this.reports.clear(); this.memories.clear();
    if (!this.inFlight) { this.detector?.dispose(); this.detector = null; }
  }
  async refreshDevices() {
    const generation = this.generation;
    this.busy = true; this.error = null; this.notify();
    try {
      const devices = await enumerateCameras();
      if (generation === this.generation && this.active) this.devices = devices;
    } catch (error) { if (this.active) this.error = cameraError(error); }
    finally { this.busy = false; this.notify(); }
  }
  async ensureDetector() {
    if (this.detector) return;
    if (this.loading) return this.loading;
    const generation = this.generation;
    this.modelState = 'Loading pretrained person detector…'; this.notify();
    this.loading = (async () => {
      try {
        const detector = await loadDetector();
        if (!this.active || generation !== this.generation) { detector.dispose(); return; }
        this.detector = detector; this.modelState = 'COCO-SSD ready · person detection only'; this.error = null;
      } catch {
        if (this.active && generation === this.generation) {
          this.modelState = 'Model unavailable';
          this.error = 'Could not load person detector. Connect the Mac to internet for the first model download, then retry. Camera states remain UNKNOWN.';
        }
      } finally { this.loading = null; this.notify(); }
    })();
    return this.loading;
  }
  async addCamera(slotId: string, name: string, input: { deviceId: string } | { file: File }) {
    if (!['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)) {
      this.error = 'Open the owner console on Mac localhost to capture private camera footage.'; this.notify(); return;
    }
    if (this.busy) return;
    if ('deviceId' in input && [...this.cameras.values()].some((camera) => camera.deviceId === input.deviceId)) {
      this.error = 'This physical camera is already active. Select a distinct source.'; this.notify(); return;
    }
    const id = slotId || `C-${crypto.randomUUID()}`;
    if (this.cameras.has(id)) { this.error = 'Stop the selected camera slot before reconnecting it.'; this.notify(); return; }
    if (this.config.cameras.length >= 16 && !slotId) { this.error = 'Maximum 16 configured camera slots'; this.notify(); return; }
    const generation = this.generation;
    this.busy = true; this.error = null; this.notify();
    try {
      const runtime = await openCamera(id, name || `Camera ${this.config.cameras.length + 1}`, input, () => this.invalidateCamera(id));
      if (!this.active || generation !== this.generation) { runtime.stop(); return; }
      this.cameras.set(id, runtime);
      this.updateConfig({ ...this.config, cameras: [...this.config.cameras.filter((camera) => camera.id !== id), { id, name: runtime.name, mode: runtime.mode }] });
      this.selectedCameraId = id; this.setupOpen = true;
      void this.ensureDetector();
    } catch (error) { if (this.active) this.error = cameraError(error); }
    finally { this.busy = false; this.notify(); }
  }
  stopCamera(id: string) {
    this.cameras.get(id)?.stop(); this.cameras.delete(id); this.invalidateCamera(id);
    this.tick();
  }
  removeCameraSlot(id: string) {
    this.stopCamera(id);
    this.updateConfig({ ...this.config, cameras: this.config.cameras.filter((camera) => camera.id !== id), zones: this.config.zones.filter((zone) => zone.cameraId !== id) });
  }
  invalidateCamera(id: string) {
    const affected = new Set(this.config.zones.filter((zone) => zone.cameraId === id).map((zone) => zone.equipmentId));
    for (const [zoneId, observation] of this.observations) if (observation.cameraId === id) this.observations.delete(zoneId);
    const now = performance.now();
    for (const equipmentId of affected) {
      const otherCoverage = [...this.observations.values()].some((observation) => observation.equipmentId === equipmentId
        && observation.evidence !== 'unknown' && now >= observation.observedAtMs && now - observation.observedAtMs < DEFAULT_THRESHOLDS.observationTtlMs
        && (this.mode === 'mixed-demo' || observation.mode === this.mode));
      if (!otherCoverage) this.memories.delete(equipmentId);
    }
    this.evidenceEpoch++; this.tick(); this.notify();
  }
  setObstructed(id: string, obstructed: boolean) {
    const camera = this.cameras.get(id);
    if (camera) { camera.obstructed = obstructed; this.invalidateCamera(id); this.tick(); }
  }
  updateConfig(next: EquipmentConfig) {
    let validated: EquipmentConfig;
    try {
      validated = normalizeConfig(next);
    } catch {
      this.error = 'Configuration is invalid. Check names, IDs and rectangle bounds; the working configuration was kept.';
      this.notify(); return;
    }
    this.config = validated;
    this.observations.clear(); this.memories.clear(); this.evidenceEpoch++;
    this.error = null;
    // An edit invalidates evidence even if storage is denied or full.
    this.tick();
    try { saveConfig(validated, localStorage); this.storageWarning = null; }
    catch { this.storageWarning = 'Configuration updated in memory only; local storage is unavailable. Keep this tab open or retry saving.'; }
    this.notify();
  }
  saveZone(zone: Zone) {
    if (this.config.zones.some((item) => item.id !== zone.id && item.cameraId === zone.cameraId && item.equipmentId === zone.equipmentId)) {
      this.error = 'This camera already has a zone for that equipment. Edit or redraw its existing rectangle.'; this.notify(); return;
    }
    this.updateConfig({ ...this.config, zones: [...this.config.zones.filter((item) => item.id !== zone.id), zone] });
  }
  setMode(mode: Mode) {
    if (this.mode === mode) return;
    this.mode = mode; this.observations.clear(); this.memories.clear(); this.reports.clear();
    this.events = []; this.utilization = []; this.totalById.clear(); this.lastTickAt = performance.now();
    this.evidenceEpoch++; this.tick();
  }
  report(id: string, status: 'available' | 'occupied') {
    if (!this.publishing) { this.error = 'Connect the owner write key before making a staff report.'; this.notify(); return; }
    if (!this.config.equipment.some((machine) => machine.id === id)) return;
    const now = performance.now();
    this.reports.set(id, { equipmentId: id, status, createdAtMs: now, expiresAtMs: now + 120_000, reason: 'Staff verified report' });
    this.tick();
  }
  clearReport(id: string) { this.reports.delete(id); this.tick(); }
  connect(token: string) {
    if (!/^[A-Za-z0-9_-]{32,256}$/.test(token)) { this.error = 'Enter the analyzer key from the Mac .env file.'; this.notify(); return; }
    this.token = token; this.publishing = true; this.publisherState = 'Connecting…';
    this.lastPublishAt = -Infinity; this.publishedSignature = ''; this.error = null;
    this.tick();
  }
  disconnect() { this.publishing = false; this.token = ''; this.publishRequest?.abort(); this.publishRequest = null; this.publisherState = 'Disconnected'; this.notify(); }
  reset() {
    for (const camera of this.cameras.values()) camera.stop();
    this.cameras.clear(); this.reports.clear(); this.events = []; this.totalById.clear(); this.utilization = [];
    this.updateConfig(defaultConfig()); this.lastTickAt = performance.now(); this.tick();
  }
  private scheduleInference() {
    if (!this.active) return;
    this.inferTimer = setTimeout(() => { void this.infer(); }, 120);
  }
  private async infer() {
    if (!this.active) return;
    const detector = this.detector;
    const candidates = [...this.cameras.values()].filter((camera) => !camera.stopped && !camera.obstructed);
    const camera = candidates.length ? candidates[this.roundRobin++ % candidates.length] : undefined;
    if (!camera || !detector || camera.video.paused || camera.video.readyState < 2 || camera.video.currentTime === camera.processedTime) {
      this.scheduleInference(); return;
    }
    const now = performance.now();
    if (!camera.video.requestVideoFrameCallback) camera.frameAt = now;
    if (camera.frameAt === null || now - camera.frameAt >= DEFAULT_THRESHOLDS.observationTtlMs) { this.scheduleInference(); return; }
    const observedAt = camera.frameAt;
    const videoTime = camera.video.currentTime;
    if (videoTime < camera.processedTime) this.invalidateCamera(camera.id);
    camera.processedTime = videoTime;
    const epoch = this.evidenceEpoch; const generation = this.generation;
    this.inFlight = true;
    try {
      const boxes = await detector.detect(camera.video);
      if (!this.active || generation !== this.generation || camera.stopped || camera.obstructed || epoch !== this.evidenceEpoch) return;
      camera.boxes = boxes; camera.health = 'online'; camera.error = null;
      camera.inferenceFps = 1000 / Math.max(1, performance.now() - now + 120 * Math.max(1, candidates.length));
      for (const zone of this.config.zones.filter((item) => item.cameraId === camera.id)) {
        this.observations.set(zone.id, observeZone(zone, boxes, !camera.obstructed, observedAt, camera.mode));
      }
      this.tick();
    } catch {
      camera.health = 'degraded'; camera.error = 'Person inference failed. Retry model or source; equipment is UNKNOWN.';
      this.invalidateCamera(camera.id);
    } finally {
      this.inFlight = false;
      if (!this.active || generation !== this.generation) { detector.dispose(); if (this.detector === detector) this.detector = null; }
      this.scheduleInference();
    }
  }
  private tick() {
    if (!this.active) return;
    const now = performance.now();
    // A long suspended-tab interval has no reliable observations; never count it as occupied/free time.
    const elapsed = Math.max(0, now - this.lastTickAt) / 1000;
    for (const previous of this.machines) {
      const totals = this.totalById.get(previous.id) ?? { known: 0, occupied: 0, unknown: 0 };
      if (elapsed > 5 || previous.status === 'unknown') totals.unknown += elapsed;
      else { totals.known += elapsed; if (previous.status === 'occupied') totals.occupied += elapsed; }
      this.totalById.set(previous.id, totals);
    }
    this.lastTickAt = now;
    for (const camera of this.cameras.values()) {
      if (camera.obstructed || camera.video.paused || camera.frameAt === null || now - camera.frameAt >= DEFAULT_THRESHOLDS.observationTtlMs) {
        camera.health = camera.stopped ? 'offline' : 'degraded'; camera.boxes = [];
        for (const [id, observation] of this.observations) if (observation.cameraId === camera.id) this.observations.delete(id);
      }
    }
    const observations = [...this.observations.values()];
    this.machines = this.config.equipment.map((equipment) => {
      const candidate = fuseEvidence(equipment.id, observations, this.reports.get(equipment.id), now, this.mode);
      const memory = reduceEquipment(this.memories.get(equipment.id), candidate, now);
      this.memories.set(equipment.id, memory);
      const next = publicState(equipment, candidate, memory);
      const previous = this.machines.find((machine) => machine.id === equipment.id)?.status ?? 'unknown';
      if (next.status !== previous) this.events.push({ id: crypto.randomUUID(), equipmentId: equipment.id,
        previous, status: next.status, atMs: Date.now(), reason: next.reason, mode: this.mode });
      return next;
    });
    this.events = this.events.slice(-200);
    this.utilization = this.machines.map((machine) => {
      const totals = this.totalById.get(machine.id) ?? { known: 0, occupied: 0, unknown: 0 };
      return { equipmentId: machine.id, mode: this.mode, knownSeconds: totals.known, occupiedSeconds: totals.occupied,
        unknownSeconds: totals.unknown, utilization: totals.known ? totals.occupied / totals.known : null,
        coverage: totals.known + totals.unknown ? totals.known / (totals.known + totals.unknown) : null };
    });
    for (const [id, report] of this.reports) if (report.expiresAtMs <= now) this.reports.delete(id);
    void this.publish(now);
    this.notify();
  }
  private async publish(now: number) {
    if (!this.publishing || this.publishRequest) return;
    const signature = JSON.stringify(this.machines.map(({ id, status, source, conflict }) => ({ id, status, source, conflict }))) + this.mode;
    if (signature === this.publishedSignature && now - this.lastPublishAt < PUBLISH_INTERVAL_MS) return;
    let body;
    try { body = analyzerSnapshotSchema.parse({ protocolVersion: 1, producerSessionId: this.producerSessionId,
      sequence: ++this.sequence, mode: this.mode, machines: this.machines.map((machine) => publicMachineSchema.parse(machine)) }); }
    catch { this.error = 'Equipment metadata failed validation; check names and configuration.'; this.notify(); return; }
    const controller = new AbortController(); this.publishRequest = controller;
    const timeout = setTimeout(() => controller.abort(), 3_000);
    try {
      const response = await fetch('/api/analyzer/snapshot', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${this.token}` },
        body: JSON.stringify(body), signal: controller.signal });
      if (!response.ok) {
        if (response.status === 401) { this.publishing = false; this.token = ''; this.error = 'Owner key rejected. Enter the current server analyzer key.'; this.publisherState = 'Key rejected'; this.notify(); return; }
        if (response.status === 409) throw new Error('Another analyzer is active. Stop it, wait six seconds, and reconnect.');
        throw new Error(`Relay rejected snapshot (${response.status})`);
      }
      if (!this.active || !this.publishing) return;
      this.lastPublishAt = performance.now(); this.publishedSignature = signature;
      this.publisherState = 'Publishing occupancy metadata'; this.error = null;
    } catch (error) {
      if (this.active && this.publishing) {
        this.lastPublishAt = performance.now(); this.publishedSignature = signature;
        this.publisherState = 'Relay unavailable'; this.error = error instanceof Error ? error.message : 'Relay unavailable';
      }
    } finally { clearTimeout(timeout); if (this.publishRequest === controller) this.publishRequest = null; this.notify(); }
  }
}
