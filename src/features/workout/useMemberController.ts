import { useCallback, useEffect, useRef, useState } from 'react';
import type { Snapshot } from '../../../shared/api.js';
import type { MemberViewProps, ConnectionState } from '../../../shared/views.js';
import type { PlanInput, WorkoutPlan } from '../../../shared/domain.js';
import type { FitnessProfile } from '../../../shared/gym.js';
import { applyAiSelection } from './aiSelection.js';
import { defaultFitnessProfile, personalizedTemplates } from './personalize.js';
import { addCompletedHistory, readHistory, saveHistory } from './history.js';
import { homeAlternatives, substituteHomeExercise } from '../home/substitutions.js';
import { gymAlternatives, substituteGymExercise } from './substitutions.js';
import { applyReroute, completeExercise, createPlan, recommend, setExerciseLock, startExercise, updateHomePlan, logExerciseSet, logExerciseInterval } from './planner.js';
import type { PlanResult, RoutingContext } from './planner.js';
import { browserPlanStorage, readPlan, savePlan } from './storage.js';
import { homeSetupSchema } from '../home/home.js';
import type { HomeSetup } from '../home/home.js';
import { readHomeSetup, saveHomeSetup } from '../home/storage.js';

export function useMemberController(input: { snapshot: Snapshot | null; connection: ConnectionState }, profile: FitnessProfile = defaultFitnessProfile, memberToken?: string): MemberViewProps {
  const [restored] = useState(() => readPlan(browserPlanStorage(), Date.now()));
  const [plan, setPlan] = useState<WorkoutPlan | null>(restored.plan);
  const [error, setError] = useState<string | null>(restored.error);
  const [alternativeAdvice, setAlternativeAdvice] = useState({ busy: false, message: null as string | null, ids: [] as string[] });
  const [history, setHistory] = useState(() => readHistory(browserPlanStorage()));
  const historyRef = useRef(history); historyRef.current = history;
  const profileKey = JSON.stringify(profile);
  const profileKeyRef = useRef(profileKey); profileKeyRef.current = profileKey;
  const tokenRef = useRef(memberToken); tokenRef.current = memberToken;
  const [aiGeneration, setAiGeneration] = useState({ enabled: false, busy: false, message: null as string | null });
  const aiRequest = useRef<AbortController | null>(null);
  useEffect(() => {
    const statusRequest = new AbortController();
    void fetch('/api/workout-ai', { cache: 'no-store', signal: statusRequest.signal }).then(async (response) => {
      const value: unknown = response.ok ? await response.json() : null;
      if (!statusRequest.signal.aborted) setAiGeneration((previous) => ({ ...previous, enabled: Boolean(value && typeof value === 'object' && 'enabled' in value && value.enabled === true) }));
    }).catch(() => { /* Local generation always remains available. */ });
    return () => { statusRequest.abort(); aiRequest.current?.abort(); aiRequest.current = null; };
  }, []);
  const [previewBudget, setPreviewBudget] = useState<{ profileKey: string; seconds: number } | null>(null);
  const onPreviewBudgetChange = useCallback((seconds: number) => {
    if (Number.isInteger(seconds) && seconds >= 300 && seconds <= 14_400) setPreviewBudget((previous) => previous?.profileKey === profileKey && previous.seconds === seconds ? previous : { profileKey, seconds });
  }, [profileKey]);
  const templates = personalizedTemplates({ ...profile, timeBudgetMinutes: previewBudget?.profileKey === profileKey ? previewBudget.seconds / 60 : profile.timeBudgetMinutes }, input.snapshot?.machines ?? []);
  const [nowMs, setNowMs] = useState(Date.now);
  const [homeSetup, setHomeSetup] = useState(() => readHomeSetup(browserPlanStorage()));
  const homeSetupRef = useRef(homeSetup);
  homeSetupRef.current = homeSetup;
  const planRef = useRef(plan);
  planRef.current = plan;
  const inputRef = useRef(input);
  inputRef.current = input;

  useEffect(() => {
    // Timestamps, not tick counts, drive rest and elapsed time, including background resume.
    const timer = window.setInterval(() => setNowMs(Date.now()), 500);
    const resume = () => setNowMs(Date.now());
    document.addEventListener('visibilitychange', resume);
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', resume); };
  }, []);

  function context(): RoutingContext { return { ...inputRef.current, nowMs: Date.now(), homeSetup: homeSetupRef.current }; }
  function commit(result: PlanResult, setup?: HomeSetup) {
    if (!result.ok) { setError(result.error); return; }
    let setupError: string | null = null;
    if (setup) {
      homeSetupRef.current = setup;
      setHomeSetup(setup);
      setupError = saveHomeSetup(browserPlanStorage(), setup);
    }
    planRef.current = result.plan;
    setPlan(result.plan);
    setNowMs(Date.now());
    const completedHistory = addCompletedHistory(historyRef.current, result.plan);
    let historyError: string | null = null;
    if (completedHistory !== historyRef.current) {
      historyRef.current = completedHistory; setHistory(completedHistory);
      historyError = saveHistory(browserPlanStorage(), completedHistory);
    }
    setError(savePlan(browserPlanStorage(), result.plan) ?? setupError ?? historyError);
  }
  function withPlan(action: (current: WorkoutPlan) => PlanResult) {
    const current = planRef.current;
    if (!current) { setError('Create a workout plan first.'); return; }
    commit(action(current));
  }

  const recommendation = plan ? recommend(plan, { ...input, nowMs, homeSetup }) : null;
  const alternatives = plan?.mode === 'home' ? homeAlternatives(plan, homeSetup) : gymAlternatives(plan, input.snapshot);
  async function onRankAlternatives() {
    if (!alternatives.length || alternativeAdvice.busy) return;
    const baseline = planRef.current;
    setAlternativeAdvice({ busy: true, message: 'Comparing suitable alternatives…', ids: [] });
    try {
      const response = await fetch('/api/advice', { method: 'POST', signal: AbortSignal.timeout(18000),
        headers: { 'Content-Type': 'application/json', 'X-GymFlow-Local': '1', ...(memberToken ? { Authorization: `Bearer ${memberToken}` } : {}) },
        body: JSON.stringify({ kind: 'substitution', context: `${profile.goal}; ${profile.level}. Choose from the currently eligible replacements.`,
          choices: alternatives.slice(0, 20).map((item) => ({ id: `${item.exerciseId}:${item.alternativeId}`, title: item.name, evidence: item.reason })) }) });
      if (!response.ok) throw new Error('Unavailable');
      const result = await response.json() as { ids?: unknown };
      if (!Array.isArray(result.ids) || !result.ids.every((id) => typeof id === 'string' && alternatives.some((item) => `${item.exerciseId}:${item.alternativeId}` === id))) throw new Error('Invalid');
      if (planRef.current !== baseline) { setAlternativeAdvice({ busy: false, message: 'Your plan changed. Review the latest alternatives.', ids: [] }); return; }
      setAlternativeAdvice({ busy: false, message: 'AI prioritized these approved options. Review and accept a replacement below.', ids: result.ids as string[] });
    } catch { setAlternativeAdvice({ busy: false, message: 'AI is unavailable. The eligible local alternatives below still work.', ids: [] }); }
  }
  const proposalRef = useRef(recommendation);
  proposalRef.current = recommendation;

  function onCreatePlan(planInput: PlanInput) {
    aiRequest.current?.abort(); aiRequest.current = null;
    setAiGeneration((previous) => ({ ...previous, busy: false, message: null }));
    const current = planRef.current;
    const setup = planInput.mode === 'home' ? homeSetupSchema.safeParse({ inventory: planInput.homeInventory, space: planInput.homeSpace }) : null;
    if (setup && !setup.success) { setError('Choose valid home inventory and space.'); return; }
    if (current?.mode === 'home' && planInput.mode === 'home' && current.exercises.some((exercise) => exercise.state !== 'completed')) {
      commit(updateHomePlan(current, planInput), setup?.success ? setup.data : undefined);
      return;
    }
    if (current?.exercises.some((exercise) => exercise.state !== 'pending') && current.exercises.some((exercise) => exercise.state !== 'completed')) {
      setError('Finish the current workout before replacing it. Your completed and current exercises have been preserved.'); return;
    }
    // This is a local display identifier, not an authentication token. Works on LAN HTTP Safari.
    const id = `plan-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    commit(createPlan(planInput, id, personalizedTemplates({ ...profile, timeBudgetMinutes: planInput.durationBudgetSec / 60 }, inputRef.current.snapshot?.machines ?? [])), setup?.success ? setup.data : undefined);
  }
  async function onGenerateAiPlan(planInput: PlanInput) {
    if (!aiGeneration.enabled || aiRequest.current) return;
    const baseline = planRef.current;
    const unfinished = baseline?.exercises.some((exercise) => exercise.state !== 'completed');
    if (planInput.lockedExerciseIds.length || (unfinished && baseline?.exercises.some((exercise) => exercise.state !== 'pending' || exercise.locked))
      || (unfinished && baseline?.mode === 'home' && planInput.mode === 'home')) {
      setError('AI selection only creates a new unlocked workout. Keep or finish your current protected plan.'); return;
    }
    const setup = planInput.mode === 'home' ? homeSetupSchema.safeParse({ inventory: planInput.homeInventory, space: planInput.homeSpace }) : null;
    if (setup && !setup.success) { setError('Choose valid home equipment and space first.'); return; }
    const id = `plan-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    const candidate = createPlan(planInput, id, personalizedTemplates({ ...profile, timeBudgetMinutes: planInput.durationBudgetSec / 60 }, inputRef.current.snapshot?.machines ?? []));
    if (!candidate.ok) { setError(candidate.error); return; }
    if (candidate.plan.exercises.length > 20) {
      commit(candidate, setup?.success ? setup.data : undefined);
      setAiGeneration((previous) => ({ ...previous, message: 'This routine exceeds the AI selection limit. Created the local rule-based plan instead.' })); return;
    }
    const request = new AbortController(); aiRequest.current = request;
    const timeout = setTimeout(() => request.abort(), 18_000);
    setAiGeneration((previous) => ({ ...previous, busy: true, message: 'Selecting from your approved exercise preview…' }));
    const stillCurrent = () => aiRequest.current === request && planRef.current === baseline && profileKeyRef.current === profileKey && tokenRef.current === memberToken;
    const registryStillMatches = (next: WorkoutPlan) => planInput.mode === 'home' || next.exercises.every((exercise) => exercise.eligibleEquipmentIds.every((equipmentId) => inputRef.current.snapshot?.machines.some((machine) => machine.id === equipmentId)));
    try {
      const response = await fetch('/api/workout-ai', { method: 'POST', signal: request.signal,
        headers: { 'Content-Type': 'application/json', 'X-GymFlow-Local': '1', ...(memberToken ? { Authorization: `Bearer ${memberToken}` } : {}) },
        body: JSON.stringify({ goal: profile.goal, level: profile.level, timeBudgetMinutes: planInput.durationBudgetSec / 60,
          candidates: candidate.plan.exercises.map(({ id: exerciseId, name, durationSec, sets, reps, restSec }) => ({ id: exerciseId, name, durationSec, sets, reps, restSec })) }),
      });
      if (!response.ok) throw new Error('AI unavailable');
      const selected = applyAiSelection(candidate.plan, await response.json());
      if (!selected.ok) throw new Error('Invalid selection');
      if (!stillCurrent()) return;
      if (!registryStillMatches(selected.plan)) {
        setError('Gym equipment changed while generating. Review the refreshed preview and create a new plan.'); return;
      }
      commit(selected, setup?.success ? setup.data : undefined);
      setAiGeneration((previous) => ({ ...previous, message: 'AI selected approved exercises. Exercise doses and constraints remain curated; review the plan before starting.' }));
    } catch {
      if (stillCurrent()) {
        if (!registryStillMatches(candidate.plan)) { setError('Gym equipment changed while generating. Review the refreshed preview.'); return; }
        commit(candidate, setup?.success ? setup.data : undefined);
        setAiGeneration((previous) => ({ ...previous, message: 'AI was unavailable or returned an invalid selection. Created the local rule-based plan; no automatic retry was made.' }));
      }
    } finally {
      clearTimeout(timeout);
      if (aiRequest.current === request) { aiRequest.current = null; setAiGeneration((previous) => ({ ...previous, busy: false, message: previous.message === 'Selecting from your approved exercise preview…' ? 'Selection stopped because the plan or profile changed. Review your current plan.' : previous.message })); }
    }
  }
  function onApplyReroute(proposalId: string) {
    const proposal = proposalRef.current;
    if (!proposal || proposal.id !== proposalId) { setError('That recommendation changed. Review the current suggestion.'); return; }
    withPlan((current) => applyReroute(current, proposal, context()));
  }
  return {
    gymName: 'GymFlow', connection: input.connection, mode: input.snapshot?.mode ?? 'live',
    machines: input.snapshot?.machines ?? [], plan, templates, homeSetup, profile, history,
    homeAlternatives: alternatives, alternativeAdvice, onRankAlternatives: aiGeneration.enabled ? onRankAlternatives : undefined,
    onSubstitute: (exerciseId, alternativeId, revision) => withPlan((current) => current.mode === 'home'
      ? substituteHomeExercise(current, exerciseId, alternativeId, revision, homeSetupRef.current)
      : substituteGymExercise(current, exerciseId, alternativeId, revision, inputRef.current.snapshot)),
    onPreviewBudgetChange,
    onLogInterval: (exerciseId) => withPlan((current) => logExerciseInterval(current, exerciseId, Date.now())),
    onLogSet: (exerciseId, reps) => withPlan((current) => logExerciseSet(current, exerciseId, reps, Date.now())),
    aiGeneration, onGenerateAiPlan,
    recommendation, error, nowMs, onCreatePlan, onApplyReroute,
    onStart: (exerciseId) => withPlan((current) => startExercise(current, exerciseId, context())),
    onComplete: (exerciseId) => withPlan((current) => completeExercise(current, exerciseId, Date.now())),
    onLock: (exerciseId, locked) => withPlan((current) => setExerciseLock(current, exerciseId, locked)),
  };
}
