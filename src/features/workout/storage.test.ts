import { describe, expect, it } from 'vitest';
import type { Snapshot } from '../../../shared/api.js';
import type { WorkoutPlan } from '../../../shared/domain.js';
import { createPlan, startExercise, completeExercise, setExerciseLock, recommend } from './planner.js';
import type { PlanResult } from './planner.js';
import { GYM_PLAN_STORAGE_KEY, readPlan, savePlan } from './storage.js';
import type { PlanStorage } from './storage.js';

function unwrap(result: PlanResult): WorkoutPlan { if (!result.ok) throw new Error(result.error); return result.plan; }
function plan() { return unwrap(createPlan({ templateId: 'full-body', mode: 'gym', durationBudgetSec: 2_400, lockedExerciseIds: ['row'] }, 'stored-plan')); }
function memory(): PlanStorage {
  const values = new Map<string, string>();
  return { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => { values.set(key, value); } };
}
const snapshot: Snapshot = { protocolVersion: 1, sessionId: 'server1', revision: 1, serverTime: 1,
  analyzerOnline: true, producerAgeMs: 0, mode: 'simulated', machines: [
    { id: 'M001', name: 'Bench', category: 'strength', status: 'available', conflict: false, source: 'camera', reason: 'Synthetic', lastObservedAgeMs: 0 },
  ] };
describe('local workout progress and recovery', () => {
  it('roundtrips completed/current progress, time budget, locks and prescribed sets/rest', () => {
    const storage = memory();
    const active = unwrap(startExercise(plan(), 'bench', { snapshot, connection: 'live', nowMs: 1_000 }));
    expect(savePlan(storage, active)).toBeNull();
    expect(readPlan(storage, 2_000)).toEqual({ plan: active, error: null });
    const completed = unwrap(completeExercise(active, 'bench', 3_000));
    const locked = unwrap(setExerciseLock(completed, 'leg', true));
    savePlan(storage, locked);
    expect(readPlan(storage, 4_000).plan).toEqual(locked);
  });
  it('reconnects recommendations without replacing saved plan progress or preferences', () => {
    const storage = memory();
    const original = plan(); savePlan(storage, original);
    const restored = readPlan(storage, 1_000).plan!;
    expect(recommend(restored, { snapshot, connection: 'offline', nowMs: 1_000 })?.blocked).toBe(true);
    expect(recommend(restored, { snapshot: { ...snapshot, sessionId: 'server2', revision: 0 }, connection: 'live', nowMs: 1_000 })?.nextExerciseId).toBe('bench');
    expect(restored).toEqual(original);
    expect(readPlan(storage, 1_000).plan).toEqual(original);
  });
  it('rejects invalid JSON, unsupported versions, future timestamps, invalid states and dependency cycles', () => {
    const storage = memory();
    const original = plan();
    const cases: unknown[] = [
      { ...original, version: 2 },
      { ...original, exercises: original.exercises.map((exercise) => ({ ...exercise, state: 'completed' })) },
      { ...original, startedAtMs: 5_000, exercises: original.exercises.map((exercise, index) => index === 0 ? { ...exercise, state: 'in-progress', startedAtMs: 5_000 } : exercise) },
      { ...original, exercises: original.exercises.map((exercise) => ({ ...exercise, prerequisites: [exercise.id] })) },
    ];
    storage.setItem(GYM_PLAN_STORAGE_KEY, '{broken');
    expect(readPlan(storage, 1_000).error).toContain('could not be safely restored');
    for (const value of cases) {
      storage.setItem(GYM_PLAN_STORAGE_KEY, JSON.stringify(value));
      expect(readPlan(storage, 1_000).plan).toBeNull();
    }
  });
  it('handles unavailable or quota-exhausted storage without discarding the in-memory plan', () => {
    const original = plan();
    expect(readPlan(null, 1_000).error).toContain('unavailable');
    expect(savePlan(null, original)).toContain('unavailable');
    const storage: PlanStorage = { getItem: () => { throw new Error('Disabled'); }, setItem: () => { throw new Error('Quota'); } };
    expect(readPlan(storage, 1_000).plan).toBeNull();
    expect(savePlan(storage, original)).toContain('could not be saved');
    expect(original.exercises[0]?.state).toBe('pending');
  });
});
