export interface ExerciseDetails {
  primaryMuscles: string[];
  secondaryMuscles: string[];
  cues: string[];
  source: 'wger' | 'curated';
}

const fallbackDetails: [RegExp, ExerciseDetails][] = [
  [/incline.*press/i, { primaryMuscles: ['Upper chest'], secondaryMuscles: ['Triceps', 'Shoulders'], cues: ['Keep wrists stacked over elbows.', 'Press upward smoothly without flaring elbows wide.'], source: 'curated' }],
  [/chest press|bench/i, { primaryMuscles: ['Chest'], secondaryMuscles: ['Triceps', 'Front delts'], cues: ['Set shoulder blades flat against the pad.', 'Lower under control and press smoothly.'], source: 'curated' }],
  [/cable.*fly|chest fly/i, { primaryMuscles: ['Chest'], secondaryMuscles: ['Front delts'], cues: ['Keep a slight fixed bend in elbows.', 'Bring hands together smoothly in front of chest.'], source: 'curated' }],
  [/seated.*row|cable row/i, { primaryMuscles: ['Mid back', 'Lats'], secondaryMuscles: ['Biceps', 'Rear delts'], cues: ['Sit tall with chest lifted.', 'Drive elbows back and squeeze shoulder blades.'], source: 'curated' }],
  [/lat.*pull|pull.*down/i, { primaryMuscles: ['Lats'], secondaryMuscles: ['Biceps', 'Upper back'], cues: ['Depress shoulders before pulling.', 'Pull bar toward upper chest without leaning far back.'], source: 'curated' }],
  [/leg press/i, { primaryMuscles: ['Quads', 'Glutes'], secondaryMuscles: ['Hamstrings'], cues: ['Keep heels planted and knees tracking over toes.', 'Control down to ~90° without lifting hips.'], source: 'curated' }],
  [/squat rack|barbell squat/i, { primaryMuscles: ['Quads', 'Glutes'], secondaryMuscles: ['Core'], cues: ['Brace core before descending.', 'Drive evenly through mid-foot to stand tall.'], source: 'curated' }],
  [/leg extension/i, { primaryMuscles: ['Quads'], secondaryMuscles: [], cues: ['Align knee joint with machine pivot.', 'Extend smoothly and pause briefly at top.'], source: 'curated' }],
  [/leg curl/i, { primaryMuscles: ['Hamstrings'], secondaryMuscles: ['Calves'], cues: ['Keep hips pressed onto pad.', 'Curl smoothly and lower under control.'], source: 'curated' }],
  [/shoulder press|overhead/i, { primaryMuscles: ['Shoulders'], secondaryMuscles: ['Triceps'], cues: ['Keep ribs down and core braced.', 'Press overhead without overarching lower back.'], source: 'curated' }],
  [/dumbbell row/i, { primaryMuscles: ['Lats', 'Mid back'], secondaryMuscles: ['Biceps'], cues: ['Hinge at hips with a flat back.', 'Pull dumbbell toward hip pocket.'], source: 'curated' }],
  [/curl/i, { primaryMuscles: ['Biceps'], secondaryMuscles: ['Forearms'], cues: ['Keep elbows pinned by sides.', 'Curl smoothly without torso swing.'], source: 'curated' }],
  [/pushdown|tricep/i, { primaryMuscles: ['Triceps'], secondaryMuscles: ['Forearms'], cues: ['Keep upper arms tucked to ribs.', 'Extend downward fully and return under control.'], source: 'curated' }],
  [/treadmill/i, { primaryMuscles: ['Cardiovascular', 'Legs'], secondaryMuscles: ['Core'], cues: ['Stand tall with relaxed shoulders.', 'Keep a steady, sustainable pace.'], source: 'curated' }],
  [/bike|cycle/i, { primaryMuscles: ['Cardiovascular', 'Quads'], secondaryMuscles: ['Calves'], cues: ['Adjust seat for a slight knee bend at bottom.', 'Maintain smooth cadence.'], source: 'curated' }],
  [/rowing machine|rower/i, { primaryMuscles: ['Full body', 'Cardiovascular'], secondaryMuscles: ['Back', 'Quads'], cues: ['Drive with legs first, then pull handle to ribs.', 'Reverse smoothly: arms, hinge, knees.'], source: 'curated' }],
  [/bodyweight squat/i, { primaryMuscles: ['Quads', 'Glutes'], secondaryMuscles: ['Core'], cues: ['Sit hips back with chest upright.', 'Keep heels grounded throughout.'], source: 'curated' }],
  [/calf raise/i, { primaryMuscles: ['Calves'], secondaryMuscles: [], cues: ['Rise onto balls of feet with straight knees.', 'Lower heels slowly to full stretch.'], source: 'curated' }],
  [/glute bridge/i, { primaryMuscles: ['Glutes'], secondaryMuscles: ['Hamstrings', 'Core'], cues: ['Drive through heels until hips align with knees.', 'Pause at top without over-arching back.'], source: 'curated' }],
  [/pull-apart|band row/i, { primaryMuscles: ['Rear delts', 'Mid back'], secondaryMuscles: ['Upper back'], cues: ['Keep shoulders relaxed down.', 'Squeeze shoulder blades together smoothly.'], source: 'curated' }],
  [/hip hinge/i, { primaryMuscles: ['Hamstrings', 'Glutes'], secondaryMuscles: ['Lower back'], cues: ['Soften knees and push hips back.', 'Maintain a neutral spine.'], source: 'curated' }],
  [/wall push-up/i, { primaryMuscles: ['Chest', 'Shoulders'], secondaryMuscles: ['Triceps'], cues: ['Hands at chest height, slightly outside shoulders.', 'Lower chest smoothly in a straight line.'], source: 'curated' }],
  [/march|side step|knee raise/i, { primaryMuscles: ['Hip flexors', 'Glutes'], secondaryMuscles: ['Core'], cues: ['Stay tall with steady breathing.', 'Move smoothly within comfortable range.'], source: 'curated' }],
  [/leg raise/i, { primaryMuscles: ['Core', 'Hip flexors'], secondaryMuscles: [], cues: ['Press lower back gently into mat.', 'Lower legs only as far as core stays engaged.'], source: 'curated' }],
  [/shoulder circle/i, { primaryMuscles: ['Shoulders', 'Upper back'], secondaryMuscles: [], cues: ['Keep neck relaxed.', 'Trace smooth circles forward and back.'], source: 'curated' }],
];

let remoteByName = new Map<string, ExerciseDetails>();
let fetchStarted = false;

export function prefetchExerciseLibrary(onLoaded?: () => void) {
  if (fetchStarted || typeof fetch !== 'function') return;
  fetchStarted = true;
  void fetch('/api/exercises')
    .then(async (res) => {
      if (!res.ok) return;
      const body = await res.json() as { exercises?: ({ name: string } & ExerciseDetails)[] };
      if (!Array.isArray(body.exercises)) return;
      const next = new Map<string, ExerciseDetails>();
      for (const item of body.exercises) {
        if (item.name && Array.isArray(item.primaryMuscles)) {
          next.set(item.name.toLowerCase(), {
            primaryMuscles: item.primaryMuscles,
            secondaryMuscles: item.secondaryMuscles ?? [],
            cues: item.cues ?? [],
            source: item.source === 'wger' ? 'wger' : 'curated',
          });
        }
      }
      remoteByName = next;
      onLoaded?.();
    })
    .catch(() => { /* Built-in fallback metadata remains active offline. */ });
}

export function getExerciseDetails(name: string): ExerciseDetails | null {
  const remote = remoteByName.get(name.toLowerCase());
  if (remote) return remote;
  const match = fallbackDetails.find(([pattern]) => pattern.test(name));
  return match ? match[1] : null;
}

export interface ExerciseGuideItem extends ExerciseDetails {
  key: string;
  name: string;
  equipmentLabel?: string;
}

export const fallbackExerciseCatalog: ExerciseGuideItem[] = [
  { key: 'chest-press', name: 'Chest press', primaryMuscles: ['Chest'], secondaryMuscles: ['Triceps', 'Front delts'], equipmentLabel: 'Bench / Chest press', cues: ['Set shoulder blades flat against the pad.', 'Lower under control and press smoothly.'], source: 'curated' },
  { key: 'seated-row', name: 'Seated row', primaryMuscles: ['Mid back', 'Lats'], secondaryMuscles: ['Biceps', 'Rear delts'], equipmentLabel: 'Cable row', cues: ['Sit tall with chest lifted.', 'Drive elbows back and squeeze shoulder blades.'], source: 'curated' },
  { key: 'leg-press', name: 'Leg press', primaryMuscles: ['Quads', 'Glutes'], secondaryMuscles: ['Hamstrings'], equipmentLabel: 'Leg press', cues: ['Keep heels planted and knees tracking over toes.', 'Control down to ~90° without lifting hips.'], source: 'curated' },
  { key: 'shoulder-press', name: 'Dumbbell shoulder press', primaryMuscles: ['Shoulders'], secondaryMuscles: ['Triceps'], equipmentLabel: 'Dumbbells', cues: ['Keep ribs down and core braced.', 'Press overhead without overarching lower back.'], source: 'curated' },
  { key: 'bodyweight-squat', name: 'Bodyweight squats', primaryMuscles: ['Quads', 'Glutes'], secondaryMuscles: ['Core'], equipmentLabel: 'Bodyweight', cues: ['Sit hips back with chest upright.', 'Keep heels grounded throughout.'], source: 'curated' },
  { key: 'glute-bridge', name: 'Glute bridges', primaryMuscles: ['Glutes'], secondaryMuscles: ['Hamstrings', 'Core'], equipmentLabel: 'Mat', cues: ['Drive through heels until hips align with knees.', 'Pause at top without over-arching back.'], source: 'curated' },
];
