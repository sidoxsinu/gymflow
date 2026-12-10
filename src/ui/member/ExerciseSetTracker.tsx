import { useState } from 'react';
import type { Exercise } from '../../../shared/domain.js';

export function ExerciseSetTracker({ exercise, nowMs, onLogSet, onLogInterval }: {
  exercise: Exercise; nowMs: number; onLogSet: (exerciseId: string, reps: number) => void;
  onLogInterval?: (exerciseId: string) => void;
}) {
  const [reps, setReps] = useState(String(exercise.reps ?? 10));
  const logs = exercise.loggedSets ?? [];
  const restLeft = Math.max(0, Math.ceil(((logs.at(-1)?.completedAtMs ?? 0) + exercise.restSec * 1000 - nowMs) / 1000));
  const valid = Number.isInteger(Number(reps)) && Number(reps) >= 1 && Number(reps) <= 1000;
  const allLogged = logs.length >= exercise.sets;
  const timed = exercise.reps === undefined;
  const intervalStart = logs.length ? logs.at(-1)!.completedAtMs + exercise.restSec * 1000 : exercise.startedAtMs ?? nowMs;
  return <section className="gf-exercise-details" aria-label={`Sets for ${exercise.name}`}>
    <strong className="gf-num">{logs.length} / {exercise.sets} {timed ? 'intervals' : 'sets'} logged</strong>
    <p className="gf-machine-meta">{timed ? `Planned interval: ${Math.round(exercise.durationSec / 60)} minutes. Record the elapsed time you actually complete.` : `Planned: ${exercise.sets} × ${exercise.reps} reps. Record the repetitions you actually complete.`}</p>
    {logs.length > 0 && <p className="gf-num">{logs.map((log, index) => `${timed ? 'Interval' : 'Set'} ${index + 1}: ${log.durationSec !== undefined ? `${log.durationSec}s` : `${log.reps} reps`}`).join(' · ')}</p>}
    {!allLogged && (timed ? <button type="button" className="gf-btn gf-btn--primary gf-btn--sm" disabled={!onLogInterval || nowMs - intervalStart < 1000}
      onClick={() => onLogInterval?.(exercise.id)}>Record Interval ({Math.max(0, Math.floor((nowMs - intervalStart) / 1000))}s)</button> :
      <form className="gf-row-actions" onSubmit={(event) => { event.preventDefault(); if (valid && restLeft === 0) onLogSet(exercise.id, Number(reps)); }}>
        <label className="gf-custom-minutes"><span>Actual reps · set {logs.length + 1}</span><input type="number" min={1} max={1000} step={1}
          value={reps} aria-invalid={!valid} onChange={(event) => setReps(event.target.value)} /></label>
        <button type="submit" className="gf-btn gf-btn--primary gf-btn--sm" disabled={!valid || restLeft > 0}>{restLeft > 0 ? `Rest ${restLeft}s` : 'Log Completed Set'}</button>
      </form>)}
    {allLogged && <p role="status">All planned {timed ? 'intervals' : 'sets'} logged. Complete this exercise when ready.</p>}
  </section>;
}
