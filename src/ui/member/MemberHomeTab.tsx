import { useState } from 'react';
import type { KeyboardEvent } from 'react';
import type { PublicMachine, Mode } from '../../../shared/api.js';
import type { RerouteProposal, WorkoutPlan } from '../../../shared/domain.js';
import type { ConnectionState } from '../../../shared/views.js';
import {
  buildWeekStrip,
  formatClockTime,
  formatDurationSeconds,
} from '../format.js';
import {
  CheckIcon,
  EquipmentGlyph,
  PlayIcon,
} from '../icons.js';
import { ConnectionPill, SemicircleGauge, StatusPill } from '../components.js';
import { elapsedWorkoutSeconds } from './workoutTiming.js';
import { WorkoutHistory } from './WorkoutHistory.js';
import { manualSourceLabel } from './equipmentSource.js';

export function MemberHomeTab({
  machines,
  history = [],
  plan,
  preferredMode,
  recommendation,
  connection,
  mode,
  nowMs,
  onStart,
  onOpenWorkout,
  onOpenPlan,
}: {
  machines: PublicMachine[];
  history?: WorkoutPlan[];
  plan: WorkoutPlan | null;
  preferredMode?: 'gym' | 'home';
  recommendation: RerouteProposal | null;
  connection: ConnectionState;
  mode: Mode;
  nowMs: number;
  onStart: (exerciseId: string) => void;
  onOpenWorkout: () => void;
  onOpenPlan: () => void;
}) {
  const isHome = plan?.mode === 'home' || (!plan && preferredMode === 'home');
  const [subTab, setSubTab] = useState<'today' | 'progress'>('today');
  const weekDays = buildWeekStrip(nowMs);

  const totalCount = plan?.exercises.length ?? 0;
  const completedExercises = plan?.exercises.filter((e) => e.state === 'completed') ?? [];
  const completedCount = completedExercises.length;
  const inProgress = plan?.exercises.find((e) => e.state === 'in-progress') ?? null;
  const remainingExercises = plan?.exercises.filter((e) => e.state !== 'completed') ?? [];
  const remainingSeconds = remainingExercises.reduce(
    (sum, ex, idx) => sum + ex.durationSec + (idx < remainingExercises.length - 1 ? ex.restSec : 0),
    0,
  );
  const progressRatio = totalCount > 0 ? completedCount / totalCount : 0;
  const allCompleted = plan !== null && totalCount > 0 && completedCount === totalCount;

  const orderChanged =
    recommendation !== null &&
    (recommendation.oldRemainingOrder.length !== recommendation.newRemainingOrder.length ||
      recommendation.oldRemainingOrder.some(
        (id, i) => id !== recommendation.newRemainingOrder[i],
      ));

  const nextReadyExercise =
    !inProgress &&
    recommendation &&
    !recommendation.blocked &&
    recommendation.nextExerciseId &&
    !orderChanged
      ? plan?.exercises.find((e) => e.id === recommendation.nextExerciseId) ?? null
      : null;

  function handleTabKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      setSubTab((prev) => (prev === 'today' ? 'progress' : 'today'));
    } else if (event.key === 'Home') {
      event.preventDefault();
      setSubTab('today');
    } else if (event.key === 'End') {
      event.preventDefault();
      setSubTab('progress');
    }
  }

  function handlePrimaryTodayAction() {
    if (!plan || allCompleted) {
      onOpenPlan();
      return;
    }
    if (nextReadyExercise && (plan?.mode === 'home' || connection === 'live')) {
      onStart(nextReadyExercise.id);
      onOpenWorkout();
      return;
    }
    onOpenWorkout();
  }

  const primaryLabel = !plan
    ? 'Create Workout Plan'
    : allCompleted
      ? 'Plan New Workout'
      : inProgress
        ? `Resume ${inProgress.name}`
        : nextReadyExercise && (plan?.mode === 'home' || connection === 'live')
          ? `Start ${nextReadyExercise.name}`
          : 'Open Workout Queue';

  return (
    <div className="gf-m-stack">
      <div
        className="gf-seg-tabs"
        role="tablist"
        aria-label="Home summary sections"
        onKeyDown={handleTabKeyDown}
      >
        <button
          type="button"
          role="tab"
          id="gf-tab-today"
          aria-selected={subTab === 'today'}
          tabIndex={subTab === 'today' ? 0 : -1}
          className={`gf-seg-tab ${subTab === 'today' ? 'is-active' : ''}`}
          onClick={() => setSubTab('today')}
        >
          Today
        </button>
        <button
          type="button"
          role="tab"
          id="gf-tab-progress"
          aria-selected={subTab === 'progress'}
          tabIndex={subTab === 'progress' ? 0 : -1}
          className={`gf-seg-tab ${subTab === 'progress' ? 'is-active' : ''}`}
          onClick={() => setSubTab('progress')}
        >
          Progress
        </button>
      </div>

      {subTab === 'today' ? (
        <div role="tabpanel" aria-labelledby="gf-tab-today" className="gf-m-stack">
          <div className="gf-week-strip" aria-label="Current week">
            {weekDays.map((day) => (
              <div
                key={day.key}
                className={`gf-week-day ${day.isToday ? 'is-today' : ''}`}
                aria-current={day.isToday ? 'date' : undefined}
              >
                <span className="gf-week-name">{day.weekday}</span>
                <span className="gf-week-num gf-num">{day.dayNumber}</span>
              </div>
            ))}
          </div>

          <section className="gf-m-card gf-m-today-card" aria-labelledby="gf-today-workout-title">
            <div className="gf-m-card-head">
              <div>
                <h2 id="gf-today-workout-title">Today&apos;s Workout</h2>
                <p className="gf-m-subtitle">
                  {plan ? plan.name : 'No active workout plan yet'}
                </p>
              </div>
              <span className="gf-m-duration gf-num">
                {plan ? formatDurationSeconds(plan.durationBudgetSec) : '0 min'}
              </span>
            </div>

            <SemicircleGauge
              ratio={progressRatio}
              centerValue={plan ? `${completedCount} / ${totalCount}` : '0 / 0'}
              centerLabel="Exercises done"
              bottomNote={
                !plan
                  ? 'Choose a routine in Plan to get started'
                  : allCompleted
                    ? 'All planned exercises completed'
                    : `${formatDurationSeconds(remainingSeconds)} remaining`
              }
            />

            {orderChanged && recommendation && (
              <div className="gf-inline-reroute-hint" role="status">
                <span>Reroute suggested: {recommendation.reason}</span>
              </div>
            )}

            <button
              type="button"
              className="gf-btn gf-btn--primary gf-btn--full"
              onClick={handlePrimaryTodayAction}
            >
              <PlayIcon size={15} />
              <span>{primaryLabel}</span>
            </button>
          </section>

          {isHome ? (
            <section className="gf-m-card"><h2>Home workout</h2><p className="gf-m-subtitle">Your declared equipment and space guide this local workout. No camera or gym connection is required.</p><button type="button" className="gf-btn gf-btn--secondary" onClick={onOpenPlan}>{plan ? 'Edit Home Setup' : 'Set Up Home Workout'}</button></section>
          ) : (
          <section className="gf-m-section" aria-labelledby="gf-live-equip-title">
            <div className="gf-m-section-head">
              <h2 id="gf-live-equip-title">Live Equipment</h2>
              <ConnectionPill connection={connection} mode={mode} compact />
            </div>

            {machines.length === 0 ? (
              <div className="gf-m-card gf-m-empty">
                <p>No live equipment status received yet. Check gym analyzer connection.</p>
              </div>
            ) : (
              <ul className="gf-m-card gf-m-equip-list">
                {machines.map((machine) => (
                  <li key={machine.id} className="gf-m-equip-row">
                    <div className="gf-m-equip-left">
                      <span className="gf-equip-glyph">
                        <EquipmentGlyph name={machine.name} size={18} />
                      </span>
                      <div>
                        <div className="gf-machine-name">{machine.name}</div>
                        {machine.location && (
                          <div className="gf-machine-meta">{machine.location}</div>
                        )}
                        {manualSourceLabel(machine.source) && (
                          <div className="gf-machine-meta">{manualSourceLabel(machine.source)}</div>
                        )}
                      </div>
                    </div>
                    <StatusPill status={machine.status} />
                  </li>
                ))}
              </ul>
            )}
          </section>
          )}
        </div>
      ) : (
        <div role="tabpanel" aria-labelledby="gf-tab-progress" className="gf-m-stack">
          <section className="gf-m-card" aria-labelledby="gf-progress-heading">
            <div className="gf-m-card-head">
              <div>
                <h2 id="gf-progress-heading">Measured Session Progress</h2>
                <p className="gf-m-subtitle">
                  Local timestamps recorded on this device for your active session.
                </p>
              </div>
            </div>

            {!plan ? (
              <div className="gf-m-empty-inline">
                <p>No session started yet. Create a plan to track completed exercises.</p>
                <button
                  type="button"
                  className="gf-btn gf-btn--secondary"
                  onClick={onOpenPlan}
                >
                  Open Plan Builder
                </button>
              </div>
            ) : (
              <>
                <div className="gf-m-metrics-trio">
                  <div className="gf-m-metric-box">
                    <strong className="gf-num">
                      {completedCount} / {totalCount}
                    </strong>
                    <span>Completed</span>
                  </div>
                  <div className="gf-m-metric-box">
                    <strong className="gf-num">
                      {formatDurationSeconds(elapsedWorkoutSeconds(plan, nowMs))}
                    </strong>
                    <span>Elapsed</span>
                  </div>
                  <div className="gf-m-metric-box">
                    <strong className="gf-num">{formatDurationSeconds(remainingSeconds)}</strong>
                    <span>Remaining</span>
                  </div>
                </div>

                {completedExercises.length === 0 ? (
                  <p className="gf-m-subtitle">
                    Complete your first exercise in Workout to log actual completion times.
                  </p>
                ) : (
                  <ul className="gf-m-completed-list">
                    {completedExercises.map((ex) => {
                      const actualSec =
                        ex.startedAtMs !== undefined && ex.completedAtMs !== undefined
                          ? Math.max(0, Math.round((ex.completedAtMs - ex.startedAtMs) / 1000))
                          : null;
                      return (
                        <li key={ex.id} className="gf-m-completed-row">
                          <span className="gf-check-circle" aria-hidden="true">
                            <CheckIcon size={14} />
                          </span>
                          <div className="gf-m-completed-info">
                            <strong>{ex.name}</strong>
                            <span>
                              {ex.loggedSets?.length ?? 0} logged sets · {(ex.loggedSets ?? []).reduce((sum, set) => sum + (set.reps ?? 0), 0)} recorded reps
                              {actualSec !== null ? ` · ${actualSec}s active` : ''}
                            </span>
                          </div>
                          {ex.completedAtMs !== undefined && (
                            <span className="gf-machine-meta gf-num">
                              {formatClockTime(ex.completedAtMs)}
                            </span>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </>
            )}
          </section>
          <WorkoutHistory history={history} />
        </div>
      )}
    </div>
  );
}
