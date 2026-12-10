import { OBSERVATION_TTL_MS } from '../../../shared/api.js';
import type { Mode, PublicMachine, MachineStatus } from '../../../shared/api.js';
import type { Equipment, Observation, ManualReport, OccupancyThresholds, ObservedUtilization, EquipmentEvent, Rect, Zone } from '../../../shared/domain.js';

export const DEFAULT_THRESHOLDS: OccupancyThresholds = { entryMs: 3_000, exitMs: 10_000, observationTtlMs: OBSERVATION_TTL_MS, manualTtlMs: 120_000 };
export interface PersonBox { rect: Rect; score: number }
export interface Candidate {
  status: MachineStatus; conflict: boolean; reason: string; source: PublicMachine['source']; ageMs: number | null;
}
export interface MachineMemory { status: MachineStatus; candidate: MachineStatus; candidateSince: number; sinceMs: number }

export function pointInRect(x: number, y: number, rect: Rect): boolean {
  return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
}
export function observeZone(zone: Zone, people: PersonBox[], reliable: boolean, now: number, mode: Observation['mode']): Observation {
  const overlapping = people.filter(({ rect }) => (
    pointInRect(rect.x + rect.w / 2, rect.y + rect.h / 2, zone.rect)
    || pointInRect(rect.x + rect.w / 2, rect.y + rect.h, zone.rect)));
  const present = overlapping.some(({ score }) => score >= 0.6);
  const uncertain = !present && overlapping.some(({ score }) => !Number.isFinite(score) || score < 0.6);
  return { zoneId: zone.id, cameraId: zone.cameraId, equipmentId: zone.equipmentId, observedAtMs: now, mode,
    evidence: !zone.enabled || !reliable || uncertain ? 'unknown' : present ? 'present' : 'empty',
    reason: !reliable || uncertain ? 'Camera evidence unreliable or obstructed' : present ? 'Person overlaps calibrated usage zone' : 'Fresh empty calibrated usage zone' };
}
export function fuseEvidence(equipmentId: string, observations: Observation[], manual: ManualReport | undefined,
  now: number, mode: Mode, thresholds = DEFAULT_THRESHOLDS): Candidate {
  const fresh = observations.filter((observation) => observation.equipmentId === equipmentId && observation.evidence !== 'unknown'
    && Number.isFinite(observation.observedAtMs) && observation.observedAtMs <= now && now - observation.observedAtMs < thresholds.observationTtlMs
    && (mode === 'mixed-demo' || observation.mode === mode));
  const present = fresh.some((observation) => observation.evidence === 'present');
  const empty = fresh.some((observation) => observation.evidence === 'empty');
  const report = manual && manual.equipmentId === equipmentId && Number.isFinite(manual.createdAtMs) && Number.isFinite(manual.expiresAtMs) && manual.createdAtMs <= now && manual.expiresAtMs > now
    && manual.expiresAtMs - manual.createdAtMs <= thresholds.manualTtlMs ? manual : undefined;
  const conflict = (present && empty) || (present && report?.status === 'available') || (empty && report?.status === 'occupied');
  const source: PublicMachine['source'] = fresh.length && report ? 'mixed' : fresh.length ? 'camera' : report ? 'manual' : 'none';
  // A live manual report is re-evaluated on every tick; its own expiry is checked above.
  const ageMs = fresh.length ? Math.max(0, Math.floor(now - Math.max(...fresh.map((item) => item.observedAtMs)))) : report ? 0 : null;
  if (conflict) return { status: 'unknown', conflict, source, ageMs, reason: 'Conflicting evidence; verify equipment before use' };
  if (present) return { status: 'occupied', conflict: false, source, ageMs, reason: 'Person detected in calibrated usage zone' };
  if (empty) return { status: 'available', conflict: false, source, ageMs, reason: 'Fresh empty calibrated usage zone' };
  if (report) return { status: report.status, conflict: false, source, ageMs: 0, reason: `MANUAL staff report; expires in ${Math.ceil((report.expiresAtMs - now) / 1000)}s` };
  return { status: 'unknown', conflict: false, source: 'none', ageMs: null, reason: 'No sufficient fresh observation or valid manual report' };
}
export function reduceEquipment(previous: MachineMemory | undefined, candidate: Candidate, now: number,
  thresholds = DEFAULT_THRESHOLDS): MachineMemory {
  const old = previous ?? { status: 'unknown', candidate: 'unknown', candidateSince: now, sinceMs: now };
  if (candidate.status === 'unknown') return { status: 'unknown', candidate: 'unknown', candidateSince: now,
    sinceMs: old.status === 'unknown' ? old.sinceMs : now };
  const candidateSince = old.candidate === candidate.status ? old.candidateSince : now;
  const hold = candidate.source === 'manual' ? 0 : candidate.status === 'occupied' ? thresholds.entryMs : thresholds.exitMs;
  const confirmed = now - candidateSince >= hold;
  // A pending person entry cannot remain falsely AVAILABLE. Exit hold may retain OCCUPIED.
  const status = confirmed ? candidate.status : candidate.status === 'available' && old.status === 'occupied' ? 'occupied' : 'unknown';
  return { status, candidate: candidate.status, candidateSince, sinceMs: status === old.status ? old.sinceMs : now };
}
export function publicState(equipment: Equipment, candidate: Candidate, memory: MachineMemory): PublicMachine {
  return { ...equipment, status: memory.status, conflict: candidate.conflict, source: candidate.source,
    lastObservedAgeMs: candidate.ageMs,
    reason: memory.status !== candidate.status ? (memory.status === 'occupied' ? 'Occupied during continuous empty-evidence exit hold' : 'Waiting for continuous reliable evidence') : candidate.reason };
}

/** Sum one interval per canonical equipment ID, never per camera/person. */
export function aggregateIntervals(equipmentIds: string[], events: EquipmentEvent[], startMs: number, endMs: number, mode: Mode): ObservedUtilization[] {
  return [...new Set(equipmentIds)].map((equipmentId) => {
    const relevant = events.filter((event) => event.equipmentId === equipmentId && event.mode === mode && event.atMs <= endMs)
      .sort((a, b) => a.atMs - b.atMs);
    let cursor = startMs; let status: MachineStatus = 'unknown';
    let occupied = 0; let known = 0; let unknown = 0;
    function add(until: number) {
      const duration = Math.max(0, until - cursor) / 1000;
      if (status === 'unknown') unknown += duration;
      else { known += duration; if (status === 'occupied') occupied += duration; }
      cursor = until;
    }
    for (const event of relevant) {
      if (event.atMs < startMs) { status = event.status; continue; }
      add(event.atMs); status = event.status;
    }
    add(Math.max(startMs, endMs));
    return { equipmentId, mode, knownSeconds: known, occupiedSeconds: occupied, unknownSeconds: unknown,
      utilization: known > 0 ? occupied / known : null, coverage: known + unknown > 0 ? known / (known + unknown) : null };
  });
}
