import { z } from 'zod';
import { idSchema } from '../../../shared/api.js';
import { workoutPlanSchema } from '../../../shared/domain.js';
import type { WorkoutPlan } from '../../../shared/domain.js';
import type { PlanResult } from './planner.js';

export function applyAiSelection(candidate: WorkoutPlan, response: unknown): PlanResult {
  const parsed = z.strictObject({
    exerciseIds: z.array(idSchema).min(1).max(20),
    rationale: z.string().trim().max(240).optional(),
    provider: z.literal('OpenAI'),
  }).safeParse(response);
  if (!parsed.success || candidate.startedAtMs !== undefined || candidate.exercises.some((exercise) => exercise.state !== 'pending' || exercise.locked)) {
    return { ok: false, error: 'AI selection must use a new, unlocked curated plan.' };
  }
  const ids = parsed.data.exerciseIds;
  const byId = new Map(candidate.exercises.map((exercise) => [exercise.id, exercise]));
  if (new Set(ids).size !== ids.length || ids.some((id) => !byId.has(id))) return { ok: false, error: 'AI selected an unknown or repeated exercise.' };
  const exercises = ids.map((id) => byId.get(id)!);
  if (exercises.some((exercise, index) => exercise.prerequisites.some((id) => !ids.slice(0, index).includes(id)))) {
    return { ok: false, error: 'AI selection would remove or reorder a required prerequisite.' };
  }
  const seconds = exercises.reduce((sum, exercise, index) => sum + exercise.durationSec + (index < exercises.length - 1 ? exercise.restSec : 0), 0);
  if (seconds > candidate.durationBudgetSec) return { ok: false, error: 'AI selection exceeds the time budget.' };
  const plan = workoutPlanSchema.safeParse({ ...candidate, generation: 'ai-selection', exercises });
  return plan.success ? { ok: true, plan: plan.data } : { ok: false, error: 'AI plan failed local validation.' };
}
