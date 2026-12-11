import { useEffect, useRef, useState } from 'react';
import type { PublicMachine, MachineStatus } from '../../../shared/api.js';
import type { Exercise, RerouteProposal, WorkoutPlan } from '../../../shared/domain.js';
import { ExerciseSetTracker } from './ExerciseSetTracker.js';
import type { MemberViewProps, ConnectionState } from '../../../shared/views.js';
import { formatDurationSeconds } from '../format.js';
import {
  AlertIcon,
  CheckIcon,
  ChevronRightIcon,
  ClockIcon,
  EquipmentGlyph,
  HomeIcon,
  LockIcon,
  PlayIcon,
  RefreshIcon,
  SlidersIcon,
  SwapIcon,
  UnlockIcon,
} from '../icons.js';
import { StatusPill } from '../components.js';
import { AnimatedContent, StaggerGroup } from '../motion.js';
import { elapsedWorkoutSeconds } from './workoutTiming.js';
import { manualSourceLabel } from './equipmentSource.js';
import { homeExerciseBlock } from '../../features/home/home.js';
import type { HomeSetup } from '../../features/home/home.js';
import { getExerciseDetails } from '../../features/workout/exerciseCatalog.js';
import { playUiSound } from '../sounds.js';

function resolveExerciseStatus(
  exercise: Exercise,
  machines: PublicMachine[],
  connection: ConnectionState,
  home: boolean,
  homeSetup?: HomeSetup,
): { status: MachineStatus; reason: string; source: PublicMachine['source'] | null } {
  if (home) {
    const blocked = homeExerciseBlock(exercise, homeSetup);
    return { status: blocked ? 'unknown' : 'available', reason: blocked ?? 'Fits self-reported home equipment and space.', source: null };
  }
  if (exercise.eligibleEquipmentIds.length === 0) {
    return { status: 'available', reason: 'No gym machine required.', source: null };
  }
  const linked = machines.filter((m) => exercise.eligibleEquipmentIds.includes(m.id));
  if (linked.length === 0) {
    return { status: 'unknown', reason: 'Linked machine not in current snapshot.', source: null };
  }
  if (connection !== 'live') {
    return { status: 'unknown', reason: 'Connection is stale or offline.', source: linked[0]?.source ?? null };
  }
  const available = linked.find((m) => m.status === 'available' && !m.conflict);
  if (available) return { status: 'available', reason: available.reason, source: available.source };
  const occupied = linked.find((m) => m.status === 'occupied' && !m.conflict);
  if (occupied) return { status: 'occupied', reason: occupied.reason, source: occupied.source };
  return { status: 'unknown', reason: linked[0]?.reason ?? 'Status unknown.', source: linked[0]?.source ?? null };
}

export function MemberWorkoutTab({
  plan,
  machines,
  recommendation,
  connection,
  nowMs,
  homeSetup,
  onLogSet,
  onLogInterval,
  homeAlternatives = [],
  onSubstitute,
  onRankAlternatives,
  alternativeAdvice,
  onApplyReroute,
  onStart,
  onComplete,
  onLock,
  onClearPlan,
  onOpenPlan,
}: {
  plan: WorkoutPlan | null;
  machines: PublicMachine[];
  recommendation: RerouteProposal | null;
  connection: ConnectionState;
  nowMs: number;
  homeSetup?: HomeSetup;
  onLogSet?: MemberViewProps['onLogSet'];
  onLogInterval?: MemberViewProps['onLogInterval'];
  homeAlternatives?: MemberViewProps['homeAlternatives'];
  onSubstitute?: MemberViewProps['onSubstitute'];
  onRankAlternatives?: MemberViewProps['onRankAlternatives'];
  alternativeAdvice?: MemberViewProps['alternativeAdvice'];
  onApplyReroute: (proposalId: string) => void;
  onStart: (exerciseId: string) => void;
  onComplete: (exerciseId: string) => void;
  onLock: (exerciseId: string, locked: boolean) => void;
  onClearPlan?: () => void;
  onOpenPlan: () => void;
}) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [confirmEnd, setConfirmEnd] = useState(false);

  if (!plan) {
    return (
      <section className="gf-m-card gf-m-empty">
        <h2>No active workout</h2>
        <p>Create a plan to get started.</p>
        <button
          type="button"
          className="gf-btn gf-btn--primary gf-btn--full"
          onClick={onOpenPlan}
        >
          Create plan
        </button>
      </section>
    );
  }

  const totalCount = plan.exercises.length;
  const completedCount = plan.exercises.filter((e) => e.state === 'completed').length;
  const inProgress = plan.exercises.find((e) => e.state === 'in-progress') ?? null;
  const firstPending = plan.exercises.find((e) => e.state === 'pending') ?? null;
  const elapsedSeconds = elapsedWorkoutSeconds(plan, nowMs);

  const remainingExercises = plan.exercises.filter((e) => e.state !== 'completed');
  const remainingSeconds = remainingExercises.reduce((sum, ex, idx) => {
    const activeLeft =
      ex.state === 'in-progress' && ex.startedAtMs !== undefined
        ? Math.max(0, ex.durationSec - Math.max(0, nowMs - ex.startedAtMs) / 1000)
        : ex.durationSec;
    return sum + activeLeft + (idx < remainingExercises.length - 1 ? ex.restSec : 0);
  }, 0);

  const restUntil = plan.exercises.reduce(
    (latest, ex) =>
      ex.state === 'completed' && ex.completedAtMs !== undefined
        ? Math.max(latest, ex.completedAtMs + ex.restSec * 1000)
        : latest,
    0,
  );
  const restLeftSec = restUntil > nowMs ? Math.ceil((restUntil - nowMs) / 1000) : 0;
  const previousRestRef = useRef(restLeftSec);
  useEffect(() => {
    if (previousRestRef.current > 0 && restLeftSec === 0) playUiSound('success');
    previousRestRef.current = restLeftSec;
  }, [restLeftSec]);

  const orderChanged =
    recommendation !== null &&
    (recommendation.oldRemainingOrder.length !== recommendation.newRemainingOrder.length ||
      recommendation.oldRemainingOrder.some(
        (id, i) => id !== recommendation.newRemainingOrder[i],
      ));

  const ringRadius = 26;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringProgress = totalCount > 0 ? completedCount / totalCount : 0;
  const ringDashOffset = ringCircumference * (1 - ringProgress);

  const nameById = new Map(plan.exercises.map((e) => [e.id, e.name]));
  const equipmentNameById = new Map(machines.map((machine) => [machine.id, machine.name]));

  // Find index to place the inline reroute card cleanly right after completed/in-progress/blocked lead items
  const firstPendingIdx = plan.exercises.findIndex((e) => e.state === 'pending');
  const rerouteInsertAfterIdx =
    firstPendingIdx >= 0 ? firstPendingIdx : plan.exercises.length - 1;

  return (
    <div className="gf-m-stack">
      {plan.mode === 'home' && (
        <div className="gf-m-card gf-home-mode-bar">
          <span className="gf-section-heading-icon"><HomeIcon size={16} /><strong>Home workout</strong></span>
          <button type="button" className="gf-btn gf-btn--secondary gf-btn--compact" onClick={onOpenPlan}>
            <SlidersIcon size={14} />
            <span>Edit setup</span>
          </button>
        </div>
      )}
      <section className="gf-m-card gf-m-workout-summary" aria-label="Workout timing summary">
        <div className="gf-ring-wrap">
          <svg width="68" height="68" viewBox="0 0 68 68" aria-hidden="true">
            <circle
              cx="34"
              cy="34"
              r={ringRadius}
              fill="none"
              stroke="#EAEAE7"
              strokeWidth="6"
            />
            {ringProgress > 0 && (
              <circle
                cx="34"
                cy="34"
                r={ringRadius}
                fill="none"
                stroke="#BCE86D"
                strokeWidth="6"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringDashOffset}
                transform="rotate(-90 34 34)"
              />
            )}
          </svg>
          <span className="gf-ring-label gf-num">
            {completedCount} / {totalCount}
          </span>
        </div>

        <div className="gf-workout-time-col">
          <strong className="gf-num">{formatDurationSeconds(elapsedSeconds)}</strong>
          <span>Elapsed</span>
        </div>

        <div className="gf-workout-time-col">
          <strong className="gf-num">{formatDurationSeconds(remainingSeconds)}</strong>
          <span>Remaining</span>
        </div>
      </section>

      {homeAlternatives.length > 0 && onRankAlternatives && <section className="gf-m-card">
        <h3>Need an alternative?</h3>
        <button type="button" className="gf-btn gf-btn--secondary" disabled={alternativeAdvice?.busy} onClick={onRankAlternatives}>{alternativeAdvice?.busy ? 'Finding…' : 'Find alternatives'}</button>
        {alternativeAdvice?.message && <p role="status" className="gf-m-subtitle">{alternativeAdvice.message}</p>}
      </section>}
      {restLeftSec > 0 && (
        <div className="gf-rest-banner" role="status">
          <ClockIcon size={16} />
          <span className="gf-num">
            Rest: {restLeftSec}s
          </span>
        </div>
      )}

      {recommendation?.timeBudgetWarning && (
        <div className="gf-warning-banner" role="status">
          <AlertIcon size={16} />
          <span>{recommendation.timeBudgetWarning}</span>
        </div>
      )}

      {plan.mode === 'gym' && connection !== 'live' && (
        <div className="gf-warning-banner" role="status">
          <AlertIcon size={16} />
          <span>
            Live updates paused. You can finish the current exercise.
          </span>
        </div>
      )}

      <div className="gf-m-section-head">
        <h2>{plan.name}</h2>
        <span className="gf-machine-meta gf-num">
          {completedCount} of {totalCount}
        </span>
      </div>

      {completedCount === totalCount && totalCount > 0 && (
        <section className="gf-reroute-card" aria-label="Workout complete">
          <div className="gf-reroute-copy">
            <strong>Workout complete</strong>
            <p>All {totalCount} exercises finished.</p>
          </div>
          <button type="button" className="gf-btn gf-btn--primary" onClick={onOpenPlan}>
            New Plan
          </button>
        </section>
      )}

      {recommendation && recommendation.blocked && !orderChanged && !inProgress && restLeftSec === 0 && (
        <div className="gf-blocked-card" role="status">
          <AlertIcon size={17} />
          <div>
            <strong>Waiting on equipment or rest</strong>
            <p>{recommendation.reason}</p>
          </div>
        </div>
      )}

      <StaggerGroup triggerKey={`${plan.id}-${plan.revision}`} selector=".gf-m-queue-slot" distance={10} stagger={0.04}>
      <ol className="gf-m-queue">
        {plan.exercises.map((exercise, index) => {
          const isCompleted = exercise.state === 'completed';
          const isCurrent = exercise.state === 'in-progress';
          const isFirstPending = firstPending?.id === exercise.id && !inProgress;
          const isExpanded = expandedId === exercise.id;
          const details = getExerciseDetails(exercise.name);
          const resolved = resolveExerciseStatus(exercise, machines, connection, plan.mode === 'home', homeSetup);
          const prereqsMet = exercise.prerequisites.every((pid) =>
            plan.exercises.some((c) => c.id === pid && c.state === 'completed'),
          );
          const earliestReady = (exercise.earliestStartMs ?? 0) <= nowMs;
          const canStart =
            isFirstPending &&
            (plan.mode === 'home' || connection === 'live') &&
            restLeftSec === 0 &&
            prereqsMet &&
            earliestReady &&
            resolved.status === 'available';

          const showRerouteAfterThis =
            orderChanged && recommendation !== null && index === rerouteInsertAfterIdx;

          return (
            <li key={exercise.id} className="gf-m-queue-slot">
              <div
                className={`gf-exercise-card ${isCurrent ? 'is-current' : ''} ${
                  isCompleted ? 'is-completed' : ''
                }`}
              >
                <div className="gf-exercise-main">
                  <span
                    className={`gf-step-dot gf-step-dot--${exercise.state}`}
                    aria-label={exercise.state}
                  >
                    {isCompleted && <CheckIcon size={13} />}
                  </span>

                  <span className="gf-equip-glyph">
                    <EquipmentGlyph name={exercise.name} size={18} />
                  </span>

                  <div className="gf-exercise-info">
                    <div className="gf-exercise-title-row">
                      <strong>{exercise.name}</strong>
                      {exercise.locked && (
                        <span className="gf-lock-tag">
                          <LockIcon size={12} />
                          <span>Locked</span>
                        </span>
                      )}
                    </div>
                    <span className="gf-exercise-meta gf-num">
                      {exercise.reps !== undefined ? `${exercise.sets} sets × ${exercise.reps} reps` : `${exercise.sets} timed interval`} · ~
                      {Math.max(1, Math.round(exercise.durationSec / 60))} min
                      {details?.primaryMuscles.length ? ` · ${details.primaryMuscles.join(', ')}` : ''}
                    </span>
                    {manualSourceLabel(resolved.source) && (
                      <span className="gf-machine-meta">{manualSourceLabel(resolved.source)}</span>
                    )}
                  </div>

                  <div className="gf-exercise-right">
                    {!isCompleted && !isCurrent && (
                      <StatusPill status={resolved.status} />
                    )}
                    {isCurrent && (
                      <span className="gf-active-pill">In progress</span>
                    )}
                    <button
                      type="button"
                      className="gf-icon-btn"
                      aria-expanded={isExpanded}
                      aria-label={`Details for ${exercise.name}`}
                      onClick={() => setExpandedId(isExpanded ? null : exercise.id)}
                    >
                      <ChevronRightIcon
                        size={17}
                        className={`gf-chevron ${isExpanded ? 'is-open' : ''}`}
                      />
                    </button>
                  </div>
                </div>

                {(isCurrent || isFirstPending || exercise.state === 'pending') && (
                  <div className="gf-exercise-actions">
                    {exercise.state === 'pending' && (
                      <button
                        type="button"
                        className={`gf-btn gf-btn--sm gf-btn--secondary ${
                          exercise.locked ? 'is-locked' : ''
                        }`}
                        aria-pressed={exercise.locked}
                        onClick={() => onLock(exercise.id, !exercise.locked)}
                      >
                        {exercise.locked ? <LockIcon size={14} /> : <UnlockIcon size={14} />}
                        <span>{exercise.locked ? 'Unlock Order' : 'Lock Order'}</span>
                      </button>
                    )}

                    {isCurrent && (
                      <button
                        type="button"
                        className="gf-btn gf-btn--sm gf-btn--primary"
                        onClick={() => onComplete(exercise.id)}
                      >
                        <CheckIcon size={15} />
                        <span>{onLogSet && (exercise.loggedSets?.length ?? 0) < exercise.sets ? 'Finish Exercise Early' : 'Complete Exercise'}</span>
                      </button>
                    )}

                    {isFirstPending && (
                      <button
                        type="button"
                        className="gf-btn gf-btn--sm gf-btn--primary"
                        disabled={!canStart}
                        onClick={() => onStart(exercise.id)}
                      >
                        {canStart && <PlayIcon size={14} />}
                        <span>
                          {canStart
                            ? 'Start Exercise'
                            : restLeftSec > 0
                              ? `Rest (${restLeftSec}s)`
                              : plan.mode === 'gym' && connection !== 'live'
                                ? 'Paused (Offline)'
                                : resolved.status === 'occupied'
                                  ? 'Machine Occupied'
                                  : 'Awaiting Availability'}
                        </span>
                      </button>
                    )}
                  </div>
                )}

                {isCurrent && onLogSet && <ExerciseSetTracker key={exercise.id} exercise={exercise} nowMs={nowMs} onLogSet={onLogSet} onLogInterval={onLogInterval} />}
                {exercise.substitutedFrom && <p className="gf-machine-meta">Accepted alternative to {exercise.substitutedFrom}</p>}
                {onSubstitute && homeAlternatives.filter((alternative) => alternative.exerciseId === exercise.id).map((alternative) => (
                  <section key={alternative.alternativeId} className="gf-exercise-details"><strong>{alternative.name}</strong>{alternativeAdvice?.ids.includes(`${exercise.id}:${alternative.alternativeId}`) && <p className="gf-machine-meta">AI-prioritized option · confirm suitability</p>}<p className="gf-m-subtitle">{alternative.reason}</p><button type="button" className="gf-btn gf-btn--secondary gf-btn--sm"
                    onClick={() => onSubstitute(exercise.id, alternative.alternativeId, plan.revision)}>Accept Alternative</button></section>
                ))}
                {isExpanded && (
                  <div className="gf-exercise-details">
                    <p>{resolved.reason}</p>
                    {details && (
                      <>
                        <p className="gf-machine-meta">
                          Target: {details.primaryMuscles.join(', ')}
                          {details.secondaryMuscles.length ? ` · Secondary: ${details.secondaryMuscles.join(', ')}` : ''}
                          {` · ${details.source === 'wger' ? 'wger.de' : 'Curated guide'}`}
                        </p>
                        {details.cues.map((cue, idx) => (
                          <p key={idx} className="gf-machine-meta">• {cue}</p>
                        ))}
                      </>
                    )}
                    <p className="gf-machine-meta gf-num">
                      {plan.mode === 'home' ? 'Home requirements' : 'Equipment'}:{' '}
                      {plan.mode === 'home' ? `${exercise.homeRequirements?.join(', ') || 'None'} · ${exercise.minimumSpace ?? 'standing'} space` : exercise.eligibleEquipmentIds.length > 0
                        ? exercise.eligibleEquipmentIds.map((id) => equipmentNameById.get(id) ?? 'Equipment').join(', ')
                        : 'None'}{' '}
                      · Rest after: {exercise.restSec}s
                    </p>
                    {exercise.prerequisites.length > 0 && (
                      <p className="gf-machine-meta">
                        Prerequisites:{' '}
                        {exercise.prerequisites
                          .map((pid) => nameById.get(pid) ?? pid)
                          .join(', ')}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {showRerouteAfterThis && recommendation && (
                <AnimatedContent as="section" className="gf-reroute-card" triggerKey={recommendation.id} distance={10} duration={0.28}>
                  <div className="gf-reroute-top" aria-label="Reroute suggestion">
                    <div className="gf-reroute-icon" aria-hidden="true">
                      <SwapIcon size={18} />
                    </div>
                    <div className="gf-reroute-copy">
                      <strong>Reroute Suggestion</strong>
                      <p>{recommendation.reason}</p>
                    </div>
                    <button
                      type="button"
                      className="gf-btn gf-btn--primary gf-btn--sm gf-reroute-apply"
                      disabled={(plan.mode === 'gym' && connection !== 'live') || (recommendation.blocked && !inProgress)}
                      onClick={() => onApplyReroute(recommendation.id)}
                    >
                      Apply Change
                    </button>
                  </div>
                  <span className="gf-reroute-order">
                    Next order:{' '}
                    {recommendation.newRemainingOrder
                      .map((id) => nameById.get(id) ?? id)
                      .join(' → ')}
                  </span>
                </AnimatedContent>
              )}
            </li>
          );
        })}
      </ol>
      </StaggerGroup>

      {onClearPlan && completedCount < totalCount && (
        <section className="gf-m-card" aria-label="Manage active workout">
          {confirmEnd ? (
            <div className="gf-row-actions" role="group" aria-label="Confirm ending workout">
              <span className="gf-m-subtitle">Discard this unfinished workout and start fresh?</span>
              <button type="button" className="gf-btn gf-btn--secondary gf-btn--sm" onClick={() => { setConfirmEnd(false); onClearPlan(); }}>Confirm reset</button>
              <button type="button" className="gf-btn gf-btn--secondary gf-btn--sm" onClick={() => setConfirmEnd(false)}>Keep workout</button>
            </div>
          ) : (
            <div className="gf-row-actions">
              <button type="button" className="gf-btn gf-btn--secondary gf-btn--sm" onClick={() => setConfirmEnd(true)}>
                <RefreshIcon size={14} />
                <span>End / reset workout</span>
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
