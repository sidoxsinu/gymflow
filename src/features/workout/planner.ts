import { OBSERVATION_TTL_MS, PRODUCER_TTL_MS } from '../../../shared/api.js';
import type { PublicMachine, Snapshot } from '../../../shared/api.js';
import { workoutPlanSchema } from '../../../shared/domain.js';
import type { Exercise, PlanInput, RerouteProposal, WorkoutPlan, WorkoutTemplate } from '../../../shared/domain.js';
import type { ConnectionState } from '../../../shared/views.js';
import { workoutTemplates } from './catalog.js';
import { homeExerciseBlock, homeSetupSchema, homeWorkoutTemplates } from '../home/home.js';
import type { HomeSetup } from '../home/home.js';

export interface RoutingContext { snapshot: Snapshot | null; connection: ConnectionState; nowMs: number; homeSetup?: HomeSetup }
export type PlanResult = { ok: true; plan: WorkoutPlan } | { ok: false; error: string };

function fail(error: string): PlanResult { return { ok: false, error }; }
function validTime(time: number): boolean { return Number.isSafeInteger(time) && time >= 0; }

export function createPlan(input: PlanInput, id: string, templates: WorkoutTemplate[] = input.mode === 'home' ? homeWorkoutTemplates : workoutTemplates): PlanResult {
  const template = templates.find((item) => item.id === input.templateId);
  if (!template) return fail('Choose a supported workout template.');
  if (!Array.isArray(input.lockedExerciseIds) || input.lockedExerciseIds.some((exerciseId) => !template.exercises.some((item) => item.id === exerciseId))) {
    return fail('A selected lock refers to an exercise outside this workout.');
  }
  const setup = input.mode === 'home' ? homeSetupSchema.safeParse({ inventory: input.homeInventory, space: input.homeSpace }) : null;
  if (setup && !setup.success) return fail('Choose valid home inventory and space before creating a plan.');
  const exercises = setup?.success ? template.exercises.filter((exercise) => homeExerciseBlock(exercise, setup.data) === null) : template.exercises;
  if (!exercises.length) return fail('No exercises in this routine match your declared inventory and space. Choose another routine or update your setup.');
  const included = new Set(exercises.map((exercise) => exercise.id));
  if (exercises.some((exercise) => exercise.prerequisites.some((prerequisite) => !included.has(prerequisite)))) {
    return fail('This home setup excludes a required prerequisite. Choose another routine or update your setup.');
  }
  const parsed = workoutPlanSchema.safeParse({ version: 1, id, name: template.name, mode: input.mode, revision: 0,
    durationBudgetSec: input.durationBudgetSec, generation: 'curated-rules',
    exercises: exercises.map((exercise) => ({ ...structuredClone(exercise),
      locked: exercise.locked || input.lockedExerciseIds.includes(exercise.id) })),
  });
  return parsed.success ? { ok: true, plan: parsed.data } : fail('Invalid workout or time budget. Use a positive number of seconds, up to 24 hours.');
}

export function hasFreshSnapshot(context: RoutingContext): boolean {
  const snapshot = context.snapshot;
  return context.connection === 'live' && snapshot !== null && snapshot.analyzerOnline
    && snapshot.producerAgeMs !== null && snapshot.producerAgeMs >= 0 && snapshot.producerAgeMs < PRODUCER_TTL_MS;
}

function confirmedAvailable(machine: PublicMachine): boolean {
  return machine.status === 'available' && !machine.conflict && machine.source !== 'none'
    && machine.lastObservedAgeMs !== null && machine.lastObservedAgeMs >= 0 && machine.lastObservedAgeMs < OBSERVATION_TTL_MS;
}

export function readyEquipment(exercise: Exercise, context: RoutingContext): string | null {
  if (!hasFreshSnapshot(context)) return null;
  return exercise.eligibleEquipmentIds.filter((id) => context.snapshot?.machines.some((machine) => machine.id === id && confirmedAvailable(machine)))
    .sort((a, b) => a.localeCompare(b))[0] ?? null;
}

function equipmentReady(exercise: Exercise, context: RoutingContext, mode: WorkoutPlan['mode']): boolean {
  if (mode === 'home') return homeExerciseBlock(exercise, context.homeSetup) === null;
  // A planned bodyweight exercise is resource-free, but stale live recommendations still pause.
  return hasFreshSnapshot(context) && (exercise.eligibleEquipmentIds.length === 0 || readyEquipment(exercise, context) !== null);
}

export function restUntilMs(plan: WorkoutPlan): number {
  return plan.exercises.reduce((latest, exercise) => exercise.state === 'completed' && exercise.completedAtMs !== undefined
    ? Math.max(latest, exercise.completedAtMs + exercise.restSec * 1000) : latest, 0);
}

function prerequisitesComplete(exercise: Exercise, plan: WorkoutPlan): boolean {
  return exercise.prerequisites.every((id) => plan.exercises.some((candidate) => candidate.id === id && candidate.state === 'completed'));
}

/** Locked and non-pending entries are fixed barriers; no pending item can cross one. */
function proposedExercises(plan: WorkoutPlan, context: RoutingContext): Exercise[] {
  const result: Exercise[] = [];
  const scheduled = new Set<string>();
  let segment: Exercise[] = [];
  function flush() {
    const remaining = [...segment];
    while (remaining.length) {
      const eligible = remaining.filter((exercise) => exercise.prerequisites.every((id) => scheduled.has(id)));
      if (!eligible.length) {
        // Invalid relative constraints should stay visibly blocked, never be bypassed.
        result.push(...remaining);
        for (const exercise of remaining) scheduled.add(exercise.id);
        break;
      }
      eligible.sort((a, b) => Number(equipmentReady(b, context, plan.mode) && (b.earliestStartMs ?? 0) <= context.nowMs)
        - Number(equipmentReady(a, context, plan.mode) && (a.earliestStartMs ?? 0) <= context.nowMs)
        || a.originalIndex - b.originalIndex || a.id.localeCompare(b.id));
      const next = eligible[0]!;
      result.push(next); scheduled.add(next.id);
      remaining.splice(remaining.findIndex((exercise) => exercise.id === next.id), 1);
    }
    segment = [];
  }
  for (const exercise of plan.exercises) {
    if (exercise.locked || exercise.state !== 'pending') {
      flush(); result.push(exercise); scheduled.add(exercise.id);
    } else segment.push(exercise);
  }
  flush();
  return result;
}

export function timeBudgetWarning(plan: WorkoutPlan, nowMs: number): string | null {
  const remaining = plan.exercises.filter((exercise) => exercise.state !== 'completed');
  if (!remaining.length) return null;
  const workSeconds = remaining.reduce((sum, exercise) => sum + (exercise.state === 'in-progress' && exercise.startedAtMs !== undefined
    ? Math.max(0, exercise.durationSec - Math.max(0, nowMs - exercise.startedAtMs) / 1000) : exercise.durationSec), 0);
  const futureRestSeconds = remaining.slice(0, -1).reduce((sum, exercise) => sum + exercise.restSec, 0);
  const currentRestSeconds = Math.max(0, restUntilMs(plan) - nowMs) / 1000;
  const elapsedSeconds = plan.startedAtMs === undefined ? 0 : Math.max(0, nowMs - plan.startedAtMs) / 1000;
  const budgetLeft = Math.max(0, plan.durationBudgetSec - elapsedSeconds);
  return workSeconds + futureRestSeconds + currentRestSeconds > budgetLeft
    ? 'The remaining exercises and prescribed rest exceed your time budget. No sets or rest have been removed.' : null;
}

export function recommend(plan: WorkoutPlan, context: RoutingContext): RerouteProposal | null {
  if (!validTime(context.nowMs)) return null;
  const pending = plan.exercises.filter((exercise) => exercise.state === 'pending');
  if (!pending.length && !plan.exercises.some((exercise) => exercise.state === 'in-progress')) return null;
  const oldRemainingOrder = pending.map((exercise) => exercise.id);
  const proposed = plan.mode === 'home' || hasFreshSnapshot(context) ? proposedExercises(plan, context) : plan.exercises;
  const newRemainingOrder = proposed.filter((exercise) => exercise.state === 'pending').map((exercise) => exercise.id);
  const current = plan.exercises.find((exercise) => exercise.state === 'in-progress');
  const candidate = proposed.find((exercise) => exercise.state === 'pending');
  let reason: string;
  let blocked = true;
  let nextExerciseId: string | null = null;
  let equipmentId: string | null = null;
  if (current) reason = `Finish ${current.name}; your current exercise stays in place.${oldRemainingOrder.some((id, index) => id !== newRemainingOrder[index]) ? ' A new pending order is available; Apply Change to confirm it without interrupting this exercise.' : ''}`;
  else if (plan.mode === 'gym' && !hasFreshSnapshot(context)) reason = 'Live equipment information is stale or offline. Recommendations are paused; you can still complete an exercise already started.';
  else if (!candidate) reason = 'No pending exercise remains.';
  else if (restUntilMs(plan) > context.nowMs) reason = `Rest for ${Math.ceil((restUntilMs(plan) - context.nowMs) / 1000)} more seconds before the next exercise.`;
  else if ((candidate.earliestStartMs ?? 0) > context.nowMs) reason = `${candidate.name} is not eligible to start yet. Preserve the planned start constraint.`;
  else if (!prerequisitesComplete(candidate, plan)) reason = `${candidate.name} requires its prerequisite exercises to be completed first.`;
  else if (!equipmentReady(candidate, context, plan.mode)) {
    reason = plan.mode === 'home' ? `${candidate.name}: ${homeExerciseBlock(candidate, context.homeSetup)} No exercise has been removed or silently substituted. Update Home Setup or choose an eligible pending order.`
      : candidate.locked ? `${candidate.name} is locked in this position and has no confirmed available equipment. Wait or verify the station; no order change was made.`
      : 'No confirmed available eligible exercise. Wait for fresh availability or verify the equipment; no availability estimate is invented.';
  } else {
    blocked = false; nextExerciseId = candidate.id; equipmentId = plan.mode === 'home' ? null : readyEquipment(candidate, context);
    const first = pending[0];
    reason = plan.mode === 'home' ? (first?.id !== candidate.id
      ? `${first?.name ?? 'The earlier exercise'} does not fit the current home setup. Do ${candidate.name} next; Apply Change to confirm. No exercises or sets are removed.`
      : `${candidate.name} fits your declared home inventory and space. No camera information is used.`)
      : first?.id !== candidate.id
      ? `${first?.name ?? 'The earlier exercise'} is not the best confirmed-ready choice. Do ${candidate.name} next and return later. Apply Change to confirm the pending order.`
      : `${candidate.name} is ready in the current plan. Availability is advisory, not a reservation.`;
  }
  const sessionId = plan.mode === 'home' ? 'home-local' : context.snapshot?.sessionId ?? 'offline';
  const revision = plan.mode === 'home' ? plan.revision : context.snapshot?.revision ?? 0;
  return { id: `${plan.id}:${plan.revision}:${sessionId}:${revision}:${newRemainingOrder.join(',')}`,
    planId: plan.id, planRevision: plan.revision, snapshotSessionId: sessionId, snapshotRevision: revision,
    oldRemainingOrder, newRemainingOrder, reason, nextExerciseId, equipmentId, blocked,
    timeBudgetWarning: timeBudgetWarning(plan, context.nowMs) };
}

function sameOrder(a: string[], b: string[]): boolean { return a.length === b.length && a.every((id, index) => id === b[index]); }

export function applyReroute(plan: WorkoutPlan, proposal: RerouteProposal, context: RoutingContext): PlanResult {
  if (plan.mode === 'gym' && !hasFreshSnapshot(context)) return fail('Live state is stale or offline. Wait for reconnection before applying a change.');
  if (proposal.planId !== plan.id || proposal.planRevision !== plan.revision
    || (plan.mode === 'gym' && (proposal.snapshotSessionId !== context.snapshot?.sessionId || proposal.snapshotRevision !== context.snapshot.revision))
    || (plan.mode === 'home' && (proposal.snapshotSessionId !== 'home-local' || proposal.snapshotRevision !== plan.revision))) {
    return fail('The plan or equipment state changed. Review the refreshed recommendation before applying.');
  }
  const fresh = recommend(plan, context);
  if (!fresh || fresh.id !== proposal.id || !sameOrder(fresh.oldRemainingOrder, proposal.oldRemainingOrder)
    || !sameOrder(fresh.newRemainingOrder, proposal.newRemainingOrder)) return fail('This recommendation is no longer valid. Review the latest plan.');
  // Being mid-exercise blocks starting another exercise, not reviewing a pending-only change.
  if (fresh.blocked && !plan.exercises.some((exercise) => exercise.state === 'in-progress')) return fail(fresh.reason);
  if (sameOrder(fresh.oldRemainingOrder, fresh.newRemainingOrder)) return { ok: true, plan };
  const byId = new Map(plan.exercises.map((exercise) => [exercise.id, exercise]));
  let pendingIndex = 0;
  const exercises = plan.exercises.map((exercise) => exercise.state !== 'pending' ? exercise : byId.get(fresh.newRemainingOrder[pendingIndex++]!)!);
  // Defense against accidental future planner changes that cross a locked barrier.
  for (let index = 0; index < plan.exercises.length; index++) {
    const previous = plan.exercises[index]!;
    if ((previous.locked || previous.state !== 'pending') && exercises[index]?.id !== previous.id) return fail('The change would move a protected exercise.');
  }
  for (let index = 0; index < exercises.length; index++) {
    if (exercises[index]!.prerequisites.some((id) => !exercises.slice(0, index).some((exercise) => exercise.id === id))) {
      return fail('The change would violate a prerequisite order.');
    }
  }
  return { ok: true, plan: { ...plan, revision: plan.revision + 1, exercises } };
}

export function startExercise(plan: WorkoutPlan, exerciseId: string, context: RoutingContext): PlanResult {
  if (!validTime(context.nowMs)) return fail('Cannot start with an invalid timestamp.');
  if (plan.exercises.some((exercise) => exercise.state === 'in-progress')) return fail('Complete your current exercise first.');
  const first = plan.exercises.find((exercise) => exercise.state === 'pending');
  if (!first || first.id !== exerciseId) return fail('Start the first pending exercise, or apply a valid reroute first.');
  if (!prerequisitesComplete(first, plan)) return fail('Complete the prerequisite exercises first.');
  if (restUntilMs(plan) > context.nowMs || (first.earliestStartMs ?? 0) > context.nowMs) return fail('The required rest or earliest-start time has not finished.');
  if (!equipmentReady(first, context, plan.mode)) return fail(plan.mode === 'home'
    ? homeExerciseBlock(first, context.homeSetup) ?? 'This exercise does not fit your home setup.'
    : 'This exercise has no fresh, confirmed available equipment. Wait for an update.');
  return { ok: true, plan: { ...plan, revision: plan.revision + 1, startedAtMs: plan.startedAtMs ?? context.nowMs,
    exercises: plan.exercises.map((exercise) => exercise.id === exerciseId ? { ...exercise, state: 'in-progress', startedAtMs: context.nowMs } : exercise) } };
}

export function completeExercise(plan: WorkoutPlan, exerciseId: string, nowMs: number): PlanResult {
  const exercise = plan.exercises.find((item) => item.id === exerciseId);
  if (!exercise || exercise.state !== 'in-progress') return fail('Only the current exercise can be completed.');
  if (!validTime(nowMs) || exercise.startedAtMs === undefined || nowMs < exercise.startedAtMs || nowMs < (exercise.loggedSets?.at(-1)?.completedAtMs ?? 0)) return fail('The completion timestamp is invalid.');
  return { ok: true, plan: { ...plan, revision: plan.revision + 1,
    exercises: plan.exercises.map((item) => item.id === exerciseId ? { ...item, state: 'completed', completedAtMs: nowMs } : item) } };
}

export function setExerciseLock(plan: WorkoutPlan, exerciseId: string, locked: boolean): PlanResult {
  const exercise = plan.exercises.find((item) => item.id === exerciseId);
  if (!exercise || exercise.state !== 'pending') return fail('Only pending exercises can change their order lock.');
  if (exercise.locked === locked) return { ok: true, plan };
  return { ok: true, plan: { ...plan, revision: plan.revision + 1,
    exercises: plan.exercises.map((item) => item.id === exerciseId ? { ...item, locked } : item) } };
}

export function updateHomePlan(plan: WorkoutPlan, input: PlanInput): PlanResult {
  if (plan.mode !== 'home' || input.mode !== 'home') return fail('Home setup can only update a home workout.');
  const setup = homeSetupSchema.safeParse({ inventory: input.homeInventory, space: input.homeSpace });
  if (!setup.success) return fail('Choose valid home inventory and space.');
  const updated = workoutPlanSchema.safeParse({ ...plan, durationBudgetSec: input.durationBudgetSec, revision: plan.revision + 1 });
  return updated.success ? { ok: true, plan: updated.data } : fail('Use a valid time budget. Your current workout has been preserved.');
}

export function logExerciseSet(plan: WorkoutPlan, exerciseId: string, reps: number, nowMs: number): PlanResult {
  const exercise = plan.exercises.find((item) => item.id === exerciseId);
  if (!exercise || exercise.state !== 'in-progress') return fail('Start this exercise before logging a set.');
  if (exercise.reps === undefined) return fail('Record this timed exercise as an interval.');
  if (!Number.isInteger(reps) || reps < 1 || reps > 1000) return fail('Enter actual repetitions from 1 to 1000.');
  const logged = exercise.loggedSets ?? [];
  if (logged.length >= exercise.sets) return fail('All planned sets are already logged. Complete the exercise.');
  if (!validTime(nowMs) || nowMs < (exercise.startedAtMs ?? Infinity)) return fail('Invalid set timestamp.');
  const last = logged.at(-1);
  if (last && nowMs < last.completedAtMs + exercise.restSec * 1000) return fail('Finish the prescribed rest before logging your next set.');
  return { ok: true, plan: { ...plan, revision: plan.revision + 1, exercises: plan.exercises.map((item) => item.id === exerciseId
    ? { ...item, loggedSets: [...logged, { reps, completedAtMs: nowMs }] } : item) } };
}

export function logExerciseInterval(plan: WorkoutPlan, exerciseId: string, nowMs: number): PlanResult {
  const exercise = plan.exercises.find((item) => item.id === exerciseId);
  if (!exercise || exercise.state !== 'in-progress' || exercise.reps !== undefined) return fail('Start a timed exercise before recording an interval.');
  const logged = exercise.loggedSets ?? [];
  if (logged.length >= exercise.sets) return fail('All planned intervals are already logged.');
  const start = logged.length ? logged.at(-1)!.completedAtMs + exercise.restSec * 1000 : exercise.startedAtMs;
  if (!validTime(nowMs) || start === undefined || nowMs - start < 1000) return fail('Wait until at least one active second has elapsed.');
  const durationSec = Math.floor((nowMs - start) / 1000);
  if (durationSec > 86_400) return fail('This interval exceeds the supported duration. Finish the exercise without inventing a duration.');
  return { ok: true, plan: { ...plan, revision: plan.revision + 1, exercises: plan.exercises.map((item) => item.id === exerciseId
    ? { ...item, loggedSets: [...logged, { durationSec, completedAtMs: nowMs }] } : item) } };
}
