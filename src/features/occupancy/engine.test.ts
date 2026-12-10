import { describe, expect, it } from 'vitest';
import { aggregateIntervals, fuseEvidence, observeZone, publicState, reduceEquipment } from './engine.js';
import type { MachineMemory } from './engine.js';
import type { EquipmentEvent, Observation, Zone } from '../../../shared/domain.js';

const zone: Zone = { id: 'Z1', cameraId: 'C1', equipmentId: 'M001', enabled: true, rect: { x: 0.2, y: 0.2, w: 0.5, h: 0.5 } };
const observation = (overrides: Partial<Observation> = {}): Observation => ({ zoneId: 'Z1', cameraId: 'C1', equipmentId: 'M001', evidence: 'present', observedAtMs: 0, mode: 'live', reason: 'Synthetic test frame', ...overrides });
describe('zone geometry and reliability', () => {
  it('maps normalized person center/bottom point into calibrated zone', () => {
    expect(observeZone(zone, [{ rect: { x: 0.25, y: 0.1, w: 0.2, h: 0.4 }, score: 0.9 }], true, 0, 'live').evidence).toBe('present');
    expect(observeZone(zone, [{ rect: { x: 0.8, y: 0.8, w: 0.1, h: 0.1 }, score: 0.9 }], true, 0, 'live').evidence).toBe('empty');
  });
  it('never calls obstructed, disabled or low-confidence zones empty', () => {
    expect(observeZone(zone, [], false, 0, 'live').evidence).toBe('unknown');
    expect(observeZone({ ...zone, enabled: false }, [], true, 0, 'live').evidence).toBe('unknown');
    expect(observeZone(zone, [{ rect: { x: 0.3, y: 0.3, w: 0.1, h: 0.1 }, score: 0.4 }], true, 0, 'live').evidence).toBe('unknown');
  });
});
describe('canonical equipment fusion and debounce', () => {
  it('two camera observations produce one equipment state', () => {
    const candidate = fuseEvidence('M001', [observation(), observation({ cameraId: 'C2', zoneId: 'Z2' })], undefined, 0, 'live');
    const memory = reduceEquipment(undefined, candidate, 0);
    const confirmed = reduceEquipment(memory, { ...candidate, ageMs: 0 }, 3_000);
    expect(publicState({ id: 'M001', name: 'Bench', category: 'strength' }, candidate, confirmed)).toMatchObject({ id: 'M001', status: 'occupied' });
  });
  it('requires entry hold, ignores brief passerby and resets after unknown', () => {
    const present = fuseEvidence('M001', [observation()], undefined, 0, 'live');
    let memory = reduceEquipment(undefined, present, 0);
    memory = reduceEquipment(memory, present, 2_999); expect(memory.status).toBe('unknown');
    const unknown = fuseEvidence('M001', [], undefined, 3_000, 'live');
    memory = reduceEquipment(memory, unknown, 3_000);
    memory = reduceEquipment(memory, present, 3_001); expect(memory.status).toBe('unknown');
    memory = reduceEquipment(memory, present, 6_001); expect(memory.status).toBe('occupied');
  });
  it('retains occupied during reliable exit hold, but expires immediately without coverage', () => {
    const empty = fuseEvidence('M001', [observation({ evidence: 'empty', observedAtMs: 100 })], undefined, 100, 'live');
    const previous: MachineMemory = { status: 'occupied', candidate: 'occupied', candidateSince: 0, sinceMs: 0 };
    const held = reduceEquipment(previous, empty, 100);
    expect(reduceEquipment(held, empty, 10_099).status).toBe('occupied');
    expect(reduceEquipment(held, empty, 10_100).status).toBe('available');
    const stale = fuseEvidence('M001', [observation()], undefined, 5_000, 'live');
    expect(reduceEquipment(held, stale, 5_000).status).toBe('unknown');
  });
  it('does not keep AVAILABLE during a pending occupied entry', () => {
    const previous: MachineMemory = { status: 'available', candidate: 'available', candidateSince: 0, sinceMs: 0 };
    expect(reduceEquipment(previous, fuseEvidence('M001', [observation()], undefined, 0, 'live'), 0).status).toBe('unknown');
  });
  it('fresh contradictory cameras are UNKNOWN with conflict; stale/out-of-mode views cannot contradict', () => {
    const observations = [observation(), observation({ zoneId: 'Z2', cameraId: 'C2', evidence: 'empty' })];
    expect(fuseEvidence('M001', observations, undefined, 0, 'live')).toMatchObject({ status: 'unknown', conflict: true });
    expect(fuseEvidence('M001', [observation({ observedAtMs: 6_000 }), observations[1]!], undefined, 6_000, 'live').status).toBe('occupied');
    expect(fuseEvidence('M001', [observation(), observation({ evidence: 'empty', mode: 'recorded' })], undefined, 0, 'live').status).toBe('occupied');
    expect(fuseEvidence('M001', [observation(), observation({ evidence: 'empty', mode: 'recorded' })], undefined, 0, 'mixed-demo').status).toBe('unknown');
  });
  it('manual report is explicit, expires and cannot override contradictory evidence or another equipment ID', () => {
    const manual = { equipmentId: 'M001', status: 'available' as const, createdAtMs: 0, expiresAtMs: 120_000, reason: 'Staff verified' };
    expect(fuseEvidence('M001', [], manual, 1, 'live')).toMatchObject({ status: 'available', source: 'manual' });
    expect(fuseEvidence('M001', [observation()], manual, 1, 'live')).toMatchObject({ status: 'unknown', conflict: true });
    expect(fuseEvidence('M001', [], manual, 120_000, 'live').status).toBe('unknown');
    expect(fuseEvidence('M002', [], manual, 1, 'live').status).toBe('unknown');
  });
  it('future observations, unsupported coverage and unrelated machine evidence never imply free', () => {
    expect(fuseEvidence('M001', [observation({ observedAtMs: 10 })], undefined, 0, 'live').status).toBe('unknown');
    expect(fuseEvidence('M001', [observation({ equipmentId: 'M002', evidence: 'empty' })], undefined, 0, 'live').status).toBe('unknown');
    expect(fuseEvidence('M001', [observation({ evidence: 'unknown' })], undefined, 0, 'live').status).toBe('unknown');
  });
});
describe('measured utilization', () => {
  const event = (atMs: number, status: EquipmentEvent['status'], mode: EquipmentEvent['mode'] = 'live'): EquipmentEvent => ({ id: String(atMs), equipmentId: 'M001', previous: 'unknown', status, atMs, mode, reason: 'Synthetic test transition' });
  it('30s occupied + 30s available + 60s unknown gives 50% utilization/coverage, not camera counts', () => {
    const result = aggregateIntervals(['M001', 'M001'], [event(0, 'occupied'), event(30_000, 'available'), event(60_000, 'unknown')], 0, 120_000, 'live');
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ knownSeconds: 60, occupiedSeconds: 30, unknownSeconds: 60, utilization: 0.5, coverage: 0.5 });
  });
  it('no known samples stays null, and recordings cannot contaminate live metrics', () => {
    expect(aggregateIntervals(['M001'], [event(0, 'occupied', 'recorded')], 0, 60_000, 'live')[0]).toMatchObject({ utilization: null, coverage: 0, unknownSeconds: 60 });
  });
  it('clips known interval to requested measurement window', () => {
    expect(aggregateIntervals(['M001'], [event(0, 'occupied'), event(20_000, 'unknown')], 10_000, 30_000, 'live')[0]).toMatchObject({ occupiedSeconds: 10, unknownSeconds: 10 });
  });
});
