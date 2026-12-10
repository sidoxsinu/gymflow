import type { WorkoutPlan } from '../../../shared/domain.js';
import type { Snapshot } from '../../../shared/api.js';
import type { MemberViewProps } from '../../../shared/views.js';
import type { PlanResult } from './planner.js';

const alternatives = [
  { id: 'wall-pushup', name: 'Wall push-up', matches: /chest press|bench press/i, reason: 'A lower-load pushing movement using a clear wall.' },
  { id: 'standing-squat', name: 'Bodyweight squats', matches: /leg press/i, reason: 'An unloaded squat using a clear standing area.' },
];
export function gymAlternatives(plan: WorkoutPlan | null, snapshot: Snapshot | null): NonNullable<MemberViewProps['homeAlternatives']> {
  if (!plan || plan.mode !== 'gym') return [];
  return plan.exercises.flatMap((exercise) => {
    if (exercise.state !== 'pending' || exercise.locked || exercise.eligibleEquipmentIds.length === 0) return [];
    if (exercise.eligibleEquipmentIds.some((id) => snapshot?.machines.some((machine) => machine.id === id && machine.status === 'available' && !machine.conflict && (machine.lastObservedAgeMs ?? Infinity) < 5000))) return [];
    return alternatives.filter((alternative) => exercise.approvedAlternativeIds.includes(alternative.id) && alternative.matches.test(exercise.name)
      && !plan.exercises.some((other) => other.name.toLowerCase() === alternative.name.toLowerCase())).map((alternative) => ({
        exerciseId: exercise.id, alternativeId: alternative.id, name: alternative.name,
        reason: `${alternative.reason} Your equipment is not confirmed available. This is a different exercise, not an equivalent load. Accept only if it suits you; sets, reps, rest and order stay unchanged.`,
      }));
  });
}
export function substituteGymExercise(plan: WorkoutPlan, exerciseId: string, alternativeId: string, revision: number, snapshot: Snapshot | null): PlanResult {
  if (plan.revision !== revision || !gymAlternatives(plan, snapshot).some((item) => item.exerciseId === exerciseId && item.alternativeId === alternativeId)) return { ok: false, error: 'This alternative changed. Review the current suggestion; protected exercises are never replaced.' };
  const alternative = alternatives.find((item) => item.id === alternativeId)!;
  return { ok: true, plan: { ...plan, revision: plan.revision + 1, exercises: plan.exercises.map((exercise) => exercise.id === exerciseId
    ? { ...exercise, name: alternative.name, eligibleEquipmentIds: [], substitutedFrom: exercise.name, approvedAlternativeIds: [] } : exercise) } };
}
