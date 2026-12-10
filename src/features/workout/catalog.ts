import type { Exercise, WorkoutTemplate } from '../../../shared/domain.js';

function exercise(id: string, name: string, equipmentId: string, originalIndex: number, durationSec: number): Exercise {
  return { id, name, originalIndex, eligibleEquipmentIds: [equipmentId], durationSec,
    sets: 3, reps: 10, restSec: 45, prerequisites: [], locked: false,
    state: 'pending', approvedAlternativeIds: [] };
}

/** Curated demo routines, not personalized training or medical recommendations. */
export const workoutTemplates: WorkoutTemplate[] = [
  { id: 'full-body', name: 'Full body', exercises: [
    exercise('bench', 'Bench press', 'M001', 0, 300),
    exercise('row', 'Cable row', 'M003', 1, 300),
    exercise('leg', 'Leg press', 'M002', 2, 360),
  ] },
  { id: 'upper-body', name: 'Upper body', exercises: [
    exercise('bench', 'Bench press', 'M001', 0, 300),
    exercise('row', 'Cable row', 'M003', 1, 300),
    exercise('dumbbells', 'Dumbbell shoulder press', 'M004', 2, 300),
  ] },
];
