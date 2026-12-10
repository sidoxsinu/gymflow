import { workoutPlanSchema } from '../../../shared/domain.js';
import type { WorkoutPlan } from '../../../shared/domain.js';

export const GYM_PLAN_STORAGE_KEY = 'gymflow.member.gym.v1';
export const HOME_PLAN_STORAGE_KEY = 'gymflow.member.home.v1';
const ACTIVE_MODE_STORAGE_KEY = 'gymflow.member.active-mode.v1';
export interface PlanStorage { getItem(key: string): string | null; setItem(key: string, value: string): void; removeItem?(key: string): void }
export interface RestoredPlan { plan: WorkoutPlan | null; error: string | null }

export function readPlan(storage: PlanStorage | null, nowMs: number): RestoredPlan {
  if (!storage) return { plan: null, error: 'Local storage is unavailable. Workout progress will last only while this page stays open.' };
  try {
    const mode = storage.getItem(ACTIVE_MODE_STORAGE_KEY) === 'home' ? 'home' : 'gym';
    const raw = storage.getItem(mode === 'home' ? HOME_PLAN_STORAGE_KEY : GYM_PLAN_STORAGE_KEY);
    if (!raw) return { plan: null, error: null };
    const parsed = workoutPlanSchema.safeParse(JSON.parse(raw));
    if (!parsed.success || parsed.data.mode !== mode) throw new Error('Invalid stored plan');
    const plan = parsed.data;
    for (const exercise of plan.exercises) {
      if (exercise.loggedSets?.some((set) => set.completedAtMs > nowMs)) throw new Error('Invalid future set timestamp');
      if (exercise.state === 'pending' && (exercise.startedAtMs !== undefined || exercise.completedAtMs !== undefined)) throw new Error('Invalid pending progress');
      if (exercise.state !== 'pending' && (exercise.startedAtMs === undefined || exercise.startedAtMs > nowMs)) throw new Error('Invalid start time');
      if (exercise.state === 'in-progress' && exercise.completedAtMs !== undefined) throw new Error('Invalid active progress');
      if (exercise.state === 'completed' && (exercise.completedAtMs === undefined || exercise.completedAtMs > nowMs || exercise.completedAtMs < exercise.startedAtMs!)) throw new Error('Invalid completion time');
      if (exercise.state !== 'pending' && !exercise.prerequisites.every((id) => {
        const prerequisite = plan.exercises.find((item) => item.id === id);
        return prerequisite?.state === 'completed' && prerequisite.completedAtMs! <= exercise.startedAtMs!;
      })) throw new Error('Invalid prerequisite progress');
    }
    const started = plan.exercises.filter((exercise) => exercise.startedAtMs !== undefined);
    if (started.length && (plan.startedAtMs === undefined || plan.startedAtMs !== Math.min(...started.map((exercise) => exercise.startedAtMs!)))) {
      throw new Error('Invalid session start');
    }
    if (!started.length && plan.startedAtMs !== undefined) throw new Error('Unexpected session start');
    return { plan, error: null };
  } catch {
    return { plan: null, error: 'Saved workout could not be safely restored. Create a new plan; the invalid saved data will only be replaced when you do.' };
  }
}

export function savePlan(storage: PlanStorage | null, plan: WorkoutPlan): string | null {
  if (!storage) return 'Local storage is unavailable. Keep this page open to retain workout progress.';
  try {
    storage.setItem(plan.mode === 'home' ? HOME_PLAN_STORAGE_KEY : GYM_PLAN_STORAGE_KEY, JSON.stringify(workoutPlanSchema.parse(plan)));
    storage.setItem(ACTIVE_MODE_STORAGE_KEY, plan.mode);
    return null;
  }
  catch { return 'Workout is active, but progress could not be saved on this device. Keep this page open.'; }
}

export function clearPlanStorage(storage: PlanStorage | null) {
  if (!storage?.removeItem) return;
  try {
    storage.removeItem(GYM_PLAN_STORAGE_KEY);
    storage.removeItem(HOME_PLAN_STORAGE_KEY);
    storage.removeItem(ACTIVE_MODE_STORAGE_KEY);
  } catch { /* Ignore storage restrictions. */ }
}

export function browserPlanStorage(): PlanStorage | null {
  try { return typeof window === 'undefined' ? null : window.localStorage; }
  catch { return null; }
}
