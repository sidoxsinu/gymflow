import { describe, expect, it } from 'vitest';
import { ageMachines, analyzerSnapshotSchema } from './api.js';
import { equipmentConfigSchema, manualReportSchema, rectSchema, workoutPlanSchema } from './domain.js';
import { machine, payload } from './test-fixtures.js';
describe('sanitized shared protocol', () => {
  it('accepts explicit synthetic metadata', () => expect(analyzerSnapshotSchema.parse(payload())).toEqual(payload()));
  it('rejects duplicate canonical IDs rather than double-counting cameras', () => {
    expect(analyzerSnapshotSchema.safeParse(payload({ machines: [machine(), machine()] })).success).toBe(false);
  });
  it.each(['deviceId', 'video', 'token', 'detections', 'cameraUrl'])('rejects private field %s', (key) => {
    expect(analyzerSnapshotSchema.safeParse({ ...payload(), [key]: 'private' }).success).toBe(false);
    expect(analyzerSnapshotSchema.safeParse({ ...payload(), machines: [{ ...machine(), [key]: 'private' }] }).success).toBe(false);
  });
  it('bounds array size, strings and enums', () => {
    expect(analyzerSnapshotSchema.safeParse(payload({ machines: Array.from({ length: 101 }, (_, index) => machine({ id: `M${index}` })) })).success).toBe(false);
    expect(analyzerSnapshotSchema.safeParse(payload({ machines: [machine({ name: 'a'.repeat(121) })] })).success).toBe(false);
    expect(analyzerSnapshotSchema.safeParse({ ...payload(), mode: 'real' }).success).toBe(false);
    expect(analyzerSnapshotSchema.safeParse(payload({ machines: [machine({ reason: '<script>bad</script>' })] })).success).toBe(false);
  });
  it('rejects known state without evidence and negative/non-finite age', () => {
    for (const change of [{ lastObservedAgeMs: null }, { lastObservedAgeMs: -1 }, { lastObservedAgeMs: Infinity }, { source: 'none' as const }]) {
      expect(analyzerSnapshotSchema.safeParse(payload({ machines: [machine(change)] })).success).toBe(false);
    }
  });
  it('never promotes missing, expired or conflicting evidence to available', () => {
    expect(ageMachines([machine()], 5_000, true)[0]?.status).toBe('unknown');
    expect(ageMachines([machine()], 0, false)[0]?.status).toBe('unknown');
    expect(ageMachines([machine({ conflict: true, status: 'occupied' })], 0, true)[0]?.status).toBe('unknown');
    expect(ageMachines([machine({ source: 'none', status: 'unknown', lastObservedAgeMs: null })], 0, true)[0]?.status).toBe('unknown');
  });
});
describe('frozen domain validators', () => {
  it('rejects invalid normalized geometry and dangling configuration references', () => {
    expect(rectSchema.safeParse({ x: 0.8, y: 0, w: 0.3, h: 1 }).success).toBe(false);
    expect(equipmentConfigSchema.safeParse({ version: 1, gymName: 'Synthetic', equipment: [], cameras: [],
      zones: [{ id: 'Z1', cameraId: 'C1', equipmentId: 'M1', rect: { x: 0, y: 0, w: 1, h: 1 }, enabled: true }] }).success).toBe(false);
  });
  it('bounds explicit manual reports', () => {
    expect(manualReportSchema.safeParse({ equipmentId: 'M1', status: 'available', createdAtMs: 1, expiresAtMs: 120_002, reason: 'Staff report' }).success).toBe(false);
  });
  it('rejects prerequisite cycles and simultaneous active exercises', () => {
    const exercise = { id: 'E1', name: 'Synthetic', originalIndex: 0, eligibleEquipmentIds: ['M1'], durationSec: 60,
      sets: 3, restSec: 30, prerequisites: ['E2'], locked: true, state: 'pending', approvedAlternativeIds: [] };
    const plan = { version: 1, id: 'plan', name: 'Synthetic', mode: 'gym', revision: 0, durationBudgetSec: 120,
      exercises: [exercise, { ...exercise, id: 'E2', originalIndex: 1, prerequisites: ['E1'] }] };
    expect(workoutPlanSchema.safeParse(plan).success).toBe(false);
    expect(workoutPlanSchema.safeParse({ ...plan, exercises: plan.exercises.map((item) => ({ ...item, prerequisites: [], state: 'in-progress' })) }).success).toBe(false);
  });
});
