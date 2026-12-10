import type { WorkoutPlan } from '../../../shared/domain.js';

export function elapsedWorkoutSeconds(plan: WorkoutPlan | null, nowMs: number): number {
  if (!plan || plan.startedAtMs === undefined) return 0;
  const complete = plan.exercises.length > 0 && plan.exercises.every((exercise) => exercise.state === 'completed');
  const endMs = complete
    ? Math.max(plan.startedAtMs, ...plan.exercises.map((exercise) => exercise.completedAtMs ?? plan.startedAtMs!))
    : nowMs;
  return Math.max(0, (endMs - plan.startedAtMs) / 1000);
}
