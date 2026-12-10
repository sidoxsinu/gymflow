import type { WorkoutPlan } from '../../../shared/domain.js';
import type { MemberViewProps } from '../../../shared/views.js';
import type { PlanResult } from '../workout/planner.js';
import { homeAlternativeCatalog, homeExerciseBlock } from './home.js';
import type { HomeSetup } from './home.js';

export function homeAlternatives(plan: WorkoutPlan | null, setup?: HomeSetup): NonNullable<MemberViewProps['homeAlternatives']> {
  if (!plan || plan.mode !== 'home') return [];
  return plan.exercises.flatMap((exercise) => {
    if (exercise.state !== 'pending' || exercise.locked || homeExerciseBlock(exercise, setup) === null) return [];
    return homeAlternativeCatalog.filter((alternative) => exercise.approvedAlternativeIds.includes(alternative.id)
      && homeExerciseBlock(alternative, setup) === null).map((alternative) => ({ exerciseId: exercise.id, alternativeId: alternative.id,
      name: alternative.name, reason: `${exercise.name} needs unavailable equipment or space. ${alternative.name} is a curated different movement that fits your setup, not an equivalent exercise. Your sets, repetitions, rest and position stay unchanged.` }));
  });
}
export function substituteHomeExercise(plan: WorkoutPlan, exerciseId: string, alternativeId: string, revision: number, setup?: HomeSetup): PlanResult {
  if (revision !== plan.revision) return { ok: false, error: 'Your plan changed. Review the latest alternative before accepting.' };
  const proposal = homeAlternatives(plan, setup).find((item) => item.exerciseId === exerciseId && item.alternativeId === alternativeId);
  const alternative = homeAlternativeCatalog.find((item) => item.id === alternativeId);
  if (!proposal || !alternative) return { ok: false, error: 'This alternative is no longer eligible. Locked, active and completed exercises cannot be replaced.' };
  return { ok: true, plan: { ...plan, revision: plan.revision + 1, exercises: plan.exercises.map((exercise) => exercise.id === exerciseId
    ? { ...exercise, name: alternative.name, homeRequirements: alternative.homeRequirements, minimumSpace: alternative.minimumSpace,
      substitutedFrom: exercise.name, approvedAlternativeIds: [] } : exercise) } };
}
