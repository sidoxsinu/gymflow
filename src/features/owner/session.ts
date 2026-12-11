import { analyzerSnapshotSchema, PUBLISH_INTERVAL_MS, publicMachineSchema } from '../../../shared/api.js';
import type { Mode, PublicMachine } from '../../../shared/api.js';
import type { EquipmentConfig, EquipmentEvent, ManualReport, Observation, ObservedUtilization, Rect, Zone } from '../../../shared/domain.js';
import { cameraError, enumerateCameras, openCamera } from '../cameras/media.js';
import type { CameraRuntime } from '../cameras/media.js';
import { readCameraBindings, saveCameraBindings } from '../cameras/bindings.js';
import { loadDetector } from '../detection/detector.js';
import type { PersonDetector } from '../detection/detector.js';
import { defaultConfig, normalizeConfig, readConfig, saveConfig } from '../equipment/config.js';
import { DEFAULT_THRESHOLDS, fuseEvidence, publicState, reduceEquipment } from '../occupancy/engine.js';
import type { MachineMemory } from '../occupancy/engine.js';
import { observeZone } from '../occupancy/engine.js';

import { getSavedOwnerGym, ownerHeaders, setOwnerPasscode } from '../../app/gym-client.js';

function isLocalOwner() {
  return typeof location !== 'undefined' && ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
}
function isAuthorizedOriginCandidate() {
  return typeof location !== 'undefined' && (isLocalOwner() || location.protocol === 'https:');
}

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
  memberUrls: string[] = [];
  localAuthorizationState = 'Connecting…';
  authRequired = false;
  authorized = false;
  passcodeError: string | null = null;
  selectedCameraId: string | null = null;
  selectedEquipmentId: string | null = null;
  // Keep the dashboard focused on the guided checklist. Detailed controls open
  // only when the owner chooses a setup action.
  setupOpen = false;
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
  private manuallyDisconnected = false;
  private localRequest: AbortController | null = null;
  private authRetry: ReturnType<typeof setTimeout> | null = null;
  private authAttempts = 0;
  private rejectedSessions = 0;
  private lockAbort: AbortController | null = null;
  private releaseOwnerLock: (() => void) | null = null;
  private ownsLock = false;
  private cameraBindings = new Map<string, string>();
  private restoredGeneration = -1;
  private restoreEpoch = 0;
  private cameraEpoch = 0;
  private restoringCameras = false;
  private nextPublishAt = 0;
  private publishFailures = 0;
  private producerSessionId = OwnerSession.readProducer().id;
  private sequence = OwnerSession.readProducer().sequence;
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
        if (camera.deviceId && !this.devices.some((device) => device.deviceId === camera.deviceId)) {
          // Hardware loss is not an intentional Stop: retain the local binding for replug.
          camera.stop(); this.cameras.delete(camera.id); this.invalidateCamera(camera.id);
        }
      }
      void this.restoreSavedCameras(true);
      this.notify();
    }).catch(() => { if (this.active) { this.error = 'Camera list changed but could not be refreshed. Check permissions and retry.'; this.notify(); } });
  };
  private readonly resumeLocalOwner = () => {
    if (!this.active || !this.ownsLock || this.manuallyDisconnected
      || (typeof document !== 'undefined' && document.visibilityState === 'hidden')) return;
    this.authAttempts = 0;
    if (this.authRetry) clearTimeout(this.authRetry);
    this.authRetry = null;
    void this.requestLocalAuthorization();
    void this.restoreSavedCameras(true);
  };
  private readonly gymUpdated = (event: Event) => {
    const name = (event as CustomEvent<unknown>).detail;
    if (typeof name !== 'string' || !name.trim()) return;
    this.config = { ...this.config, gymName: name.trim() };
    this.notify();
  };
  private static readProducer(): { id: string; sequence: number } {
    const key = 'gymflow.owner.producer.v1';
    try {
      if (typeof sessionStorage === 'undefined') return { id: crypto.randomUUID(), sequence: 0 };
      const raw = JSON.parse(sessionStorage.getItem(key) ?? 'null') as { id?: unknown; sequence?: unknown } | null;
      if (raw && typeof raw.id === 'string' && typeof raw.sequence === 'number' && Number.isInteger(raw.sequence) && raw.sequence >= 0) {
        return { id: raw.id, sequence: raw.sequence };
      }
      const fresh = { id: crypto.randomUUID(), sequence: 0 };
      sessionStorage.setItem(key, JSON.stringify(fresh));
      return fresh;
    } catch {
      return { id: crypto.randomUUID(), sequence: 0 };
    }
  }
  private persistProducer() {
    try {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.setItem('gymflow.owner.producer.v1', JSON.stringify({ id: this.producerSessionId, sequence: this.sequence }));
      }
    } catch { /* Ignore storage quota errors. */ }
  }
  private readonly ownerLogout = () => {
    if (this.authRetry) { clearTimeout(this.authRetry); this.authRetry = null; }
    this.localRequest?.abort(); this.localRequest = null;
    this.publishRequest?.abort(); this.publishRequest = null;
    for (const camera of this.cameras.values()) camera.stop();
    this.cameras.clear();
    this.observations.clear();
    this.reports.clear();
    this.memories.clear();
    this.config = { version: 1, gymName: 'My Gym', cameras: [], zones: [], equipment: [] };
    this.authorized = false;
    this.publishing = false;
    this.token = '';
    this.publishedSignature = '';
    this.nextPublishAt = 0;
    this.producerSessionId = crypto.randomUUID();
    this.sequence = 0;
    this.persistProducer();
    this.tick();
    this.notify();
  };
  private readonly ownerNewGym = (event: Event) => {
    const name = (event as CustomEvent<unknown>).detail;
    for (const camera of this.cameras.values()) camera.stop();
    this.cameras.clear();
    this.observations.clear();
    this.reports.clear();
    this.memories.clear();
    this.config = { version: 1, gymName: typeof name === 'string' && name.trim() ? name.trim() : 'My Gym', cameras: [], zones: [], equipment: [] };
    this.tick();
    void this.authorizeLocal();
  };

  constructor() {
    let loaded;
    try {
      const hasSavedConfig = typeof localStorage !== 'undefined' && Boolean(localStorage.getItem('gymflow.config.v1'));
      const hasSavedOwner = Boolean(getSavedOwnerGym());
      if (!isLocalOwner() && !hasSavedConfig && !hasSavedOwner) {
        loaded = { config: { version: 1 as const, gymName: 'My Gym', cameras: [], zones: [], equipment: [] }, error: null };
      } else {
        loaded = readConfig(localStorage);
      }
    } catch { loaded = { config: defaultConfig(), error: 'Local storage is unavailable. Configuration works in memory only for this tab.' }; }
    this.config = loaded.config; this.error = loaded.error;
    try { this.cameraBindings = readCameraBindings(localStorage); } catch { /* Storage may be blocked. */ }
    this.machines = this.config.equipment.map((machine) => ({ ...machine, status: 'unknown', conflict: false,
      source: 'none', reason: 'No fresh camera evidence; demo registry only', lastObservedAgeMs: null }));
  }
  subscribe(listener: () => void) { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  notify() { for (const listener of this.listeners) listener(); }
  mount() {
    if (this.active) return;
    this.active = true; this.lastTickAt = performance.now();
    this.timer = setInterval(() => this.tick(), 250);
    navigator.mediaDevices?.addEventListener?.('devicechange', this.deviceChange);
    globalThis.addEventListener?.('online', this.resumeLocalOwner);
    globalThis.addEventListener?.('gymflow:gym-updated', this.gymUpdated);
    globalThis.addEventListener?.('gymflow:owner-logout', this.ownerLogout);
    globalThis.addEventListener?.('gymflow:owner-new-gym', this.ownerNewGym);
    if (typeof document !== 'undefined') document.addEventListener?.('visibilitychange', this.resumeLocalOwner);
    this.scheduleInference();
    void this.startLocalOwner();
  }
  dispose() {
    this.active = false; this.generation++; this.publishing = false; this.token = '';
    if (this.timer) clearInterval(this.timer);
    if (this.inferTimer) clearTimeout(this.inferTimer);
    if (this.authRetry) clearTimeout(this.authRetry);
    this.authRetry = null; this.localRequest?.abort(); this.localRequest = null;
    this.lockAbort?.abort(); this.lockAbort = null;
    this.releaseOwnerLock?.(); this.releaseOwnerLock = null; this.ownsLock = false;
    this.restoreEpoch++; this.cameraEpoch++;
    navigator.mediaDevices?.removeEventListener?.('devicechange', this.deviceChange);
    globalThis.removeEventListener?.('online', this.resumeLocalOwner);
    globalThis.removeEventListener?.('gymflow:gym-updated', this.gymUpdated);
    globalThis.removeEventListener?.('gymflow:owner-logout', this.ownerLogout);
    globalThis.removeEventListener?.('gymflow:owner-new-gym', this.ownerNewGym);
    if (typeof document !== 'undefined') document.removeEventListener?.('visibilitychange', this.resumeLocalOwner);
    this.publishRequest?.abort();
    for (const camera of this.cameras.values()) camera.stop();
    this.cameras.clear(); this.observations.clear(); this.reports.clear(); this.memories.clear();
    if (!this.inFlight) { this.detector?.dispose(); this.detector = null; }
  }
  private async startLocalOwner() {
    if (!isAuthorizedOriginCandidate()) {
      this.localAuthorizationState = 'Open the owner console on localhost or HTTPS.'; this.notify(); return;
    }
    const generation = this.generation;
    const start = () => {
      this.ownsLock = true;
      if (!this.manuallyDisconnected) void this.requestLocalAuthorization();
    };
    if (!navigator.locks?.request) { start(); return; }
    const controller = new AbortController(); this.lockAbort = controller;
    this.localAuthorizationState = 'Waiting for the owner tab; close another owner tab if open.'; this.notify();
    try {
      await navigator.locks.request('gymflow-local-owner', { signal: controller.signal }, async () => {
        if (!this.active || generation !== this.generation) return;
        const held = new Promise<void>((resolve) => { this.releaseOwnerLock = resolve; });
        start();
        await held;
      });
    } catch {
      if (this.active && generation === this.generation && !controller.signal.aborted) {
        // If Web Locks are blocked, the relay's producer lease still prevents competing writes.
        start();
      }
    }
  }
  async authorizeLocal() {
    this.manuallyDisconnected = false; this.authAttempts = 0; this.rejectedSessions = 0;
    if (this.authRetry) clearTimeout(this.authRetry);
    this.authRetry = null;
    await this.requestLocalAuthorization();
  }
  async unlockWithPasscode(passcode: string): Promise<boolean> {
    const trimmed = passcode.trim();
    if (!trimmed) {
      this.passcodeError = 'Enter the owner passcode.';
      this.notify();
      return false;
    }
    setOwnerPasscode(trimmed);
    this.passcodeError = null;
    this.manuallyDisconnected = false;
    this.authAttempts = 0;
    if (this.authRetry) clearTimeout(this.authRetry);
    this.authRetry = null;
    await this.requestLocalAuthorization();
    return this.authorized;
  }
  private async requestLocalAuthorization() {
    if (!this.active || this.manuallyDisconnected || !this.ownsLock || this.localRequest || !isAuthorizedOriginCandidate()) return;
    const generation = this.generation;
    const controller = new AbortController(); this.localRequest = controller;
    const timeout = setTimeout(() => controller.abort(), 3_000);
    this.localAuthorizationState = isLocalOwner() ? 'Authorizing this local owner tab…' : 'Checking owner authorization…'; this.notify();
    try {
      const response = await fetch('/api/local/session', { method: 'POST', headers: ownerHeaders(false),
        credentials: 'same-origin', cache: 'no-store', signal: controller.signal });
      if (response.status === 401 || response.status === 429) {
        const errBody = await response.json().catch(() => ({})) as { error?: string; authRequired?: boolean };
        setOwnerPasscode('');
        this.authRequired = true;
        this.authorized = false;
        this.authAttempts = 6;
        this.passcodeError = errBody.error ?? null;
        this.localAuthorizationState = 'Preview mode · unlock with owner passcode to publish live camera & save changes.';
        this.notify();
        return;
      }
      if (!response.ok) throw new Error('Local authorization unavailable');
      const body: unknown = await response.json();
      if (!body || typeof body !== 'object' || !('token' in body) || typeof body.token !== 'string'
        || !/^[A-Za-z0-9_-]{32,256}$/.test(body.token) || !('memberUrls' in body) || !Array.isArray(body.memberUrls)) {
        throw new Error('Invalid local session');
      }
      const urls = body.memberUrls.filter((value): value is string => {
        if (typeof value !== 'string') return false;
        try {
          const url = new URL(value);
          return ['http:', 'https:'].includes(url.protocol) && url.pathname === '/workout'
            && !url.username && !url.password && !url.search && !url.hash;
        } catch { return false; }
      });
      if (!this.active || generation !== this.generation || this.manuallyDisconnected || controller.signal.aborted) return;
      this.memberUrls = [...new Set(urls)]; this.authAttempts = 0;
      this.authRequired = Boolean((body as { authRequired?: boolean }).authRequired);
      this.authorized = true;
      this.passcodeError = null;
      this.localAuthorizationState = isLocalOwner() ? 'Authorized on this device' : 'Owner admin unlocked';
      this.connect(body.token);
      void this.hydrateRemoteConfig();
      void this.restoreSavedCameras();
    } catch {
      if (!this.active || generation !== this.generation || this.manuallyDisconnected) return;
      this.authAttempts++;
      this.localAuthorizationState = this.authAttempts < 6 ? 'Local server unavailable; reconnecting automatically…' : 'Local connection unavailable. Retry when the server is running.';
      if (this.authAttempts < 6) this.authRetry = setTimeout(() => {
        this.authRetry = null; void this.requestLocalAuthorization();
      }, Math.min(30_000, 1_000 * 2 ** (this.authAttempts - 1)));
    } finally {
      clearTimeout(timeout); if (this.localRequest === controller) this.localRequest = null;
      this.notify();
    }
  }
  private async hydrateRemoteConfig() {
    if (!isAuthorizedOriginCandidate() || !this.active) return;
    try {
      const hasSaved = typeof localStorage !== 'undefined' && Boolean(localStorage.getItem('gymflow.config.v1'));
      if (hasSaved && !getSavedOwnerGym()) return;
      const response = await fetch('/api/owner/config', { headers: ownerHeaders(false), cache: 'no-store' });
      if (!response.ok || !this.active) return;
      const body = await response.json() as { config?: unknown };
      if (body.config) {
        const validated = normalizeConfig(body.config);
        this.config = validated;
        try { saveConfig(validated, localStorage); } catch { /* Ignore storage quota/blocks. */ }
        this.tick();
        this.notify();
      }
    } catch { /* Local config stays authoritative offline. */ }
  }
  private persistCameraBindings() {
    try { saveCameraBindings(this.cameraBindings, localStorage); }
    catch { this.storageWarning = 'Camera selection works for this tab only; local storage is unavailable.'; }
  }
  private async restoreSavedCameras(force = false) {
    if ((!force && this.restoredGeneration === this.generation) || !this.active || !this.ownsLock || this.restoringCameras) return;
    this.restoredGeneration = this.generation;
    this.restoringCameras = true;
    const generation = this.generation; const epoch = this.restoreEpoch;
    try {
      // Unsupported Permissions API means explicit Start; never probe via getUserMedia on mount.
      const permission = await navigator.permissions?.query({ name: 'camera' as PermissionName });
      if (permission?.state !== 'granted' || !this.active || generation !== this.generation || epoch !== this.restoreEpoch) return;
      const devices = (await navigator.mediaDevices.enumerateDevices()).filter((device) => device.kind === 'videoinput');
      if (!this.active || generation !== this.generation || epoch !== this.restoreEpoch) return;
      this.devices = devices; this.notify();
      for (const slot of this.config.cameras) {
        if (!this.active || generation !== this.generation || epoch !== this.restoreEpoch) return;
        const deviceId = this.cameraBindings.get(slot.id);
        if (slot.mode === 'live' && deviceId && devices.some((device) => device.deviceId === deviceId) && !this.cameras.has(slot.id)) {
          await this.addCamera(slot.id, slot.name, { deviceId });
        }
      }
    } catch { /* A denied/unsupported permission query requires the explicit Start action. */ }
    finally { this.restoringCameras = false; }
  }
  async startLiveCamera(slotId = '', name = '', deviceId = '') {
    const epoch = ++this.restoreEpoch; const generation = this.generation;
    if (!this.devices.length && this.active && this.ownsLock) {
      try { this.devices = (await navigator.mediaDevices.enumerateDevices()).filter((device) => device.kind === 'videoinput'); }
      catch { /* An explicit Start can still request the browser's default camera. */ }
    }
    if (!this.active || generation !== this.generation || epoch !== this.restoreEpoch) return;
    const available = this.devices.filter((device) => ![...this.cameras.values()].some((camera) => camera.deviceId === device.deviceId));
    const selected = deviceId || available[0]?.deviceId || '';
    const inactive = this.config.cameras.filter((camera) => camera.mode === 'live' && !this.cameras.has(camera.id));
    let savedSlot = this.config.cameras.find((camera) => camera.id === slotId);
    if (!slotId && inactive.length) {
      const bound = inactive.filter((camera) => this.cameraBindings.get(camera.id) === selected);
      savedSlot = bound.length === 1 ? bound[0] : inactive.length === 1 && (deviceId || available.length === 1) ? inactive[0] : undefined;
      if (!savedSlot) {
        this.error = 'Choose a saved camera slot and its device to preserve the correct zone mappings.'; this.notify(); return;
      }
    }
    await this.addCamera(savedSlot?.id ?? slotId, name || savedSlot?.name || '', { deviceId: selected });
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
          this.error = 'Could not load person detector. Connect to internet for the first model download, then retry. Camera states remain UNKNOWN.';
        }
      } finally { this.loading = null; this.notify(); }
    })();
    return this.loading;
  }
  async addCamera(slotId: string, name: string, input: { deviceId: string } | { file: File }) {
    if (!isAuthorizedOriginCandidate() || (!isLocalOwner() && !this.authorized)) {
      this.error = 'Sign in to the owner workspace before starting a camera.'; this.notify(); return;
    }
    if (!this.ownsLock) { this.error = 'The owner is running in another tab. Close that tab before starting cameras here.'; this.notify(); return; }
    if (this.busy) return;
    if ('deviceId' in input && [...this.cameras.values()].some((camera) => camera.deviceId === input.deviceId)) {
      this.error = 'This physical camera is already active. Select a distinct source.'; this.notify(); return;
    }
    const id = slotId || `C-${crypto.randomUUID()}`;
    if (this.cameras.has(id)) { this.error = 'Stop the selected camera slot before reconnecting it.'; this.notify(); return; }
    if (this.config.cameras.length >= 16 && !slotId) { this.error = 'Maximum 16 configured camera slots'; this.notify(); return; }
    const generation = this.generation; const cameraEpoch = this.cameraEpoch;
    this.busy = true; this.error = null; this.notify();
    try {
      const runtime = await openCamera(id, name || `Camera ${this.config.cameras.length + 1}`, input, () => this.invalidateCamera(id));
      if (!this.active || generation !== this.generation || cameraEpoch !== this.cameraEpoch) { runtime.stop(); return; }
      if (runtime.deviceId && [...this.cameras.values()].some((camera) => camera.deviceId === runtime.deviceId)) {
        runtime.stop(); this.error = 'This physical camera is already active. Select a distinct source.'; return;
      }
      this.cameras.set(id, runtime);
      this.updateConfig({ ...this.config, cameras: [...this.config.cameras.filter((camera) => camera.id !== id), { id, name: runtime.name, mode: runtime.mode }] });
      this.selectedCameraId = id; this.setupOpen = true;
      if (runtime.mode === 'live' && runtime.deviceId) this.cameraBindings.set(id, runtime.deviceId);
      else this.cameraBindings.delete(id);
      this.persistCameraBindings();
      if (runtime.mode === 'live') {
        try {
          const devices = await navigator.mediaDevices.enumerateDevices();
          if (this.active && generation === this.generation) this.devices = devices.filter((device) => device.kind === 'videoinput');
        } catch { /* The already opened source remains usable if enumeration is unavailable. */ }
      }
      void this.ensureDetector();
    } catch (error) { if (this.active) this.error = cameraError(error); }
    finally { this.busy = false; this.notify(); }
  }
  stopCamera(id: string) {
    this.restoreEpoch++; this.cameraEpoch++;
    this.cameraBindings.delete(id); this.persistCameraBindings();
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
    if (isAuthorizedOriginCandidate() && (isLocalOwner() || this.authorized)) {
      void fetch('/api/owner/config', {
        method: 'PUT',
        headers: ownerHeaders(true),
        body: JSON.stringify(validated),
      }).catch(() => { /* Local persistence remains authoritative offline. */ });
    }
    this.notify();
  }
  saveZone(zone: Zone) {
    if (this.config.zones.some((item) => item.id !== zone.id && item.cameraId === zone.cameraId && item.equipmentId === zone.equipmentId)) {
      this.error = 'This camera already has a zone for that equipment. Edit or redraw its existing rectangle.'; this.notify(); return;
    }
    this.updateConfig({ ...this.config, zones: [...this.config.zones.filter((item) => item.id !== zone.id), zone] });
  }
  confirmEquipmentSetup(input: { cameraId: string; name: string; category: string; location?: string; equipmentId?: string; suggestedZone?: Rect }): boolean {
    const hasCamera = this.config.cameras.some((camera) => camera.id === input.cameraId);
    if (input.cameraId && !hasCamera) {
      this.error = 'Select a configured camera before mapping equipment.'; this.notify(); return false;
    }
    let equipmentId = input.equipmentId;
    if (equipmentId && !this.config.equipment.some((equipment) => equipment.id === equipmentId)) {
      this.error = 'That equipment was removed. Choose its current canonical ID.'; this.notify(); return false;
    }
    if (!equipmentId) {
      equipmentId = `M-${crypto.randomUUID()}`;
      const nextZones = hasCamera && input.suggestedZone
        ? [...this.config.zones, { id: `Z-${crypto.randomUUID()}`, cameraId: input.cameraId, equipmentId, rect: input.suggestedZone, enabled: false }]
        : this.config.zones;
      this.updateConfig({
        ...this.config,
        equipment: [...this.config.equipment, { id: equipmentId, name: input.name.trim(), category: input.category, ...(input.location?.trim() ? { location: input.location.trim() } : {}) }],
        zones: nextZones,
      });
      if (!this.config.equipment.some((equipment) => equipment.id === equipmentId)) return false;
    }
    // Recognition never writes occupancy or enables a guessed rectangle. The owner maps usage explicitly.
    if (hasCamera) this.selectedCameraId = input.cameraId;
    this.selectedEquipmentId = equipmentId; this.setupOpen = true;
    this.notify(); return true;
  }
  setMode(mode: Mode) {
    if (this.mode === mode) return;
    this.mode = mode; this.observations.clear(); this.memories.clear(); this.reports.clear();
    this.events = []; this.utilization = []; this.totalById.clear(); this.lastTickAt = performance.now();
    this.evidenceEpoch++; this.tick();
  }
  report(id: string, status: 'available' | 'occupied') {
    if (!this.publishing) { this.error = 'Connect the local relay before making a staff report.'; this.notify(); return; }
    if (!this.config.equipment.some((machine) => machine.id === id)) return;
    const now = performance.now();
    this.reports.set(id, { equipmentId: id, status, createdAtMs: now, expiresAtMs: now + 120_000, reason: 'Staff verified report' });
    this.tick();
  }
  clearReport(id: string) { this.reports.delete(id); this.tick(); }
  connect(token: string) {
    if (!/^[A-Za-z0-9_-]{32,256}$/.test(token)) { this.error = 'Enter the 32–256 character sync key from the server .env file.'; this.notify(); return; }
    if (typeof navigator.locks?.request === 'function' && !this.ownsLock) { this.localAuthorizationState = 'Owner running in another tab'; this.notify(); return; }
    this.manuallyDisconnected = false;
    this.token = token; this.publishing = true; this.publisherState = 'Connecting…'; this.nextPublishAt = 0; this.publishFailures = 0;
    this.lastPublishAt = -Infinity; this.publishedSignature = ''; this.error = null;
    this.tick();
  }
  /** Headers for owner-only setup calls. The analyzer key stays in this tab's memory and is never rendered or persisted. */
  getAnalyzerHeaders() {
    return { ...ownerHeaders(), ...(this.token ? { Authorization: `Bearer ${this.token}` } : {}) };
  }
  disconnect() {
    this.manuallyDisconnected = true;
    if (this.authRetry) clearTimeout(this.authRetry);
    this.authRetry = null; this.localRequest?.abort(); this.localRequest = null;
    this.publishing = false; this.token = ''; this.publishRequest?.abort(); this.publishRequest = null;
    this.publisherState = 'Disconnected'; this.localAuthorizationState = 'Disconnected by you'; this.notify();
  }
  reset() {
    this.restoreEpoch++; this.cameraEpoch++;
    this.cameraBindings.clear(); this.persistCameraBindings();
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
    const now = performance.now();
    if (!camera || !detector || !camera.sampleFrame(now) || camera.video.currentTime === camera.processedTime) {
      this.scheduleInference(); return;
    }
    if (camera.frameAt === null || now - camera.frameAt >= DEFAULT_THRESHOLDS.observationTtlMs) { this.scheduleInference(); return; }
    const observedAt = camera.frameAt;
    const videoTime = camera.video.currentTime;
    if (videoTime < camera.processedTime) this.invalidateCamera(camera.id);
    camera.processedTime = videoTime;
    const epoch = this.evidenceEpoch; const generation = this.generation;
    this.inFlight = true;
    try {
      const boxes = await detector.detect(camera.video);
      if (!this.active || generation !== this.generation || !camera.sampleFrame(performance.now()) || epoch !== this.evidenceEpoch) return;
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
      if (!camera.sampleFrame(now) || camera.frameAt === null || now - camera.frameAt >= DEFAULT_THRESHOLDS.observationTtlMs) {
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
    if (!this.publishing || this.publishRequest || now < this.nextPublishAt) return;
    const signature = JSON.stringify(this.machines.map(({ id, status, source, conflict }) => ({ id, status, source, conflict }))) + this.mode;
    if (signature === this.publishedSignature && now - this.lastPublishAt < PUBLISH_INTERVAL_MS) return;
    let body;
    try {
      const nextSeq = ++this.sequence;
      this.persistProducer();
      body = analyzerSnapshotSchema.parse({ protocolVersion: 1, producerSessionId: this.producerSessionId,
        sequence: nextSeq, mode: this.mode, machines: this.machines.map((machine) => publicMachineSchema.parse(machine)) });
    }
    catch { this.error = 'Equipment metadata failed validation; check names and configuration.'; this.notify(); return; }
    const controller = new AbortController(); this.publishRequest = controller;
    const timeout = setTimeout(() => controller.abort(), 3_000);
    try {
      const response = await fetch('/api/analyzer/snapshot', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${this.token}` },
        body: JSON.stringify(body), signal: controller.signal });
      if (!this.active || !this.publishing || this.publishRequest !== controller) return;
      if (!response.ok) {
        if (response.status === 401) {
          this.publishing = false; this.token = ''; this.rejectedSessions++;
          this.publisherState = 'Reauthorizing local session';
          this.localAuthorizationState = this.rejectedSessions <= 5 ? 'Server session changed; reconnecting automatically…' : 'Local session rejected. Retry local connection.';
          if (this.rejectedSessions <= 5) this.authRetry = setTimeout(() => {
            this.authRetry = null; void this.requestLocalAuthorization();
          }, 1_000);
          this.notify(); return;
        }
        if (response.status === 409) {
          this.nextPublishAt = performance.now() + 6_000;
          this.publisherState = 'Waiting for another owner tab to finish'; this.notify(); return;
        }
        throw new Error(`Relay rejected snapshot (${response.status})`);
      }
      if (!this.active || !this.publishing) return;
      this.lastPublishAt = performance.now(); this.publishedSignature = signature;
      this.publishFailures = 0; this.rejectedSessions = 0; this.nextPublishAt = 0;
      this.publisherState = 'Publishing occupancy metadata'; this.error = null;
    } catch (error) {
      if (this.active && this.publishing) {
        this.lastPublishAt = performance.now(); this.publishedSignature = signature;
        this.nextPublishAt = performance.now() + Math.min(30_000, 2_000 * 2 ** Math.min(this.publishFailures++, 4));
        this.publisherState = 'Relay unavailable'; this.error = error instanceof Error ? error.message : 'Relay unavailable';
      }
    } finally { clearTimeout(timeout); if (this.publishRequest === controller) this.publishRequest = null; this.notify(); }
  }
}
