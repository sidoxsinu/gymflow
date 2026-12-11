import { Router } from 'express';

export interface ExerciseLibraryEntry {
  key: string;
  name: string;
  primaryMuscles: string[];
  secondaryMuscles: string[];
  equipmentLabel: string;
  cues: string[];
  source: 'wger' | 'curated';
}

const builtinCatalog: ExerciseLibraryEntry[] = [
  { key: 'chest-press', name: 'Chest press', primaryMuscles: ['Chest'], secondaryMuscles: ['Triceps', 'Front delts'],
    equipmentLabel: 'Bench / Chest press', cues: ['Set shoulder blades flat against the pad.', 'Lower under control and press smoothly without locking elbows.'], source: 'curated' },
  { key: 'incline-press', name: 'Incline chest press', primaryMuscles: ['Upper chest'], secondaryMuscles: ['Triceps', 'Shoulders'],
    equipmentLabel: 'Incline bench', cues: ['Keep wrists stacked over elbows.', 'Press upward in a steady arc and control the descent.'], source: 'curated' },
  { key: 'seated-row', name: 'Seated row', primaryMuscles: ['Mid back', 'Lats'], secondaryMuscles: ['Biceps', 'Rear delts'],
    equipmentLabel: 'Cable row', cues: ['Keep torso tall with chest lifted.', 'Drive elbows back and squeeze shoulder blades together.'], source: 'curated' },
  { key: 'lat-pulldown', name: 'Lat pulldown', primaryMuscles: ['Lats'], secondaryMuscles: ['Biceps', 'Upper back'],
    equipmentLabel: 'Lat pulldown', cues: ['Pull shoulders down away from ears first.', 'Bring bar toward upper chest without swinging back.'], source: 'curated' },
  { key: 'leg-press', name: 'Leg press', primaryMuscles: ['Quads', 'Glutes'], secondaryMuscles: ['Hamstrings'],
    equipmentLabel: 'Leg press', cues: ['Place feet shoulder-width apart and keep knees tracking over toes.', 'Lower until knees reach ~90° while keeping hips planted.'], source: 'curated' },
  { key: 'barbell-squat', name: 'Squat rack squat', primaryMuscles: ['Quads', 'Glutes'], secondaryMuscles: ['Core', 'Lower back'],
    equipmentLabel: 'Squat rack', cues: ['Brace core before descending.', 'Drive evenly through mid-foot to stand tall.'], source: 'curated' },
  { key: 'shoulder-press', name: 'Shoulder press', primaryMuscles: ['Shoulders'], secondaryMuscles: ['Triceps', 'Upper chest'],
    equipmentLabel: 'Shoulder press / Dumbbells', cues: ['Keep ribs down and core braced.', 'Press overhead cleanly without arching lower back.'], source: 'curated' },
  { key: 'dumbbell-row', name: 'Dumbbell row', primaryMuscles: ['Lats', 'Mid back'], secondaryMuscles: ['Biceps', 'Core'],
    equipmentLabel: 'Dumbbells', cues: ['Hinge at hips with a flat back.', 'Pull dumbbell toward hip pocket and pause briefly.'], source: 'curated' },
  { key: 'dumbbell-curl', name: 'Dumbbell bicep curl', primaryMuscles: ['Biceps'], secondaryMuscles: ['Forearms'],
    equipmentLabel: 'Dumbbells', cues: ['Keep elbows pinned close to sides.', 'Curl smoothly without using torso momentum.'], source: 'curated' },
  { key: 'cable-fly', name: 'Cable chest fly', primaryMuscles: ['Chest'], secondaryMuscles: ['Front delts'],
    equipmentLabel: 'Cable machine', cues: ['Maintain a slight, fixed bend in elbows.', 'Bring hands together smoothly in front of chest.'], source: 'curated' },
  { key: 'triceps-pushdown', name: 'Cable triceps pushdown', primaryMuscles: ['Triceps'], secondaryMuscles: ['Forearms'],
    equipmentLabel: 'Cable machine', cues: ['Lock upper arms beside ribs.', 'Extend fully downward and return slowly to 90°.'], source: 'curated' },
  { key: 'leg-extension', name: 'Leg extension', primaryMuscles: ['Quads'], secondaryMuscles: [],
    equipmentLabel: 'Leg extension', cues: ['Align knee joint with machine pivot.', 'Extend legs smoothly and pause briefly at the top.'], source: 'curated' },
  { key: 'leg-curl', name: 'Leg curl', primaryMuscles: ['Hamstrings'], secondaryMuscles: ['Calves'],
    equipmentLabel: 'Leg curl', cues: ['Keep hips pressed against the bench.', 'Curl smoothly and control the return.'], source: 'curated' },
  { key: 'treadmill-walk', name: 'Treadmill walk', primaryMuscles: ['Cardiovascular', 'Legs'], secondaryMuscles: ['Core'],
    equipmentLabel: 'Treadmill', cues: ['Stand tall with relaxed shoulders and natural arm swing.', 'Use a steady, sustainable brisk pace.'], source: 'curated' },
  { key: 'stationary-bike', name: 'Stationary bike', primaryMuscles: ['Cardiovascular', 'Quads'], secondaryMuscles: ['Calves'],
    equipmentLabel: 'Stationary bike', cues: ['Adjust seat so knee has a slight bend at bottom stroke.', 'Maintain smooth cadence and steady breathing.'], source: 'curated' },
  { key: 'rowing-machine', name: 'Rowing machine', primaryMuscles: ['Full body', 'Cardiovascular'], secondaryMuscles: ['Back', 'Quads'],
    equipmentLabel: 'Rowing machine', cues: ['Drive with legs first, then pull handle toward lower ribs.', 'Return arms, hinge forward, then bend knees.'], source: 'curated' },
  { key: 'bodyweight-squats', name: 'Bodyweight squats', primaryMuscles: ['Quads', 'Glutes'], secondaryMuscles: ['Core'],
    equipmentLabel: 'Bodyweight', cues: ['Sit hips back and down with chest upright.', 'Keep heels flat and knees aligned with toes.'], source: 'curated' },
  { key: 'standing-calf-raises', name: 'Standing calf raises', primaryMuscles: ['Calves'], secondaryMuscles: [],
    equipmentLabel: 'Bodyweight', cues: ['Rise onto balls of feet with straight knees.', 'Pause at peak and lower heels slowly.'], source: 'curated' },
  { key: 'glute-bridge', name: 'Glute bridge', primaryMuscles: ['Glutes'], secondaryMuscles: ['Hamstrings', 'Core'],
    equipmentLabel: 'Mat', cues: ['Drive through heels to lift hips until torso aligns with thighs.', 'Avoid over-arching lower back at the top.'], source: 'curated' },
  { key: 'band-pull-apart', name: 'Resistance band pull-apart', primaryMuscles: ['Rear delts', 'Upper back'], secondaryMuscles: ['Mid back'],
    equipmentLabel: 'Resistance band', cues: ['Hold band at shoulder height with straight arms.', 'Pull hands apart until band touches upper chest.'], source: 'curated' },
  { key: 'seated-band-row', name: 'Seated resistance band row', primaryMuscles: ['Mid back', 'Lats'], secondaryMuscles: ['Biceps'],
    equipmentLabel: 'Resistance band', cues: ['Loop band securely around feet with tall posture.', 'Pull handles back beside ribs and squeeze.'], source: 'curated' },
  { key: 'hip-hinge', name: 'Standing bodyweight hip hinge', primaryMuscles: ['Hamstrings', 'Glutes'], secondaryMuscles: ['Lower back'],
    equipmentLabel: 'Bodyweight', cues: ['Soften knees and push hips straight back.', 'Keep spine neutral until feeling a hamstring stretch.'], source: 'curated' },
  { key: 'wall-pushup', name: 'Wall push-up', primaryMuscles: ['Chest', 'Shoulders'], secondaryMuscles: ['Triceps'],
    equipmentLabel: 'Bodyweight', cues: ['Place palms slightly wider than shoulders at chest height.', 'Lower chest toward wall in one straight line.'], source: 'curated' },
  { key: 'standing-march', name: 'Standing march', primaryMuscles: ['Hip flexors', 'Core'], secondaryMuscles: ['Cardiovascular'],
    equipmentLabel: 'Bodyweight', cues: ['Stand tall and lift knees smoothly to comfortable height.', 'Keep breathing steady and controlled.'], source: 'curated' },
  { key: 'side-steps', name: 'Side steps', primaryMuscles: ['Glutes', 'Hips'], secondaryMuscles: ['Cardiovascular'],
    equipmentLabel: 'Bodyweight', cues: ['Stay light on feet with soft knees.', 'Step smoothly side to side in a clear floor area.'], source: 'curated' },
  { key: 'mat-leg-raises', name: 'Mat leg raises', primaryMuscles: ['Lower abs', 'Hip flexors'], secondaryMuscles: ['Core'],
    equipmentLabel: 'Mat', cues: ['Press lower back gently into the mat.', 'Lower legs only as far as core stays engaged.'], source: 'curated' },
  { key: 'knee-raises', name: 'Standing knee raises', primaryMuscles: ['Core', 'Hip flexors'], secondaryMuscles: ['Balance'],
    equipmentLabel: 'Bodyweight', cues: ['Brace core and lift one knee smoothly at a time.', 'Control the lowering foot back to floor.'], source: 'curated' },
  { key: 'shoulder-circles', name: 'Standing shoulder circles', primaryMuscles: ['Shoulders', 'Upper back'], secondaryMuscles: [],
    equipmentLabel: 'Bodyweight', cues: ['Keep neck relaxed and ribs stacked over hips.', 'Trace smooth, pain-free circles forward and back.'], source: 'curated' },
];

function truncateCleanly(text: string, maxLen: number): string {
  const clean = text.trim();
  if (clean.length <= maxLen) return clean;
  const slice = clean.slice(0, maxLen);
  const sentenceEnd = Math.max(slice.lastIndexOf('. '), slice.lastIndexOf('! '), slice.lastIndexOf('? '));
  if (sentenceEnd >= Math.floor(maxLen * 0.5)) return slice.slice(0, sentenceEnd + 1);
  const wordEnd = slice.lastIndexOf(' ');
  return `${(wordEnd > 20 ? slice.slice(0, wordEnd) : slice).replace(/[.,;:]+$/, '')}…`;
}

function stripHtml(text: string): string {
  return text.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

export function createExerciseRouter(options: { fetcher?: typeof fetch } = {}) {
  const router = Router();
  const fetcher = options.fetcher ?? fetch;
  let cached: { fetchedAt: number; entries: ExerciseLibraryEntry[]; remoteLoaded: boolean } = {
    fetchedAt: 0,
    entries: builtinCatalog,
    remoteLoaded: false,
  };

  async function enrichFromWger() {
    if (Date.now() - cached.fetchedAt < 3_600_000 && cached.remoteLoaded) return;
    try {
      const response = await fetcher('https://wger.de/api/v2/exerciseinfo/?language=2&limit=50', {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(4_000),
      });
      if (!response.ok) return;
      const body = await response.json() as {
        results?: {
          translations?: { language?: number; name?: string; description?: string }[];
          muscles?: { name_en?: string; name?: string }[];
          muscles_secondary?: { name_en?: string; name?: string }[];
        }[];
      };
      const wgerByName = new Map<string, { primary: string[]; secondary: string[]; description: string }>();
      for (const item of body.results ?? []) {
        const english = item.translations?.find((t) => t.language === 2 && t.name);
        if (!english?.name) continue;
        const primary = (item.muscles ?? []).map((m) => m.name_en || m.name || '').filter(Boolean);
        const secondary = (item.muscles_secondary ?? []).map((m) => m.name_en || m.name || '').filter(Boolean);
        wgerByName.set(english.name.toLowerCase(), {
          primary,
          secondary,
          description: english.description ? stripHtml(english.description) : '',
        });
      }
      const merged = builtinCatalog.map((entry) => {
        const match = wgerByName.get(entry.name.toLowerCase());
        if (!match) return entry;
        return {
          ...entry,
          primaryMuscles: match.primary.length ? match.primary : entry.primaryMuscles,
          secondaryMuscles: match.secondary.length ? match.secondary : entry.secondaryMuscles,
          cues: match.description ? [truncateCleanly(match.description, 220), ...entry.cues.slice(0, 1)] : entry.cues,
          source: 'wger' as const,
        };
      });
      cached = { fetchedAt: Date.now(), entries: merged, remoteLoaded: true };
    } catch {
      cached = { ...cached, fetchedAt: Date.now() };
    }
  }

  router.get('/', async (_req, res) => {
    await enrichFromWger();
    res.set('Cache-Control', 'public, max-age=300').json({
      source: cached.remoteLoaded ? 'wger+curated' : 'curated',
      exercises: cached.entries,
    });
  });

  return router;
}
