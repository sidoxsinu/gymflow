import { workoutPlanSchema } from '../../../shared/domain.js';
import type { WorkoutPlan } from '../../../shared/domain.js';
import type { PlanStorage } from './storage.js';

export const HISTORY_KEY = 'gymflow.member.history.v1';
export function readHistory(storage: PlanStorage | null): WorkoutPlan[] {
  try {
    const value: unknown = JSON.parse(storage?.getItem(HISTORY_KEY) ?? '[]');
    if (!Array.isArray(value) || value.length > 50) return [];
    return value.flatMap((entry) => {
      const result = workoutPlanSchema.safeParse(entry);
      return result.success && result.data.exercises.every((exercise) => exercise.state === 'completed' && exercise.completedAtMs !== undefined) ? [result.data] : [];
    });
  } catch { return []; }
}
export function addCompletedHistory(history: WorkoutPlan[], plan: WorkoutPlan): WorkoutPlan[] {
  if (!plan.exercises.every((exercise) => exercise.state === 'completed')) return history;
  return [structuredClone(plan), ...history.filter((entry) => entry.id !== plan.id)].slice(0, 50);
}
export function saveHistory(storage: PlanStorage | null, history: WorkoutPlan[]): string | null {
  try {
    if (!storage) throw new Error('Storage unavailable');
    storage.setItem(HISTORY_KEY, JSON.stringify(history)); return null;
  } catch { return 'Workout history could not be saved. Keep this page open to retain it.'; }
}
