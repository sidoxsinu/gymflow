import { useEffect, useRef, useState } from 'react';
import { PROTOCOL_VERSION } from '../../shared/api.js';
import type { MachineStatus, PublicMachine, Snapshot } from '../../shared/api.js';
import type { PlanInput, WorkoutPlan } from '../../shared/domain.js';
import { demoConfig } from '../features/equipment/config.js';
import { workoutTemplates } from '../features/workout/catalog.js';
import {
  applyReroute,
  completeExercise,
  createPlan,
  logExerciseInterval,
  logExerciseSet,
  recommend,
  setExerciseLock,
  startExercise,
} from '../features/workout/planner.js';
import type { PlanResult } from '../features/workout/planner.js';
import { MemberView } from '../ui/MemberView.js';
import { BrandWordmark, StatusPill } from '../ui/components.js';
import { ToastStack, useToasts } from '../ui/feedback.js';
import { ChevronLeftIcon } from '../ui/icons.js';

function buildDemoMachines(statuses: Record<string, MachineStatus>): PublicMachine[] {
  const base = demoConfig().equipment;
  return base.map((eq) => {
    const status = statuses[eq.id] ?? 'available';
    return {
      id: eq.id,
      name: eq.name,
      category: eq.category,
      location: eq.location,
      status,
      conflict: false,
      source: 'camera',
      reason: status === 'occupied'
        ? 'Sample occupancy: 1 person detected in station zone'
        : status === 'available'
          ? 'Sample occupancy: station clear'
          : 'Sample occupancy: awaiting observation',
      lastObservedAgeMs: 350,
    };
  });
}

function buildInitialDemoPlan(): WorkoutPlan {
  const created = createPlan(
    { mode: 'gym', templateId: workoutTemplates[0]!.id, durationBudgetSec: 2700, lockedExerciseIds: [] },
    'demo-sandbox',
  );
  if (!created.ok) throw new Error(created.error);
  return created.plan;
}

export default function DemoSandboxRoute({ onNavigate }: { onNavigate: (path: string) => void }) {
  const [statuses, setStatuses] = useState<Record<string, MachineStatus>>({
    M001: 'occupied',
    M002: 'available',
    M003: 'available',
    M004: 'available',
  });
  const [revision, setRevision] = useState(1);
  const [plan, setPlan] = useState<WorkoutPlan | null>(buildInitialDemoPlan);
  const [history, setHistory] = useState<WorkoutPlan[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const sessionId = useRef('interactive-demo-session');
  const { toasts, pushToast, dismissToast } = useToasts();

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const machines = buildDemoMachines(statuses);
  const snapshot: Snapshot = {
    protocolVersion: PROTOCOL_VERSION,
    sessionId: sessionId.current,
    revision,
    serverTime: nowMs,
    producerAgeMs: 250,
    analyzerOnline: true,
    mode: 'simulated',
    machines,
  };
  const recommendation = plan ? recommend(plan, { snapshot, connection: 'live', nowMs }) : null;

  function setFloorPreset(next: Record<string, MachineStatus>, label?: string) {
    setStatuses(next);
    setRevision((r) => r + 1);
    setError(null);
    if (label) pushToast(label, 'info');
  }

  function toggleStation(id: string) {
    const nextStatus = statuses[id] === 'occupied' ? 'available' : 'occupied';
    const label = machines.find((item) => item.id === id)?.name ?? id;
    setStatuses((prev) => ({ ...prev, [id]: nextStatus }));
    setRevision((r) => r + 1);
    pushToast(`${label} marked ${nextStatus}`, nextStatus === 'occupied' ? 'info' : 'success');
  }

  function applyResult(res: PlanResult) {
    if (!res.ok) { setError(res.error); return; }
    setError(null);
    setPlan(res.plan);
    if (res.plan.exercises.every((ex) => ex.state === 'completed')) {
      setHistory((prev) => [res.plan, ...prev.filter((item) => item.id !== res.plan.id)]);
    }
  }

  function onCreatePlan(input: PlanInput) {
    applyResult(createPlan(input, 'demo-sandbox'));
  }

  return (
    <div className="gf-demo-page">
      <ToastStack toasts={toasts} onDismiss={dismissToast} />
      <header className="gf-subpage-header">
        <div className="gf-subpage-left">
          <button type="button" className="gf-btn gf-btn--secondary gf-btn--sm" onClick={() => onNavigate('/')}>
            <ChevronLeftIcon size={16} />
            <span>Home</span>
          </button>
          <BrandWordmark subtitle="Interactive Demo Sandbox" />
        </div>
        <nav className="gf-subpage-nav" aria-label="Demo navigation">
          <span className="gf-inline-tag">SAMPLE DATA · NO SETUP</span>
          <button type="button" className="gf-btn gf-btn--secondary gf-btn--sm" onClick={() => onNavigate('/owner')}>
            Owner Console
          </button>
          <button type="button" className="gf-btn gf-btn--primary gf-btn--sm" onClick={() => onNavigate('/workout')}>
            Live Member App
          </button>
        </nav>
      </header>

      <main className="gf-demo-layout">
        <section className="gf-card gf-demo-controls" aria-labelledby="gf-demo-sim-title">
          <div className="gf-card-head">
            <div>
              <span className="gf-eyebrow">STEP 1 · SIMULATE FLOOR OCCUPANCY</span>
              <h1 id="gf-demo-sim-title" style={{ fontSize: 22, marginTop: 4 }}>Interactive Demo Gym</h1>
              <p className="gf-card-sub">
                Toggle any machine below to watch the member workout automatically detect conflicts and suggest an available reroute.
              </p>
            </div>
          </div>

          <div className="gf-demo-presets">
            <button
              type="button"
              className="gf-btn gf-btn--secondary gf-btn--sm"
              onClick={() => setFloorPreset({ M001: 'occupied', M002: 'available', M003: 'available', M004: 'available' }, 'Bench press occupied — check Reroute Suggestion!')}
            >
              Busy Bench Press
            </button>
            <button
              type="button"
              className="gf-btn gf-btn--secondary gf-btn--sm"
              onClick={() => setFloorPreset({ M001: 'occupied', M002: 'occupied', M003: 'available', M004: 'available' }, 'Rush hour: 2 stations occupied')}
            >
              Rush Hour (2 Busy)
            </button>
            <button
              type="button"
              className="gf-btn gf-btn--secondary gf-btn--sm"
              onClick={() => setFloorPreset({ M001: 'available', M002: 'available', M003: 'available', M004: 'available' }, 'All stations free')}
            >
              All Stations Free
            </button>
          </div>

          <ul className="gf-demo-station-list">
            {machines.map((machine) => (
              <li key={machine.id} className="gf-demo-station-row">
                <div>
                  <strong>{machine.name}</strong>
                  <p className="gf-card-sub">{machine.id} · {machine.location || machine.category}</p>
                </div>
                <div className="gf-demo-station-actions">
                  <StatusPill status={machine.status} />
                  <button
                    type="button"
                    className="gf-btn gf-btn--secondary gf-btn--sm"
                    onClick={() => toggleStation(machine.id)}
                  >
                    {machine.status === 'occupied' ? 'Mark Free' : 'Mark Occupied'}
                  </button>
                </div>
              </li>
            ))}
          </ul>

          <div className="gf-demo-callout">
            <strong>Want to test a real webcam?</strong>
            <p className="gf-card-sub">
              Open <a href="/owner/cameras" onClick={(e) => { e.preventDefault(); onNavigate('/owner/cameras'); }}>Owner Cameras</a> over HTTPS to run live COCO-SSD person detection on your device.
            </p>
          </div>
        </section>

        <section className="gf-demo-phone-wrap" aria-label="Interactive member preview">
          <MemberView
            gymName="GymFlow Interactive Demo"
            preferredMode="gym"
            connection="live"
            mode="simulated"
            machines={machines}
            plan={plan}
            history={history}
            templates={workoutTemplates}
            recommendation={recommendation}
            error={error}
            nowMs={nowMs}
            onCreatePlan={onCreatePlan}
            onClearPlan={() => setPlan(buildInitialDemoPlan())}
            onApplyReroute={(proposalId) => {
              if (!plan || !recommendation || recommendation.id !== proposalId) return;
              applyResult(applyReroute(plan, recommendation, { snapshot, connection: 'live', nowMs }));
            }}
            onStart={(exerciseId) => {
              if (!plan) return;
              applyResult(startExercise(plan, exerciseId, { snapshot, connection: 'live', nowMs }));
            }}
            onComplete={(exerciseId) => {
              if (!plan) return;
              applyResult(completeExercise(plan, exerciseId, nowMs));
            }}
            onLogSet={(exerciseId, reps) => {
              if (!plan) return;
              applyResult(logExerciseSet(plan, exerciseId, reps, nowMs));
            }}
            onLogInterval={(exerciseId) => {
              if (!plan) return;
              applyResult(logExerciseInterval(plan, exerciseId, nowMs));
            }}
            onLock={(exerciseId, locked) => {
              if (!plan) return;
              applyResult(setExerciseLock(plan, exerciseId, locked));
            }}
          />
        </section>
      </main>
    </div>
  );
}
