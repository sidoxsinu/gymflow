import { useState } from 'react';
import type { Exercise } from '../../../shared/domain.js';
import { CheckIcon, ClockIcon, MinusIcon, PlusIcon } from '../icons.js';

export function ExerciseSetTracker({ exercise, nowMs, onLogSet, onLogInterval }: {
  exercise: Exercise; nowMs: number; onLogSet: (exerciseId: string, reps: number) => void;
  onLogInterval?: (exerciseId: string) => void;
}) {
  const [reps, setReps] = useState(String(exercise.reps ?? 10));
  const logs = exercise.loggedSets ?? [];
  const restLeft = Math.max(0, Math.ceil(((logs.at(-1)?.completedAtMs ?? 0) + exercise.restSec * 1000 - nowMs) / 1000));
  const numericReps = Number(reps);
  const valid = Number.isInteger(numericReps) && numericReps >= 1 && numericReps <= 1000;
  const allLogged = logs.length >= exercise.sets;
  const timed = exercise.reps === undefined;
  const intervalStart = logs.length ? logs.at(-1)!.completedAtMs + exercise.restSec * 1000 : exercise.startedAtMs ?? nowMs;
  function stepReps(delta: number) {
    const base = Number.isFinite(numericReps) && numericReps >= 1 ? numericReps : (exercise.reps ?? 10);
    setReps(String(Math.max(1, Math.min(1000, Math.round(base + delta)))));
  }
  return <section className="gf-exercise-details gf-set-tracker" aria-label={`Sets for ${exercise.name}`}>
    <div className="gf-set-tracker-head">
      <strong className="gf-num">{logs.length} / {exercise.sets} {timed ? 'intervals' : 'sets'}</strong>
      <span className="gf-inline-tag gf-num">
        {timed ? `${Math.round(exercise.durationSec / 60)} min target` : `Target ${exercise.sets} × ${exercise.reps}`}
      </span>
    </div>
    {logs.length > 0 && (
      <div className="gf-set-chips gf-num">
        {logs.map((log, index) => (
          <span key={index} className="gf-set-chip">
            <CheckIcon size={12} />
            <span>{timed ? `Interval ${index + 1}: ${log.durationSec}s` : `Set ${index + 1}: ${log.reps}`}</span>
          </span>
        ))}
      </div>
    )}
    {!allLogged && (timed ? (
      <button type="button" className="gf-btn gf-btn--primary gf-btn--sm" disabled={!onLogInterval || nowMs - intervalStart < 1000}
        onClick={() => onLogInterval?.(exercise.id)}>
        <ClockIcon size={15} />
        <span>Record Interval ({Math.max(0, Math.floor((nowMs - intervalStart) / 1000))}s)</span>
      </button>
    ) : (
      <form className="gf-set-form" onSubmit={(event) => { event.preventDefault(); if (valid && restLeft === 0) onLogSet(exercise.id, numericReps); }}>
        <div className="gf-stepper" role="group" aria-label={`Reps for set ${logs.length + 1}`}>
          <button type="button" className="gf-stepper-btn" aria-label="Decrease reps" onClick={() => stepReps(-1)}>
            <MinusIcon size={14} />
          </button>
          <input
            type="number"
            aria-label={`Actual reps for set ${logs.length + 1}`}
            min={1}
            max={1000}
            step={1}
            value={reps}
            aria-invalid={!valid}
            onChange={(event) => setReps(event.target.value)}
          />
          <button type="button" className="gf-stepper-btn" aria-label="Increase reps" onClick={() => stepReps(1)}>
            <PlusIcon size={14} />
          </button>
        </div>
        <button type="submit" className="gf-btn gf-btn--primary gf-btn--sm" disabled={!valid || restLeft > 0}>
          {restLeft > 0 ? <ClockIcon size={14} /> : <CheckIcon size={14} />}
          <span>{restLeft > 0 ? `Rest ${restLeft}s` : 'Log Completed Set'}</span>
        </button>
      </form>
    ))}
    {allLogged && <p role="status" className="gf-machine-meta">All {timed ? 'intervals' : 'sets'} logged — tap Complete Exercise below.</p>}
  </section>;
}
