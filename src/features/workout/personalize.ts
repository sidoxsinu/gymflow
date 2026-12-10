import type { PublicMachine } from '../../../shared/api.js';
import type { Exercise, WorkoutTemplate } from '../../../shared/domain.js';
import type { FitnessProfile } from '../../../shared/gym.js';
import { homeWorkoutTemplates } from '../home/home.js';
import { workoutTemplates } from './catalog.js';

export const defaultFitnessProfile: FitnessProfile = {
  displayName: 'Member', goal: 'fitness', level: 'beginner', preferredEquipmentIds: [], timeBudgetMinutes: 30,
};

/** Deterministic curated rules, not an LLM or personalized medical prescription. */
export function personalizedTemplates(profile: FitnessProfile, machines: PublicMachine[]): WorkoutTemplate[] {
  const sets = profile.level === 'beginner' ? 2 : profile.level === 'advanced' ? 4 : 3;
  const reps = profile.goal === 'strength' ? 8 : 10;
  const restSec = profile.goal === 'strength' ? 60 : 30;
  const dose = (exercise: Exercise): Exercise => ({ ...structuredClone(exercise), sets, reps, restSec, durationSec: sets * 60 });
  const make = (id: string, name: string, equipment: string[] = []): Exercise => dose({
    id, name, originalIndex: 0, eligibleEquipmentIds: equipment, durationSec: 120, sets, reps, restSec,
    prerequisites: [], locked: false, state: 'pending', approvedAlternativeIds: [],
  });
  const choices: { pattern: RegExp; id: string; name: string; timed?: boolean; alt?: string[] }[] = [
    { pattern: /incline/i, id: 'incline', name: 'Incline chest press', alt: ['wall-pushup'] },
    { pattern: /bench|chest press/i, id: 'press', name: 'Chest press', alt: ['wall-pushup'] },
    { pattern: /cable.*fly|chest fly/i, id: 'fly', name: 'Cable chest fly', alt: ['wall-pushup'] },
    { pattern: /row(?!ing)/i, id: 'row', name: 'Seated row' },
    { pattern: /lat.*pull|pull.*down/i, id: 'pulldown', name: 'Lat pulldown' },
    { pattern: /squat.*rack|barbell.*squat/i, id: 'squat-rack', name: 'Squat rack squat', alt: ['standing-squat'] },
    { pattern: /leg press/i, id: 'legs', name: 'Leg press', alt: ['standing-squat'] },
    { pattern: /leg extension/i, id: 'leg-ext', name: 'Leg extension', alt: ['standing-squat'] },
    { pattern: /leg curl/i, id: 'leg-curl', name: 'Leg curl' },
    { pattern: /shoulder|overhead/i, id: 'shoulder', name: 'Shoulder press' },
    { pattern: /treadmill/i, id: 'treadmill', name: 'Treadmill walk', timed: true },
    { pattern: /bike|cycle/i, id: 'bike', name: 'Stationary bike', timed: true },
    { pattern: /rowing machine|rower/i, id: 'rower', name: 'Rowing machine', timed: true },
    { pattern: /dumbbell/i, id: 'dumbbells', name: 'Dumbbell row' },
  ];
  const matchingMachines = [...machines].sort((a, b) => Number(profile.preferredEquipmentIds.includes(b.id)) - Number(profile.preferredEquipmentIds.includes(a.id)) || a.id.localeCompare(b.id));
  const gym: Exercise[] = [];
  if (profile.goal !== 'mobility') for (const machine of matchingMachines) {
    const choice = choices.find((candidate) => candidate.pattern.test(machine.name));
    if (choice) {
      const existing = gym.find((exercise) => exercise.name === choice.name);
      if (existing) { existing.eligibleEquipmentIds.push(machine.id); continue; }
      const exercise = make(machine.id, choice.name, [machine.id]);
      if (choice.alt) exercise.approvedAlternativeIds = choice.alt;
      gym.push(choice.timed ? { ...exercise, sets: 1, reps: undefined, durationSec: 300, restSec: 30 } : exercise);
    }
  }
  if (profile.goal === 'mobility') {
    gym.push(make('personal-march', 'Standing march'), make('personal-shoulders', 'Standing shoulder circles'), make('personal-calf', 'Standing calf raises'));
  } else {
    gym.push(make('personal-squat', 'Bodyweight squats'), make('personal-calf', 'Standing calf raises'));
  }
  // Equipment-backed exercises retain canonical IDs across registry reordering.
  // Resource-free IDs are made distinct if an owner happened to use the same label.
  const occupiedIds = new Set(gym.filter((exercise) => exercise.eligibleEquipmentIds.length > 0).map((exercise) => exercise.id));
  for (const exercise of gym.filter((item) => item.eligibleEquipmentIds.length === 0)) {
    const base = exercise.id; let suffix = 0;
    while (occupiedIds.has(exercise.id)) exercise.id = `${base}-${++suffix}`;
    occupiedIds.add(exercise.id);
  }
  function fit(exercises: Exercise[]): Exercise[] {
    const selected: Exercise[] = [];
    let seconds = 0;
    for (const exercise of exercises) {
      const cost = exercise.durationSec + (selected.length ? selected[selected.length - 1]!.restSec : 0);
      if (seconds + cost > profile.timeBudgetMinutes * 60) continue;
      selected.push({ ...exercise, originalIndex: selected.length }); seconds += cost;
    }
    return selected;
  }
  const goal = profile.goal === 'strength' ? 'Strength' : profile.goal === 'mobility' ? 'Movement' : 'Fitness';
  const home = profile.goal === 'mobility' ? homeWorkoutTemplates[1]! : homeWorkoutTemplates[0]!;
  return [
    { id: 'personalized-gym', name: `Your ${goal.toLowerCase()} plan`, exercises: fit(gym) },
    { id: 'personalized-home', name: `Your home ${goal.toLowerCase()} plan`, exercises: fit(home.exercises.map(dose)) },
    ...workoutTemplates,
    ...homeWorkoutTemplates,
  ].filter((template) => template.exercises.length > 0);
}
