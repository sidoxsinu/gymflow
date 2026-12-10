import { describe, expect, it } from 'vitest';
import type { Snapshot, PublicMachine } from '../../../shared/api.js';
import type { WorkoutPlan } from '../../../shared/domain.js';
import { applyReroute, completeExercise, createPlan, recommend, setExerciseLock, startExercise, timeBudgetWarning } from './planner.js';
import type { PlanResult, RoutingContext } from './planner.js';

export function requirePlan(result: PlanResult): WorkoutPlan {
  if (!result.ok) throw new Error(result.error);
  return result.plan;
}
export function demoPlan(): WorkoutPlan {
  return requirePlan(createPlan({ templateId: 'full-body', mode: 'gym', durationBudgetSec: 1800, lockedExerciseIds: [] }, 'plan-test'));
}
function machine(id: string, status: PublicMachine['status'] = 'available'): PublicMachine {
  return { id, name: id, category: 'strength', status, conflict: false, reason: 'Explicit synthetic unit test', source: 'camera', lastObservedAgeMs: 0 };
}
export function context(overrides: Partial<RoutingContext> = {}): RoutingContext {
  const snapshot: Snapshot = { protocolVersion: 1, sessionId: 'session-one', revision: 1, serverTime: 1,
    analyzerOnline: true, producerAgeMs: 0, mode: 'simulated', machines: [machine('M001'), machine('M002'), machine('M003')] };
  return { snapshot, connection: 'live', nowMs: 1_000, ...overrides };
}
function benchOccupied(): RoutingContext {
  const current = context();
  return { ...current, snapshot: { ...current.snapshot!, machines: [machine('M001', 'occupied'), machine('M002'), machine('M003')] } };
}

describe('curated planning', () => {
  it('validates templates/budgets/locks and preserves prescribed values', () => {
    const plan = demoPlan();
    expect(plan.exercises.map((exercise) => [exercise.sets, exercise.reps, exercise.restSec])).toEqual([[3, 10, 45], [3, 10, 45], [3, 10, 45]]);
    for (const input of [
      { templateId: 'missing', durationBudgetSec: 1800, mode: 'gym' as const, lockedExerciseIds: [] },
      { templateId: 'full-body', durationBudgetSec: -1, mode: 'gym' as const, lockedExerciseIds: [] },
      { templateId: 'full-body', durationBudgetSec: 1800, mode: 'gym' as const, lockedExerciseIds: ['missing'] },
      { templateId: 'full-body', durationBudgetSec: 1800, mode: 'home' as const, lockedExerciseIds: [] },
    ]) expect(createPlan(input, 'test').ok).toBe(false);
  });
  it('warns rather than cutting the plan to fit insufficient time', () => {
    const plan = { ...demoPlan(), durationBudgetSec: 60 };
    expect(timeBudgetWarning(plan, 1_000)).toContain('No sets or rest have been removed');
    expect(plan.exercises).toHaveLength(3);
  });
});

describe('explicit reroute demo', () => {
  it('suggests row for occupied bench without mutation, requires apply before start, and preserves history', () => {
    const initial = demoPlan();
    const occupied = benchOccupied();
    const proposal = recommend(initial, occupied)!;
    expect(proposal.newRemainingOrder).toEqual(['row', 'leg', 'bench']);
    expect(initial.exercises.map((exercise) => exercise.id)).toEqual(['bench', 'row', 'leg']);
    expect(startExercise(initial, 'row', occupied).ok).toBe(false);
    const applied = requirePlan(applyReroute(initial, proposal, occupied));
    const active = requirePlan(startExercise(applied, 'row', occupied));
    expect(active.exercises[0]).toMatchObject({ id: 'row', state: 'in-progress', startedAtMs: 1_000 });
    const allFree = context({ nowMs: 2_000 });
    expect(recommend(active, allFree)?.reason).toContain('current exercise stays in place');
    expect(startExercise(active, 'bench', allFree).ok).toBe(false);
    const completed = requirePlan(completeExercise(active, 'row', 2_000));
    expect(recommend(completed, allFree)?.reason).toContain('Rest');
    const rested = context({ nowMs: 47_000 });
    const next = recommend(completed, rested)!;
    expect(next.nextExerciseId).toBe('bench');
    const reordered = requirePlan(applyReroute(completed, next, rested));
    expect(reordered.exercises[0]).toEqual(completed.exercises[0]);
    expect(reordered.exercises.map((exercise) => exercise.id)).toEqual(['row', 'bench', 'leg']);
    expect(requirePlan(startExercise(reordered, 'bench', rested)).exercises[1]?.state).toBe('in-progress');
  });
  it('rejects a proposal from an old snapshot, plan revision or server session', () => {
    const plan = demoPlan();
    const current = benchOccupied();
    const proposal = recommend(plan, current)!;
    expect(applyReroute(plan, proposal, { ...current, snapshot: { ...current.snapshot!, revision: 2 } }).ok).toBe(false);
    expect(applyReroute(plan, proposal, { ...current, snapshot: { ...current.snapshot!, sessionId: 'restarted' } }).ok).toBe(false);
    expect(applyReroute({ ...plan, revision: 2 }, proposal, current).ok).toBe(false);
    expect(applyReroute(plan, { ...proposal, newRemainingOrder: ['bench', 'leg', 'row'] }, current).ok).toBe(false);
  });
  it('keeps results deterministic for equal evidence', () => {
    const plan = demoPlan();
    expect(recommend(plan, benchOccupied())).toEqual(recommend(structuredClone(plan), benchOccupied()));
  });
  it('allows pending-only changes during an active exercise without moving or restarting it', () => {
    const initial = demoPlan();
    const active = requirePlan(startExercise(initial, 'bench', context()));
    const rowOccupied = context();
    rowOccupied.snapshot!.machines = [machine('M001'), machine('M003', 'occupied'), machine('M002')];
    const proposal = recommend(active, rowOccupied)!;
    expect(proposal).toMatchObject({ blocked: true, nextExerciseId: null, newRemainingOrder: ['leg', 'row'] });
    const applied = requirePlan(applyReroute(active, proposal, rowOccupied));
    expect(applied.exercises.map((exercise) => exercise.id)).toEqual(['bench', 'leg', 'row']);
    expect(applied.exercises[0]).toEqual(active.exercises[0]);
  });
});

describe('safety constraints', () => {
  it('does not cross a locked first exercise or a locked middle barrier', () => {
    const plan = demoPlan();
    const locked = requirePlan(setExerciseLock(plan, 'bench', true));
    expect(recommend(locked, benchOccupied())).toMatchObject({ blocked: true, newRemainingOrder: ['bench', 'row', 'leg'] });
    const middleLocked = requirePlan(setExerciseLock(plan, 'row', true));
    expect(recommend(middleLocked, benchOccupied())?.newRemainingOrder).toEqual(['bench', 'row', 'leg']);
  });
  it('honors prerequisite DAG and earliest-start constraints', () => {
    const plan = demoPlan();
    plan.exercises[1]!.prerequisites = ['bench'];
    const proposal = recommend(plan, benchOccupied())!;
    expect(proposal.newRemainingOrder).toEqual(['leg', 'bench', 'row']);
    const fixed = { ...plan, exercises: plan.exercises.map((exercise) => ({ ...exercise, locked: true })) };
    expect(startExercise(fixed, 'row', context()).ok).toBe(false);
    const earliest = demoPlan(); earliest.exercises[0]!.earliestStartMs = 20_000;
    expect(startExercise(earliest, 'bench', context()).ok).toBe(false);
  });
  it.each(['stale', 'offline'] as const)('never starts or applies from %s transport but permits active completion', (connection) => {
    const plan = demoPlan();
    const current = context({ connection });
    expect(recommend(plan, current)?.blocked).toBe(true);
    expect(startExercise(plan, 'bench', current).ok).toBe(false);
    expect(applyReroute(plan, recommend(plan, context())!, current).ok).toBe(false);
    const active = requirePlan(startExercise(plan, 'bench', context()));
    expect(completeExercise(active, 'bench', 2_000).ok).toBe(true);
  });
  it('never treats missing/unknown/conflicting/expired evidence as available', () => {
    for (const change of [{ status: 'unknown' as const }, { conflict: true }, { lastObservedAgeMs: 5_000 }, { lastObservedAgeMs: null }, { source: 'none' as const }]) {
      const current = context(); current.snapshot!.machines = [Object.assign(machine('M001'), change)];
      expect(recommend(demoPlan(), current)?.blocked).toBe(true);
      expect(startExercise(demoPlan(), 'bench', current).ok).toBe(false);
    }
  });
  it('does not complete pending/complete exercises or mutate locked active state', () => {
    const plan = demoPlan();
    expect(completeExercise(plan, 'bench', 2_000).ok).toBe(false);
    const active = requirePlan(startExercise(plan, 'bench', context()));
    expect(setExerciseLock(active, 'bench', true).ok).toBe(false);
    expect(completeExercise(active, 'bench', 500).ok).toBe(false);
    const complete = requirePlan(completeExercise(active, 'bench', 2_000));
    expect(completeExercise(complete, 'bench', 3_000).ok).toBe(false);
  });
  it('finishes honestly with no invented next exercise', () => {
    const plan = demoPlan();
    plan.exercises = plan.exercises.map((exercise) => ({ ...exercise, state: 'completed', startedAtMs: 1, completedAtMs: 2 }));
    expect(recommend(plan, context())).toBeNull();
  });
});
