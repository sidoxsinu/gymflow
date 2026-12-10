import { z } from 'zod';
import type { Exercise, HomeEquipment, HomeSpace, WorkoutTemplate } from '../../../shared/domain.js';

export const homeSetupSchema = z.strictObject({
  inventory: z.array(z.enum(['bodyweight', 'mat', 'dumbbells', 'resistance-band'])).max(4),
  space: z.enum(['standing', 'mat', 'large']),
});
export type HomeSetup = z.infer<typeof homeSetupSchema>;
export const defaultHomeSetup: HomeSetup = { inventory: ['bodyweight', 'mat'], space: 'mat' };
const spaceSize: Record<HomeSpace, number> = { standing: 0, mat: 1, large: 2 };

export function homeExerciseBlock(exercise: Exercise, setup: HomeSetup | undefined): string | null {
  if (!setup) return 'Set your home inventory and available space first.';
  const missing = (exercise.homeRequirements ?? []).filter((item) => !setup.inventory.includes(item));
  if (missing.length) return `Needs ${missing.map((item) => item.replace('-', ' ')).join(', ')} in your home inventory.`;
  if (spaceSize[setup.space] < spaceSize[exercise.minimumSpace ?? 'standing']) return `Needs ${exercise.minimumSpace} space.`;
  return null;
}

function homeExercise(id: string, name: string, index: number, requirements: HomeEquipment[], space: HomeSpace, durationSec = 180): Exercise {
  return { id, name, originalIndex: index, eligibleEquipmentIds: [], durationSec, sets: 3, reps: 10,
    restSec: 30, prerequisites: [], locked: false, state: 'pending', approvedAlternativeIds: [],
    homeRequirements: requirements, minimumSpace: space };
}

/** Curated examples, not a personalized prescription or an equivalence claim. */
export const homeWorkoutTemplates: WorkoutTemplate[] = [
  { id: 'home-full-body', name: 'Home full body', exercises: [
    homeExercise('home-squat', 'Bodyweight squats', 0, ['bodyweight'], 'standing'),
    { ...homeExercise('home-row', 'Dumbbell row', 1, ['dumbbells'], 'standing'), approvedAlternativeIds: ['home-band-row', 'home-hinge'] },
    { ...homeExercise('home-bridge', 'Glute bridge', 2, ['bodyweight', 'mat'], 'mat'), approvedAlternativeIds: ['home-hinge'] },
    homeExercise('home-band', 'Resistance band pull-apart', 3, ['resistance-band'], 'standing'),
  ] },
  { id: 'home-movement', name: 'Home movement', exercises: [
    homeExercise('home-march', 'Standing march', 0, ['bodyweight'], 'standing', 120),
    homeExercise('home-step', 'Side steps', 1, ['bodyweight'], 'large', 120),
    { ...homeExercise('home-floor', 'Mat leg raises', 2, ['bodyweight', 'mat'], 'mat'), approvedAlternativeIds: ['home-knees'] },
  ] },
];

export const homeAlternativeCatalog: Exercise[] = [
  homeExercise('home-band-row', 'Seated resistance band row', 0, ['resistance-band', 'mat'], 'mat'),
  homeExercise('home-hinge', 'Standing bodyweight hip hinge', 0, ['bodyweight'], 'standing'),
  homeExercise('home-knees', 'Standing knee raises', 0, ['bodyweight'], 'standing'),
];
