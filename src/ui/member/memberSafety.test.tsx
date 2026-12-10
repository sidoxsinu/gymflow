import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { WorkoutPlan, RerouteProposal } from '../../../shared/domain.js';
import { machine } from '../../../shared/test-fixtures.js';
import { MemberPlanTab } from './MemberPlanTab.js';
import { MemberWorkoutTab } from './MemberWorkoutTab.js';
import { MemberHomeTab } from './MemberHomeTab.js';
import { elapsedWorkoutSeconds } from './workoutTiming.js';
import { homeWorkoutTemplates } from '../../features/home/home.js';
import { createPlan, recommend } from '../../features/workout/planner.js';

function plan(): WorkoutPlan {
  return { version: 1, id: 'ui-plan', name: 'Test workout', mode: 'gym', revision: 1, durationBudgetSec: 1800,
    exercises: ['bench', 'row', 'leg'].map((id, index) => ({ id, name: id, originalIndex: index,
      eligibleEquipmentIds: [`M00${index + 1}`], durationSec: 300, sets: 3, reps: 10, restSec: 45,
      prerequisites: [], locked: false, state: 'pending', approvedAlternativeIds: [] })) };
}
function proposal(): RerouteProposal {
  return { id: 'suggestion', planId: 'ui-plan', planRevision: 1, snapshotSessionId: 'test', snapshotRevision: 1,
    oldRemainingOrder: ['row', 'leg'], newRemainingOrder: ['leg', 'row'], reason: 'Pending order changed',
    nextExerciseId: null, equipmentId: null, blocked: true, timeBudgetWarning: null };
}
const noop = () => undefined;
function workoutMarkup(value: WorkoutPlan, recommendation: RerouteProposal | null, nowMs = 2000) {
  return renderToStaticMarkup(<MemberWorkoutTab plan={value} machines={[machine({ source: 'manual' })]}
    connection="live" recommendation={recommendation} nowMs={nowMs}
    onApplyReroute={noop} onStart={noop} onComplete={noop} onLock={noop} onOpenPlan={noop} />);
}
function applyButton(html: string): string {
  return html.match(/<button[^>]*gf-reroute-apply[^>]*>/)?.[0] ?? '';
}

describe('member integration action safety', () => {
  it('offers Home and labels plan creation without claiming to start', () => {
    const html = renderToStaticMarkup(<MemberPlanTab templates={[{ id: 'full-body', name: 'Full body', exercises: plan().exercises }]}
      machines={[]} currentPlan={null} connection="live" mode="live" onCreatePlan={noop} onPlanCreated={noop} />);
    expect(html).toContain('<span>Home</span>');
    expect(html).not.toContain('Home · unavailable');
    expect(html).toContain('Create Plan');
    expect(html).not.toContain('Generate &amp; Start');
    expect(html).not.toContain('Home Inventory');
  });
  it('shows functional Home setup and offline actions without gym camera labels', () => {
    const homeSetup = { inventory: ['bodyweight', 'mat'] as ('bodyweight' | 'mat')[], space: 'mat' as const };
    const result = createPlan({ mode: 'home', templateId: 'home-full-body', durationBudgetSec: 900,
      lockedExerciseIds: [], homeInventory: homeSetup.inventory, homeSpace: homeSetup.space }, 'home-ui');
    if (!result.ok) throw new Error(result.error);
    const value = result.plan;
    const recommendation = recommend(value, { snapshot: null, connection: 'offline', nowMs: 2000, homeSetup });
    const workout = renderToStaticMarkup(<MemberWorkoutTab plan={value} machines={[]} homeSetup={homeSetup}
      connection="offline" recommendation={recommendation} nowMs={2000}
      onApplyReroute={noop} onStart={noop} onComplete={noop} onLock={noop} onOpenPlan={noop} />);
    expect(workout).toContain('Start Exercise');
    expect(workout).not.toMatch(/<button[^>]*disabled=""[^>]*><span>Start Exercise/);
    expect(workout).not.toContain('Paused (Offline)');
    expect(workout).not.toContain('Live recommendations paused');
    expect(workout).toContain('self-reported equipment');
    const home = renderToStaticMarkup(<MemberHomeTab machines={[]} plan={value} recommendation={recommendation}
      connection="offline" mode="recorded" nowMs={2000} onStart={noop} onOpenWorkout={noop} onOpenPlan={noop} />);
    expect(home).toContain('Start Bodyweight squats');
    expect(home).not.toContain('Live Equipment');
    expect(home).not.toContain('No live equipment status');
    const setup = renderToStaticMarkup(<MemberPlanTab templates={homeWorkoutTemplates} machines={[]} currentPlan={value}
      homeSetup={homeSetup} connection="offline" mode="recorded" onCreatePlan={noop} onPlanCreated={noop} />);
    expect(setup).toContain('Update Home Setup');
    expect(setup).toContain('Available home equipment');
    expect(setup).toContain('Available home space');
    expect(setup).not.toContain('Equipment Availability (Gym)');
  });
  it('disables applying a blocked recovery suggestion but permits pending-only changes during an active exercise', () => {
    const resting = plan(); resting.startedAtMs = 1000;
    resting.exercises[0] = { ...resting.exercises[0]!, state: 'completed', startedAtMs: 1000, completedAtMs: 2000 };
    expect(applyButton(workoutMarkup(resting, proposal()))).toContain('disabled=""');
    const active = plan(); active.startedAtMs = 1000;
    active.exercises[0] = { ...active.exercises[0]!, state: 'in-progress', startedAtMs: 1000 };
    expect(applyButton(workoutMarkup(active, proposal()))).not.toContain('disabled');
    expect(applyButton(workoutMarkup(active, proposal()))).toContain('gf-reroute-apply');
  });
  it('freezes completed elapsed duration at the final completion timestamp', () => {
    const completed = plan(); completed.startedAtMs = 1000;
    completed.exercises = completed.exercises.map((exercise, index) => ({ ...exercise, state: 'completed',
      startedAtMs: 1000 + index * 60_000, completedAtMs: 61_000 + index * 60_000 }));
    expect(elapsedWorkoutSeconds(completed, 200_000)).toBe(180);
    expect(elapsedWorkoutSeconds(completed, 3_600_000)).toBe(180);
    expect(workoutMarkup(completed, null, 3_600_000)).toContain('3 min');
    expect(workoutMarkup(completed, null, 3_600_000)).not.toContain('60 min');
  });
  it('labels manual evidence in member Home, Plan and Workout', () => {
    const machines = [machine({ source: 'manual' })];
    const home = renderToStaticMarkup(<MemberHomeTab machines={machines} plan={plan()} recommendation={null}
      connection="live" mode="live" nowMs={2000} onStart={noop} onOpenWorkout={noop} onOpenPlan={noop} />);
    const builder = renderToStaticMarkup(<MemberPlanTab templates={[{ id: 'full-body', name: 'Full body', exercises: plan().exercises }]}
      machines={machines} currentPlan={null} connection="live" mode="live" onCreatePlan={noop} onPlanCreated={noop} />);
    expect(home).toContain('Manual staff report');
    expect(builder).toContain('Manual staff report');
    expect(workoutMarkup(plan(), null)).toContain('Manual staff report');
  });
  it('hides Live Equipment for home-only users before a plan exists and suppresses duplicate rest alert', () => {
    const home = renderToStaticMarkup(<MemberHomeTab machines={[machine()]} plan={null} preferredMode="home" recommendation={null}
      connection="live" mode="live" nowMs={2000} onStart={noop} onOpenWorkout={noop} onOpenPlan={noop} />);
    expect(home).not.toContain('Live Equipment');
    expect(home).toContain('Set Up Home Workout');
    const resting = plan();
    resting.startedAtMs = 1000;
    resting.exercises[0] = { ...resting.exercises[0]!, state: 'completed', startedAtMs: 1000, completedAtMs: 2000 };
    const workout = workoutMarkup(resting, { ...proposal(), oldRemainingOrder: ['row', 'leg'], newRemainingOrder: ['row', 'leg'], reason: 'Rest for 45 more seconds' }, 5000);
    expect(workout).toContain('Recovery rest: 42s remaining');
    expect(workout).not.toContain('Waiting on equipment or rest');
    const resettable = renderToStaticMarkup(<MemberWorkoutTab plan={resting} machines={[machine({ source: 'manual' })]}
      connection="live" recommendation={null} nowMs={5000}
      onApplyReroute={noop} onStart={noop} onComplete={noop} onLock={noop} onClearPlan={noop} onOpenPlan={noop} />);
    expect(resettable).toContain('End / reset workout');
  });
});
