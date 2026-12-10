import type { WorkoutPlan } from '../../../shared/domain.js';
import { formatDurationSeconds } from '../format.js';
import { elapsedWorkoutSeconds } from './workoutTiming.js';

export function WorkoutHistory({ history }: { history: WorkoutPlan[] }) {
  const loggedSets = history.reduce((total, plan) => total + plan.exercises.reduce((sum, exercise) => sum + (exercise.loggedSets?.length ?? 0), 0), 0);
  const loggedReps = history.reduce((total, plan) => total + plan.exercises.reduce((sum, exercise) => sum + (exercise.loggedSets ?? []).reduce((reps, set) => reps + (set.reps ?? 0), 0), 0), 0);
  const intervalSeconds = history.reduce((total, plan) => total + plan.exercises.reduce((sum, exercise) => sum + (exercise.loggedSets ?? []).reduce((seconds, set) => seconds + (set.durationSec ?? 0), 0), 0), 0);
  return <section className="gf-m-card" aria-labelledby="gf-workout-history-title">
    <div className="gf-m-card-head"><div><h2 id="gf-workout-history-title">Workout History</h2><p className="gf-m-subtitle">Completed sessions saved on this browser. Only recorded sets count toward these totals.</p></div></div>
    {history.length === 0 ? <p className="gf-m-subtitle">Finish a workout to save your first session.</p> : <>
      <div className="gf-m-metrics-trio">
        <div className="gf-m-metric-box"><strong className="gf-num">{history.length}</strong><span>Sessions</span></div>
        <div className="gf-m-metric-box"><strong className="gf-num">{loggedSets}</strong><span>Logged sets</span></div>
        <div className="gf-m-metric-box"><strong className="gf-num">{loggedReps}</strong><span>Logged reps</span></div>
      </div>
      {intervalSeconds > 0 && <p className="gf-m-subtitle gf-num">Recorded intervals: {formatDurationSeconds(intervalSeconds)}</p>}
      <ul className="gf-m-completed-list">{history.map((plan) => {
        const finishedAt = Math.max(...plan.exercises.map((exercise) => exercise.completedAtMs ?? 0));
        const sets = plan.exercises.reduce((sum, exercise) => sum + (exercise.loggedSets?.length ?? 0), 0);
        return <li key={plan.id} className="gf-m-completed-row"><div className="gf-m-completed-info"><strong>{plan.name}</strong>
          <span>{new Date(finishedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} · {plan.mode === 'home' ? 'Home' : 'Gym'} · {plan.exercises.length} exercises</span>
          <span className="gf-num">{sets} logged sets · {formatDurationSeconds(elapsedWorkoutSeconds(plan, finishedAt))} elapsed</span>
        </div></li>;
      })}</ul>
    </>}
  </section>;
}
