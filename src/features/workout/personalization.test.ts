import { describe, expect, it } from 'vitest';
import type { WorkoutPlan } from '../../../shared/domain.js';
import { workoutPlanSchema } from '../../../shared/domain.js';
import { machine } from '../../../shared/test-fixtures.js';
import { gymAlternatives, substituteGymExercise } from './substitutions.js';
import { homeAlternatives, substituteHomeExercise } from '../home/substitutions.js';
import type { HomeSetup } from '../home/home.js';
import { addCompletedHistory, readHistory, saveHistory } from './history.js';
import { createPlan, startExercise, completeExercise, logExerciseSet, logExerciseInterval, setExerciseLock } from './planner.js';
import type { PlanResult } from './planner.js';
import { defaultFitnessProfile, personalizedTemplates } from './personalize.js';

function unwrap(result: PlanResult): WorkoutPlan { if (!result.ok) throw new Error(result.error); return result.plan; }
const full: HomeSetup = { inventory: ['bodyweight', 'mat', 'dumbbells'], space: 'mat' };
const context = { snapshot: null, connection: 'offline' as const, nowMs: 1000, homeSetup: full };
function home() { return unwrap(createPlan({ mode: 'home', templateId: 'home-full-body', durationBudgetSec: 900,
  lockedExerciseIds: [], homeInventory: full.inventory, homeSpace: full.space }, 'tracking')); }

describe('personalized plans and recorded workout progress', () => {
  it('uses actual registry IDs and preferences, varies goal/level, and respects initial profile time', () => {
    const registry = [machine({ id: 'CUSTOM-BENCH', name: 'Bench press' }), machine({ id: 'CUSTOM-ROW', name: 'Cable row' })];
    const profile = { ...defaultFitnessProfile, goal: 'strength' as const, level: 'advanced' as const,
      preferredEquipmentIds: ['CUSTOM-ROW'], timeBudgetMinutes: 5 };
    const templates = personalizedTemplates(profile, registry);
    const gym = templates[0]!;
    expect(gym.exercises[0]?.eligibleEquipmentIds).toEqual(['CUSTOM-ROW']);
    expect(gym.exercises[0]?.sets).toBe(4);
    expect(gym.exercises[0]?.reps).toBe(8);
    expect(gym.exercises.reduce((sum, exercise, index) => sum + exercise.durationSec + (index ? gym.exercises[index - 1]!.restSec : 0), 0)).toBeLessThanOrEqual(300);
    expect(personalizedTemplates(profile, [registry[0]!])[0]!.exercises.flatMap((exercise) => exercise.eligibleEquipmentIds)).not.toContain('CUSTOM-ROW');
    const mobility = personalizedTemplates({ ...defaultFitnessProfile, goal: 'mobility' }, registry)[0]!;
    expect(mobility.exercises.every((exercise) => exercise.eligibleEquipmentIds.length === 0)).toBe(true);
    expect(mobility.exercises[0]?.sets).toBe(2);
  });

  it('supports lat pulldown and treadmill presets, and records interval seconds without fabricated reps', () => {
    const machines = [machine({ id: 'LAT', name: 'Lat pulldown' }), machine({ id: 'RUN', name: 'Treadmill' }), machine({ id: 'OTHER', name: 'Unrecognized station' })];
    const short = personalizedTemplates({ ...defaultFitnessProfile, timeBudgetMinutes: 5 }, machines)[0]!;
    const long = personalizedTemplates({ ...defaultFitnessProfile, timeBudgetMinutes: 30 }, machines)[0]!;
    expect(long.exercises.some((exercise) => exercise.name === 'Lat pulldown' && exercise.eligibleEquipmentIds[0] === 'LAT')).toBe(true);
    expect(long.exercises.some((exercise) => exercise.name === 'Treadmill walk')).toBe(true);
    expect(short.exercises.length).toBeLessThan(long.exercises.length);
    expect(long.exercises.flatMap((exercise) => exercise.eligibleEquipmentIds)).not.toContain('OTHER');
    const interval = long.exercises.find((exercise) => exercise.name === 'Treadmill walk')!;
    const plan: WorkoutPlan = { version: 1, id: 'interval', name: 'Walk', mode: 'gym', revision: 0, startedAtMs: 1000,
      durationBudgetSec: 300, exercises: [{ ...interval, state: 'in-progress', startedAtMs: 1000 }] };
    expect(logExerciseSet(plan, interval.id, 10, 2000).ok).toBe(false);
    expect(logExerciseInterval(plan, interval.id, 1500).ok).toBe(false);
    const logged = unwrap(logExerciseInterval(plan, interval.id, 61_000));
    expect(logged.exercises[0]?.loggedSets).toEqual([{ durationSec: 60, completedAtMs: 61_000 }]);
    expect(workoutPlanSchema.safeParse(logged).success).toBe(true);
  });

  it('records actual reps only for active work, preserves rest and rejects invalid or extra sets', () => {
    const initial = home();
    expect(logExerciseSet(initial, 'home-squat', 10, 1000).ok).toBe(false);
    const active = unwrap(startExercise(initial, 'home-squat', context));
    expect(logExerciseSet(active, 'home-squat', 1.5, 2000).ok).toBe(false);
    let logged = unwrap(logExerciseSet(active, 'home-squat', 8, 2000));
    expect(logged.exercises[0]?.loggedSets).toEqual([{ reps: 8, completedAtMs: 2000 }]);
    expect(logExerciseSet(logged, 'home-squat', 9, 2001).ok).toBe(false);
    logged = unwrap(logExerciseSet(logged, 'home-squat', 9, 32_000));
    logged = unwrap(logExerciseSet(logged, 'home-squat', 7, 62_000));
    expect(logExerciseSet(logged, 'home-squat', 5, 92_000).ok).toBe(false);
    expect(completeExercise(logged, 'home-squat', 60_000).ok).toBe(false);
    const completed = unwrap(completeExercise(logged, 'home-squat', 63_000));
    expect(completed.exercises[0]?.loggedSets?.map((set) => set.reps)).toEqual([8, 9, 7]);
    expect(workoutPlanSchema.safeParse(completed).success).toBe(true);
    expect(active.exercises[0]?.loggedSets).toBeUndefined();
  });

  it('accepts only eligible curated Home substitutions with current revision and protected items intact', () => {
    const initial = home();
    const noDumbbells: HomeSetup = { inventory: ['bodyweight', 'mat'], space: 'mat' };
    const options = homeAlternatives(initial, noDumbbells);
    expect(options.some((option) => option.exerciseId === 'home-row' && option.alternativeId === 'home-hinge')).toBe(true);
    expect(substituteHomeExercise(initial, 'home-row', 'home-hinge', 99, noDumbbells).ok).toBe(false);
    const updated = unwrap(substituteHomeExercise(initial, 'home-row', 'home-hinge', initial.revision, noDumbbells));
    expect(updated.exercises[1]?.name).toBe('Standing bodyweight hip hinge');
    expect(updated.exercises[1]?.id).toBe(initial.exercises[1]?.id);
    expect(updated.exercises[1]?.sets).toBe(initial.exercises[1]?.sets);
    expect(updated.exercises[1]?.restSec).toBe(initial.exercises[1]?.restSec);
    expect(updated.exercises[0]).toEqual(initial.exercises[0]);
    const locked = unwrap(setExerciseLock(initial, 'home-row', true));
    expect(homeAlternatives(locked, noDumbbells)).toEqual([]);
    expect(substituteHomeExercise(initial, 'home-row', 'home-band-row', initial.revision, noDumbbells).ok).toBe(false);
    const active = unwrap(startExercise(initial, 'home-squat', context));
    const accepted = unwrap(substituteHomeExercise(active, 'home-row', 'home-hinge', active.revision, noDumbbells));
    expect(accepted.exercises[0]).toEqual(active.exercises[0]);
  });

  it('keeps completed history once per session and never invents prescribed set completions', () => {
    const original = home();
    expect(addCompletedHistory([], original)).toEqual([]);
    let completed = original;
    for (const [index, exercise] of original.exercises.entries()) {
      const nowMs = 1000 + index * 40_000;
      completed = unwrap(startExercise(completed, exercise.id, { ...context, nowMs }));
      completed = unwrap(logExerciseSet(completed, exercise.id, 6, nowMs + 1000));
      // Explicit finish-early records one actual set, never fabricates remaining sets.
      completed = unwrap(completeExercise(completed, exercise.id, nowMs + 2000));
    }
    let history = addCompletedHistory([], completed);
    history = addCompletedHistory(history, completed);
    expect(history).toHaveLength(1);
    expect(history[0]?.exercises.every((exercise) => exercise.loggedSets?.length === 1)).toBe(true);
    const entries = new Map<string, string>();
    const storage = { getItem: (key: string) => entries.get(key) ?? null, setItem: (key: string, value: string) => { entries.set(key, value); } };
    expect(saveHistory(storage, history)).toBeNull();
    expect(readHistory(storage)).toEqual(history);
    expect(readHistory({ ...storage, getItem: () => '{broken' })).toEqual([]);
  });
});

 it('groups equivalent stations and refuses stale or protected gym substitutions', () => {
  const registry = [machine({id:'BENCH-1',name:'Bench press',status:'occupied'}), machine({id:'BENCH-2',name:'Bench press',status:'unknown'})];
  const templates = personalizedTemplates(defaultFitnessProfile,registry);
  const presses = templates[0]!.exercises.filter((exercise) => exercise.name === 'Chest press');
  expect(presses).toHaveLength(1); expect(presses[0]!.eligibleEquipmentIds).toEqual(['BENCH-1','BENCH-2']);
  const plan = unwrap(createPlan({mode:'gym',templateId:'personalized-gym',durationBudgetSec:1800,lockedExerciseIds:[]},'substitution',templates));
  expect(gymAlternatives(plan,null)[0]?.alternativeId).toBe('wall-pushup');
  expect(substituteGymExercise(plan,'BENCH-1','wall-pushup',plan.revision+1,null).ok).toBe(false);
  const changed = unwrap(substituteGymExercise(plan,'BENCH-1','wall-pushup',plan.revision,null));
  expect(changed.exercises[0]).toMatchObject({id:'BENCH-1',name:'Wall push-up',sets:plan.exercises[0]!.sets,reps:plan.exercises[0]!.reps,eligibleEquipmentIds:[]});
  const locked = unwrap(setExerciseLock(plan,'BENCH-1',true));
  expect(gymAlternatives(locked,null)).toEqual([]);
 });
