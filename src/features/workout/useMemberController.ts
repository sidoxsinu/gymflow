import { useEffect, useRef, useState } from 'react';
import type { Snapshot } from '../../../shared/api.js';
import type { MemberViewProps, ConnectionState } from '../../../shared/views.js';
import type { PlanInput, WorkoutPlan } from '../../../shared/domain.js';
import { workoutTemplates } from './catalog.js';
import { applyReroute, completeExercise, createPlan, recommend, setExerciseLock, startExercise } from './planner.js';
import type { PlanResult, RoutingContext } from './planner.js';
import { browserPlanStorage, readPlan, savePlan } from './storage.js';

export function useMemberController(input: { snapshot: Snapshot | null; connection: ConnectionState }): MemberViewProps {
  const [restored] = useState(() => readPlan(browserPlanStorage(), Date.now()));
  const [plan, setPlan] = useState<WorkoutPlan | null>(restored.plan);
  const [error, setError] = useState<string | null>(restored.error);
  const [nowMs, setNowMs] = useState(Date.now);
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

  function context(): RoutingContext { return { ...inputRef.current, nowMs: Date.now() }; }
  function commit(result: PlanResult) {
    if (!result.ok) { setError(result.error); return; }
    planRef.current = result.plan;
    setPlan(result.plan);
    setNowMs(Date.now());
    setError(savePlan(browserPlanStorage(), result.plan));
  }
  function withPlan(action: (current: WorkoutPlan) => PlanResult) {
    const current = planRef.current;
    if (!current) { setError('Create a workout plan first.'); return; }
    commit(action(current));
  }

  const recommendation = plan ? recommend(plan, { ...input, nowMs }) : null;
  const proposalRef = useRef(recommendation);
  proposalRef.current = recommendation;

  function onCreatePlan(planInput: PlanInput) {
    const current = planRef.current;
    if (current?.exercises.some((exercise) => exercise.state !== 'pending') && current.exercises.some((exercise) => exercise.state !== 'completed')) {
      setError('Finish the current workout before replacing it. Your completed and current exercises have been preserved.'); return;
    }
    // This is a local display identifier, not an authentication token. Works on LAN HTTP Safari.
    const id = `plan-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    commit(createPlan(planInput, id));
  }
  function onApplyReroute(proposalId: string) {
    const proposal = proposalRef.current;
    if (!proposal || proposal.id !== proposalId) { setError('That recommendation changed. Review the current suggestion.'); return; }
    withPlan((current) => applyReroute(current, proposal, context()));
  }
  return {
    gymName: 'GymFlow', connection: input.connection, mode: input.snapshot?.mode ?? 'live',
    machines: input.snapshot?.machines ?? [], plan, templates: workoutTemplates,
    recommendation, error, nowMs, onCreatePlan, onApplyReroute,
    onStart: (exerciseId) => withPlan((current) => startExercise(current, exerciseId, context())),
    onComplete: (exerciseId) => withPlan((current) => completeExercise(current, exerciseId, Date.now())),
    onLock: (exerciseId, locked) => withPlan((current) => setExerciseLock(current, exerciseId, locked)),
  };
}
