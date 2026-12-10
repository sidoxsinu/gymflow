import { describe, expect, it } from 'vitest';
import type { PlanInput, WorkoutPlan } from '../../../shared/domain.js';
import { applyReroute, completeExercise, createPlan, recommend, setExerciseLock, startExercise, updateHomePlan } from '../workout/planner.js';
import type { PlanResult, RoutingContext } from '../workout/planner.js';
import { GYM_PLAN_STORAGE_KEY, HOME_PLAN_STORAGE_KEY, readPlan, savePlan } from '../workout/storage.js';
import { homeExerciseBlock, homeWorkoutTemplates } from './home.js';
import type { HomeSetup } from './home.js';
import { readHomeSetup, saveHomeSetup } from './storage.js';

const full: HomeSetup = { inventory: ['bodyweight', 'mat', 'dumbbells', 'resistance-band'], space: 'large' };
function input(setup: HomeSetup = full): PlanInput {
  return { mode: 'home', templateId: 'home-full-body', durationBudgetSec: 900, lockedExerciseIds: [], homeInventory: setup.inventory, homeSpace: setup.space };
}
function unwrap(result: PlanResult): WorkoutPlan { if (!result.ok) throw new Error(result.error); return result.plan; }
function context(homeSetup: HomeSetup | undefined = full, nowMs = 1000): RoutingContext {
  return { snapshot: null, connection: 'offline', nowMs, homeSetup };
}
function plan() { return unwrap(createPlan(input(), 'home-test')); }

describe('local home workouts', () => {
  it('filters initial curated inventory and space honestly, including no eligible exercises', () => {
    const standing: HomeSetup = { inventory: ['bodyweight', 'mat'], space: 'standing' };
    expect(unwrap(createPlan(input(standing), 'standing')).exercises.map((exercise) => exercise.id)).toEqual(['home-squat']);
    expect(unwrap(createPlan(input({ ...standing, space: 'mat' }), 'mat')).exercises.map((exercise) => exercise.id)).toEqual(['home-squat', 'home-bridge']);
    const movement = { ...input(standing), templateId: 'home-movement' };
    expect(unwrap(createPlan(movement, 'small')).exercises.map((exercise) => exercise.id)).toEqual(['home-march']);
    expect(unwrap(createPlan({ ...movement, homeSpace: 'large' }, 'large')).exercises).toHaveLength(3);
    expect(createPlan(input({ inventory: [], space: 'standing' }), 'empty').ok).toBe(false);
    expect(homeExerciseBlock(homeWorkoutTemplates[0]!.exercises[1]!, standing)).toContain('dumbbells');
  });

  it('starts and completes offline without granting offline permission to gym exercises', () => {
    const original = plan();
    expect(recommend(original, context())?.nextExerciseId).toBe('home-squat');
    const active = unwrap(startExercise(original, 'home-squat', context()));
    const done = unwrap(completeExercise(active, 'home-squat', 2000));
    expect(done.exercises[0]?.state).toBe('completed');
    expect(recommend(done, context(full, 2000))?.reason).toContain('Rest for 30');
    expect(startExercise(done, 'home-row', context(full, 2000)).ok).toBe(false);
    expect(startExercise(done, 'home-row', context(full, 32_000)).ok).toBe(true);
    const gym = unwrap(createPlan({ templateId: 'full-body', mode: 'gym', durationBudgetSec: 900, lockedExerciseIds: [] }, 'gym'));
    expect(startExercise(gym, 'bench', context()).ok).toBe(false);
    expect(recommend(gym, context())?.blocked).toBe(true);
  });

  it('requires explicit apply to move eligible pending work after setup removal and rejects an old proposal', () => {
    const original = plan();
    const active = unwrap(startExercise(original, 'home-squat', context()));
    const oldProposal = recommend(active, context())!;
    const reduced: HomeSetup = { inventory: ['bodyweight', 'mat'], space: 'mat' };
    const updated = unwrap(updateHomePlan(active, input(reduced)));
    expect(updated.exercises).toEqual(active.exercises);
    const next = recommend(updated, context(reduced))!;
    expect(next.newRemainingOrder).toEqual(['home-bridge', 'home-row', 'home-band']);
    expect(next.nextExerciseId).toBeNull();
    expect(applyReroute(updated, oldProposal, context(reduced)).ok).toBe(false);
    const accepted = unwrap(applyReroute(updated, next, context(reduced)));
    expect(accepted.exercises[0]).toEqual(active.exercises[0]);
    expect(accepted.exercises.map((exercise) => exercise.id)).toEqual(['home-squat', 'home-bridge', 'home-row', 'home-band']);
    const completed = unwrap(completeExercise(accepted, 'home-squat', 2000));
    expect(startExercise(completed, 'home-bridge', context(reduced, 2000)).ok).toBe(false);
    expect(startExercise(completed, 'home-bridge', context(reduced, 32_000)).ok).toBe(true);
    expect(updated.exercises).toEqual(original.exercises.map((exercise, index) => index === 0 ? active.exercises[0] : exercise));
  });

  it('preserves locks and active work when equipment disappears; unavailable pending stays blocked', () => {
    let current = plan();
    current = unwrap(startExercise(current, 'home-squat', context()));
    current = unwrap(completeExercise(current, 'home-squat', 2000));
    current = unwrap(setExerciseLock(current, 'home-row', true));
    const reduced: HomeSetup = { inventory: ['bodyweight', 'mat'], space: 'mat' };
    const locked = unwrap(updateHomePlan(current, { ...input(reduced), durationBudgetSec: 60 }));
    expect(locked.exercises).toEqual(current.exercises);
    const proposal = recommend(locked, context(reduced, 32_000))!;
    expect(proposal.blocked).toBe(true);
    expect(proposal.reason).toContain('dumbbells');
    expect(proposal.timeBudgetWarning).toContain('No sets or rest');
    expect(startExercise(locked, 'home-row', context(reduced, 32_000)).ok).toBe(false);
    const activeRow = unwrap(startExercise(current, 'home-row', context(full, 32_000)));
    const changed = unwrap(updateHomePlan(activeRow, input(reduced)));
    expect(completeExercise(changed, 'home-row', 33_000).ok).toBe(true);
    expect(changed.exercises).toEqual(activeRow.exercises);
  });

  it('restores local home progress and setup separately from gym and fails closed when setup is missing', () => {
    const values = new Map<string, string>();
    const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); } };
    const gym = unwrap(createPlan({ templateId: 'full-body', mode: 'gym', durationBudgetSec: 900, lockedExerciseIds: [] }, 'gym'));
    savePlan(storage, gym);
    const active = unwrap(startExercise(plan(), 'home-squat', context()));
    expect(savePlan(storage, active)).toBeNull();
    expect(saveHomeSetup(storage, full)).toBeNull();
    expect(readPlan(storage, 2000).plan).toEqual(active);
    expect(readHomeSetup(storage)).toEqual(full);
    expect(values.has(HOME_PLAN_STORAGE_KEY)).toBe(true);
    expect(JSON.parse(values.get(GYM_PLAN_STORAGE_KEY)!).id).toBe('gym');
    const missing = { snapshot: null, connection: 'offline', nowMs: 1000 } as const;
    expect(recommend(plan(), missing)?.blocked).toBe(true);
    expect(startExercise(plan(), 'home-squat', missing).ok).toBe(false);
    expect(readHomeSetup({ getItem: () => '{broken', setItem: () => undefined })).toBeUndefined();
  });
});
