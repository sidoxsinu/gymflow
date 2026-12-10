import { useState } from 'react';
import { machine } from '../../../shared/test-fixtures.js';
import type { MachineStatus, Mode, PublicMachine } from '../../../shared/api.js';
import type {
  EquipmentEvent,
  ObservedUtilization,
  PlanInput,
  RerouteProposal,
  WorkoutPlan,
  WorkoutTemplate,
} from '../../../shared/domain.js';
import type { CameraViewModel, ConnectionState, MemberViewProps, OwnerViewProps } from '../../../shared/views.js';
import { MemberView } from '../MemberView.js';
import { OwnerView } from '../OwnerView.js';

type ScenarioId = 'active' | 'blocked' | 'empty';
type ViewTarget = 'owner' | 'member' | 'both';

interface ScenarioState {
  connection: ConnectionState;
  mode: Mode;
  machines: PublicMachine[];
  cameras: CameraViewModel[];
  utilization: ObservedUtilization[];
  events: EquipmentEvent[];
  plan: WorkoutPlan | null;
  error: string | null;
}

const PREVIEW_TEMPLATES: WorkoutTemplate[] = [
  {
    id: 'upper-body',
    name: 'Upper Body',
    exercises: [
      {
        id: 'chest-press',
        name: 'Chest Press',
        originalIndex: 0,
        eligibleEquipmentIds: ['M001'],
        durationSec: 300,
        sets: 3,
        reps: 10,
        restSec: 45,
        prerequisites: [],
        locked: false,
        state: 'pending',
        approvedAlternativeIds: [],
      },
      {
        id: 'lat-pulldown',
        name: 'Lat Pulldown',
        originalIndex: 1,
        eligibleEquipmentIds: ['M005'],
        durationSec: 300,
        sets: 3,
        reps: 12,
        restSec: 45,
        prerequisites: [],
        locked: false,
        state: 'pending',
        approvedAlternativeIds: [],
      },
      {
        id: 'bench-press',
        name: 'Bench Press',
        originalIndex: 2,
        eligibleEquipmentIds: ['M001'],
        durationSec: 300,
        sets: 3,
        reps: 10,
        restSec: 45,
        prerequisites: [],
        locked: false,
        state: 'pending',
        approvedAlternativeIds: [],
      },
      {
        id: 'cable-row',
        name: 'Cable Row',
        originalIndex: 3,
        eligibleEquipmentIds: ['M003'],
        durationSec: 300,
        sets: 3,
        reps: 12,
        restSec: 45,
        prerequisites: [],
        locked: false,
        state: 'pending',
        approvedAlternativeIds: [],
      },
      {
        id: 'shoulder-press',
        name: 'Dumbbell Shoulder Press',
        originalIndex: 4,
        eligibleEquipmentIds: ['M004'],
        durationSec: 300,
        sets: 3,
        reps: 10,
        restSec: 45,
        prerequisites: [],
        locked: false,
        state: 'pending',
        approvedAlternativeIds: [],
      },
    ],
  },
  {
    id: 'full-body',
    name: 'Full Body',
    exercises: [
      {
        id: 'bench',
        name: 'Bench Press',
        originalIndex: 0,
        eligibleEquipmentIds: ['M001'],
        durationSec: 300,
        sets: 3,
        reps: 10,
        restSec: 45,
        prerequisites: [],
        locked: false,
        state: 'pending',
        approvedAlternativeIds: [],
      },
      {
        id: 'row',
        name: 'Cable Row',
        originalIndex: 1,
        eligibleEquipmentIds: ['M003'],
        durationSec: 300,
        sets: 3,
        reps: 12,
        restSec: 45,
        prerequisites: [],
        locked: false,
        state: 'pending',
        approvedAlternativeIds: [],
      },
      {
        id: 'leg',
        name: 'Leg Press',
        originalIndex: 2,
        eligibleEquipmentIds: ['M002'],
        durationSec: 360,
        sets: 3,
        reps: 10,
        restSec: 45,
        prerequisites: [],
        locked: false,
        state: 'pending',
        approvedAlternativeIds: [],
      },
    ],
  },
];

function SyntheticCameraPreview({
  label,
  zones,
  personBoxes,
}: {
  label: string;
  zones: { id: string; x: number; y: number; w: number; h: number; occupied: boolean }[];
  personBoxes: { x: number; y: number; w: number; h: number }[];
}) {
  return (
    <div style={{ position: 'relative', width: '100%', aspectRatio: '16 / 9', background: '#1e1f1c' }}>
      <svg viewBox="0 0 1 1" preserveAspectRatio="none" style={{ width: '100%', height: '100%', display: 'block' }} aria-label={`${label} synthetic preview`}>
        <rect x="0" y="0" width="1" height="1" fill="#1e1f1c" />
        {zones.map((z) => (
          <g key={z.id}>
            <rect
              x={z.x}
              y={z.y}
              width={z.w}
              height={z.h}
              fill={z.occupied ? 'rgba(198, 59, 48, 0.18)' : 'rgba(212, 241, 155, 0.14)'}
              stroke={z.occupied ? '#e06d62' : '#d4f19b'}
              strokeWidth="0.006"
            />
            <text
              x={z.x + 0.018}
              y={z.y + 0.024}
              fontSize="0.036"
              fontWeight="600"
              dominantBaseline="hanging"
              fill="#ffffff"
            >
              {z.id}
            </text>
          </g>
        ))}
        {personBoxes.map((b, i) => (
          <rect
            key={i}
            x={b.x}
            y={b.y}
            width={b.w}
            height={b.h}
            fill="none"
            stroke="#ffffff"
            strokeWidth="0.005"
            strokeDasharray="0.015"
          />
        ))}
        <text x="0.025" y="0.94" fontSize="0.036" fill="#a8a8a2">
          SYNTHETIC PREVIEW SLOT (no real video)
        </text>
      </svg>
    </div>
  );
}

function buildScenario(scenario: ScenarioId, nowMs: number): ScenarioState {
  if (scenario === 'empty') {
    return {
      connection: 'offline' as ConnectionState,
      mode: 'simulated' as const,
      machines: [] as PublicMachine[],
      cameras: [] as CameraViewModel[],
      utilization: [] as ObservedUtilization[],
      events: [] as EquipmentEvent[],
      plan: null as WorkoutPlan | null,
      error: null as string | null,
    };
  }

  if (scenario === 'blocked') {
    const machines: PublicMachine[] = [
      machine({
        id: 'M001',
        name: 'Bench Press',
        location: 'Strength Zone',
        status: 'unknown',
        conflict: true,
        reason: 'Conflicting observations between C1 and C2; status held Unknown.',
        source: 'mixed',
        lastObservedAgeMs: 1200,
      }),
      machine({
        id: 'M002',
        name: 'Leg Press',
        location: 'Strength Zone',
        status: 'unknown',
        conflict: false,
        reason: 'Evidence expired; awaiting fresh observation.',
        source: 'none',
        lastObservedAgeMs: null,
      }),
      machine({
        id: 'M003',
        name: 'Cable Row',
        location: 'Cable Bay',
        status: 'unknown',
        conflict: false,
        reason: 'Analyzer connection stale.',
        source: 'camera',
        lastObservedAgeMs: 6500,
      }),
    ];
    return {
      connection: 'stale' as ConnectionState,
      mode: 'mixed-demo' as const,
      machines,
      cameras: [
        {
          id: 'C1',
          name: 'Strength View',
          mode: 'recorded' as const,
          health: 'degraded' as const,
          zoneIds: ['Z1'],
          lastFrameAgeMs: 6500,
          inferenceFps: 1.4,
          error: 'View flagged obstructed; observations paused.',
          preview: (
            <SyntheticCameraPreview
              label="Strength View"
              zones={[{ id: 'M001 Bench Press', x: 0.1, y: 0.2, w: 0.35, h: 0.6, occupied: true }]}
              personBoxes={[]}
            />
          ),
        },
      ],
      utilization: [
        {
          equipmentId: 'M001',
          mode: 'mixed-demo' as const,
          knownSeconds: 20,
          occupiedSeconds: 16,
          unknownSeconds: 40,
          utilization: 0.8,
          coverage: 0.33,
        },
      ],
      events: [
        {
          id: 'ev-1',
          equipmentId: 'M001',
          previous: 'occupied' as MachineStatus,
          status: 'unknown' as MachineStatus,
          atMs: nowMs - 12_000,
          reason: 'Conflicting camera evidence',
          mode: 'mixed-demo' as const,
        },
      ],
      plan: {
        version: 1 as const,
        id: 'preview-blocked',
        name: 'Full Body',
        mode: 'gym' as const,
        revision: 1,
        durationBudgetSec: 2700,
        startedAtMs: nowMs - 420_000,
        exercises: PREVIEW_TEMPLATES[1]!.exercises.map((ex, i) =>
          i === 0 ? { ...ex, state: 'in-progress' as const, startedAtMs: nowMs - 120_000 } : ex,
        ),
      },
      error: 'Analyzer heartbeat is stale. Live recommendations are paused.',
    };
  }

  // Active scenario matching approved design structure with truthful fixtures
  const machines: PublicMachine[] = [
    machine({
      id: 'M001',
      name: 'Bench Press',
      location: 'Strength Zone',
      status: 'occupied',
      conflict: false,
      reason: 'Person present inside Z1 and Z4 for 18s.',
      source: 'camera',
      lastObservedAgeMs: 700,
    }),
    machine({
      id: 'M005',
      name: 'Lat Pulldown',
      location: 'Strength Zone',
      status: 'available',
      conflict: false,
      reason: 'Zone empty for 22s.',
      source: 'camera',
      lastObservedAgeMs: 800,
    }),
    machine({
      id: 'M003',
      name: 'Cable Row',
      location: 'Cable Bay',
      status: 'available',
      conflict: false,
      reason: 'Zone empty for 45s.',
      source: 'camera',
      lastObservedAgeMs: 600,
    }),
    machine({
      id: 'M002',
      name: 'Leg Press',
      location: 'Lower Bay',
      status: 'occupied',
      conflict: false,
      reason: 'Person detected inside Z2.',
      source: 'camera',
      lastObservedAgeMs: 900,
    }),
    machine({
      id: 'M004',
      name: 'Dumbbell Shoulder Press',
      location: 'Blind spot',
      status: 'unknown',
      conflict: false,
      reason: 'No mapped camera zone covering M004.',
      source: 'none',
      lastObservedAgeMs: null,
    }),
  ];

  const baseUpper = PREVIEW_TEMPLATES[0]!.exercises;
  const plan: WorkoutPlan = {
    version: 1,
    id: 'preview-active',
    name: 'Upper Body',
    mode: 'gym',
    revision: 2,
    durationBudgetSec: 2700,
    startedAtMs: nowMs - 1_020_000,
    exercises: baseUpper.map((ex, idx) => {
      if (idx === 0) {
        return {
          ...ex,
          state: 'completed',
          startedAtMs: nowMs - 1_020_000,
          completedAtMs: nowMs - 700_000,
        };
      }
      if (idx === 1) {
        return {
          ...ex,
          state: 'completed',
          startedAtMs: nowMs - 650_000,
          completedAtMs: nowMs - 300_000,
        };
      }
      return { ...ex, state: 'pending' };
    }),
  };

  return {
    connection: 'live' as ConnectionState,
    mode: 'simulated' as const,
    machines,
    cameras: [
      {
        id: 'C1',
        name: 'Strength Zone',
        mode: 'simulated' as const,
        health: 'online' as const,
        zoneIds: ['Z1', 'Z2', 'Z5'],
        lastFrameAgeMs: 420,
        inferenceFps: 4.8,
        error: null,
        preview: (
          <SyntheticCameraPreview
            label="Strength Zone"
            zones={[
              { id: 'M001 Bench Press', x: 0.06, y: 0.18, w: 0.36, h: 0.66, occupied: true },
              { id: 'M005 Lat Pulldown', x: 0.54, y: 0.18, w: 0.36, h: 0.66, occupied: false },
            ]}
            personBoxes={[{ x: 0.14, y: 0.3, w: 0.18, h: 0.48 }]}
          />
        ),
      },
      {
        id: 'C2',
        name: 'Cable & Lower Bay',
        mode: 'simulated' as const,
        health: 'online' as const,
        zoneIds: ['Z3', 'Z4'],
        lastFrameAgeMs: 510,
        inferenceFps: 4.5,
        error: null,
        preview: (
          <SyntheticCameraPreview
            label="Cable & Lower Bay"
            zones={[
              { id: 'M003 Cable Row', x: 0.08, y: 0.2, w: 0.36, h: 0.62, occupied: false },
              { id: 'M002 Leg Press', x: 0.54, y: 0.2, w: 0.38, h: 0.62, occupied: true },
            ]}
            personBoxes={[{ x: 0.62, y: 0.3, w: 0.2, h: 0.46 }]}
          />
        ),
      },
    ],
    utilization: [
      {
        equipmentId: 'M001',
        mode: 'simulated' as const,
        knownSeconds: 180,
        occupiedSeconds: 144,
        unknownSeconds: 10,
        utilization: 0.8,
        coverage: 0.95,
      },
      {
        equipmentId: 'M002',
        mode: 'simulated' as const,
        knownSeconds: 180,
        occupiedSeconds: 120,
        unknownSeconds: 12,
        utilization: 0.67,
        coverage: 0.94,
      },
      {
        equipmentId: 'M003',
        mode: 'simulated' as const,
        knownSeconds: 180,
        occupiedSeconds: 45,
        unknownSeconds: 8,
        utilization: 0.25,
        coverage: 0.96,
      },
      {
        equipmentId: 'M005',
        mode: 'simulated' as const,
        knownSeconds: 180,
        occupiedSeconds: 72,
        unknownSeconds: 15,
        utilization: 0.4,
        coverage: 0.92,
      },
      {
        equipmentId: 'M004',
        mode: 'simulated' as const,
        knownSeconds: 0,
        occupiedSeconds: 0,
        unknownSeconds: 190,
        utilization: null,
        coverage: 0,
      },
    ],
    events: [
      {
        id: 'ev-3',
        equipmentId: 'M001',
        previous: 'available' as MachineStatus,
        status: 'occupied' as MachineStatus,
        atMs: nowMs - 22_000,
        reason: 'Person present for 3s entry hold',
        mode: 'simulated' as const,
      },
      {
        id: 'ev-2',
        equipmentId: 'M003',
        previous: 'occupied' as MachineStatus,
        status: 'available' as MachineStatus,
        atMs: nowMs - 65_000,
        reason: 'Zone clear for 10s exit hold',
        mode: 'simulated' as const,
      },
    ],
    plan,
    error: null,
  };
}

function derivePreviewProposal(
  plan: WorkoutPlan | null,
  machines: PublicMachine[],
  connection: ConnectionState,
): RerouteProposal | null {
  if (!plan) return null;
  const pending = plan.exercises.filter((e) => e.state === 'pending');
  const current = plan.exercises.find((e) => e.state === 'in-progress');
  if (pending.length === 0 && !current) return null;

  const isAvail = (eqIds: string[]) =>
    connection === 'live' &&
    eqIds.some((id) => machines.some((m) => m.id === id && m.status === 'available'));

  const oldRemainingOrder = pending.map((e) => e.id);
  const unlocked = pending.filter((e) => !e.locked);
  const reorderedPending = [...pending];
  if (connection === 'live' && pending[0] && !pending[0].locked && !isAvail(pending[0].eligibleEquipmentIds)) {
    const readyAlt = unlocked.find((e) => isAvail(e.eligibleEquipmentIds));
    if (readyAlt) {
      const rest = reorderedPending.filter((e) => e.id !== readyAlt.id);
      reorderedPending.splice(0, reorderedPending.length, readyAlt, ...rest);
    }
  }
  const newRemainingOrder = reorderedPending.map((e) => e.id);
  const firstCandidate = reorderedPending[0] ?? null;
  const changed = oldRemainingOrder.some((id, idx) => id !== newRemainingOrder[idx]);

  if (current) {
    return {
      id: `prop-${plan.revision}`,
      planId: plan.id,
      planRevision: plan.revision,
      snapshotSessionId: 'preview-session',
      snapshotRevision: 1,
      oldRemainingOrder,
      newRemainingOrder,
      reason: changed
        ? `Finish ${current.name}; your current exercise stays in place. Apply Change to move ${firstCandidate?.name ?? 'the next ready exercise'} ahead.`
        : `Finish ${current.name}; your current exercise stays in place.`,
      nextExerciseId: null,
      equipmentId: null,
      blocked: true,
      timeBudgetWarning: null,
    };
  }

  if (connection !== 'live') {
    return {
      id: `prop-${plan.revision}`,
      planId: plan.id,
      planRevision: plan.revision,
      snapshotSessionId: 'preview-session',
      snapshotRevision: 1,
      oldRemainingOrder,
      newRemainingOrder: oldRemainingOrder,
      reason: 'Live equipment status is stale or offline. Wait for reconnection.',
      nextExerciseId: null,
      equipmentId: null,
      blocked: true,
      timeBudgetWarning: null,
    };
  }

  if (changed && firstCandidate) {
    return {
      id: `prop-${plan.revision}`,
      planId: plan.id,
      planRevision: plan.revision,
      snapshotSessionId: 'preview-session',
      snapshotRevision: 1,
      oldRemainingOrder,
      newRemainingOrder,
      reason: `Do ${firstCandidate.name} next and return to ${pending[0]?.name ?? 'earlier exercise'} later.`,
      nextExerciseId: firstCandidate.id,
      equipmentId: firstCandidate.eligibleEquipmentIds[0] ?? null,
      blocked: false,
      timeBudgetWarning: null,
    };
  }

  const ready = firstCandidate ? isAvail(firstCandidate.eligibleEquipmentIds) : false;
  return {
    id: `prop-${plan.revision}`,
    planId: plan.id,
    planRevision: plan.revision,
    snapshotSessionId: 'preview-session',
    snapshotRevision: 1,
    oldRemainingOrder,
    newRemainingOrder,
    reason: ready
      ? `${firstCandidate?.name} is confirmed available.`
      : 'No confirmed available eligible exercise. Wait or verify equipment.',
    nextExerciseId: ready ? firstCandidate?.id ?? null : null,
    equipmentId: ready ? firstCandidate?.eligibleEquipmentIds[0] ?? null : null,
    blocked: !ready,
    timeBudgetWarning: null,
  };
}

/** Dev-only visual harness. No network writes, tokens, real media, or production route. */
export default function Preview() {
  const params = new URLSearchParams(window.location.search);
  const initialView = (params.get('view') as ViewTarget | null) ?? 'both';
  const initialScenario = (params.get('scenario') as ScenarioId | null) ?? 'active';
  const hideChrome = params.get('chrome') === '0';

  const [nowMs] = useState(() => Date.now());
  const [view, setView] = useState<ViewTarget>(initialView);
  const [scenario, setScenario] = useState<ScenarioId>(initialScenario);
  const [action, setAction] = useState('No action invoked');
  const [state, setState] = useState(() => buildScenario(initialScenario, nowMs));

  function switchScenario(next: ScenarioId) {
    setScenario(next);
    setState(buildScenario(next, Date.now()));
    setAction(`Loaded scenario: ${next}`);
  }

  const recommendation = derivePreviewProposal(state.plan, state.machines, state.connection);

  const ownerProps: OwnerViewProps = {
    gymName: 'Downtown Branch (Preview)',
    mode: state.mode,
    connection: state.connection,
    machines: state.machines,
    cameras: state.cameras,
    utilization: state.utilization,
    events: state.events,
    setup: (
      <div className="gf-owner-setup">
        <div className="gf-setup-heading">
          <h2>Analyzer setup (Preview Slot)</h2>
          <span className="gf-machine-meta">Core provides live controls here</span>
        </div>
      </div>
    ),
    error: state.error,
    onAddCamera: () => setAction('onAddCamera()'),
    onRemoveCamera: (id) => {
      setState((prev) => ({
        ...prev,
        cameras: prev.cameras.filter((c) => c.id !== id),
      }));
      setAction(`onRemoveCamera(${id})`);
    },
    onEditZones: (id) => setAction(`onEditZones(${id})`),
    onSelectEquipment: (id) => setAction(`onSelectEquipment(${id})`),
    onManualReport: (id, status) => {
      setState((prev) => ({
        ...prev,
        machines: prev.machines.map((m) =>
          m.id === id
            ? {
                ...m,
                status,
                conflict: false,
                source: 'manual',
                lastObservedAgeMs: 0,
                reason: `Manual preview report: ${status}`,
              }
            : m,
        ),
      }));
      setAction(`onManualReport(${id}, ${status})`);
    },
    onReset: () => switchScenario(scenario),
  };

  const memberProps: MemberViewProps = {
    gymName: 'Downtown Branch (Preview)',
    connection: state.connection,
    mode: state.mode,
    machines: state.machines,
    plan: state.plan,
    templates: PREVIEW_TEMPLATES,
    recommendation,
    error: state.error,
    nowMs: Date.now(),
    onCreatePlan: (input: PlanInput) => {
      if (input.mode === 'home') {
        setState((prev) => ({
          ...prev,
          error: 'Home workouts are not enabled yet. Choose Gym.',
        }));
        setAction('onCreatePlan(home) -> honest P1 error');
        return;
      }
      const tpl = PREVIEW_TEMPLATES.find((t) => t.id === input.templateId) ?? PREVIEW_TEMPLATES[0]!;
      const newPlan: WorkoutPlan = {
        version: 1,
        id: `preview-${Date.now()}`,
        name: tpl.name,
        mode: 'gym',
        revision: 0,
        durationBudgetSec: input.durationBudgetSec,
        exercises: tpl.exercises.map((ex) => ({
          ...ex,
          locked: input.lockedExerciseIds.includes(ex.id),
          state: 'pending',
        })),
      };
      setState((prev) => ({ ...prev, plan: newPlan, error: null }));
      setAction(`onCreatePlan(${input.templateId}, ${input.durationBudgetSec}s)`);
    },
    onApplyReroute: (proposalId) => {
      if (!recommendation || recommendation.id !== proposalId) return;
      setState((prev) => {
        if (!prev.plan) return prev;
        const byId = new Map(prev.plan.exercises.map((e) => [e.id, e]));
        let idx = 0;
        const exercises = prev.plan.exercises.map((e) =>
          e.state !== 'pending' ? e : byId.get(recommendation.newRemainingOrder[idx++]!)!,
        );
        return {
          ...prev,
          plan: { ...prev.plan, revision: prev.plan.revision + 1, exercises },
        };
      });
      setAction(`onApplyReroute(${proposalId})`);
    },
    onStart: (exerciseId) => {
      const t = Date.now();
      setState((prev) => {
        if (!prev.plan) return prev;
        return {
          ...prev,
          plan: {
            ...prev.plan,
            startedAtMs: prev.plan.startedAtMs ?? t,
            revision: prev.plan.revision + 1,
            exercises: prev.plan.exercises.map((e) =>
              e.id === exerciseId ? { ...e, state: 'in-progress', startedAtMs: t } : e,
            ),
          },
        };
      });
      setAction(`onStart(${exerciseId})`);
    },
    onComplete: (exerciseId) => {
      const t = Date.now();
      setState((prev) => {
        if (!prev.plan) return prev;
        return {
          ...prev,
          plan: {
            ...prev.plan,
            revision: prev.plan.revision + 1,
            exercises: prev.plan.exercises.map((e) =>
              e.id === exerciseId ? { ...e, state: 'completed', completedAtMs: t } : e,
            ),
          },
        };
      });
      setAction(`onComplete(${exerciseId})`);
    },
    onLock: (exerciseId, locked) => {
      setState((prev) => {
        if (!prev.plan) return prev;
        return {
          ...prev,
          plan: {
            ...prev.plan,
            revision: prev.plan.revision + 1,
            exercises: prev.plan.exercises.map((e) =>
              e.id === exerciseId ? { ...e, locked } : e,
            ),
          },
        };
      });
      setAction(`onLock(${exerciseId}, ${locked})`);
    },
  };

  return (
    <div className="gf-preview">
      {!hideChrome && (
        <>
          <div className="gf-preview-bar">
            <strong>DEV-ONLY SYNTHETIC PREVIEW · No live analyzer or relay network</strong>
            <div className="gf-preview-controls">
              {(['owner', 'member', 'both'] as const).map((target) => (
                <button
                  key={target}
                  type="button"
                  className={`gf-preview-chip ${view === target ? 'is-active' : ''}`}
                  onClick={() => setView(target)}
                >
                  {target === 'owner' ? 'Owner Desktop' : target === 'member' ? 'Member Mobile' : 'Both'}
                </button>
              ))}
              {(['active', 'blocked', 'empty'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  className={`gf-preview-chip ${scenario === s ? 'is-active' : ''}`}
                  onClick={() => switchScenario(s)}
                >
                  Scenario: {s}
                </button>
              ))}
            </div>
          </div>
          <div className="gf-preview-log" role="status">
            Last callback: <code>{action}</code>
          </div>
        </>
      )}

      {view === 'owner' && <OwnerView {...ownerProps} />}
      {view === 'member' && <MemberView {...memberProps} />}
      {view === 'both' && (
        <div className="gf-preview-split">
          <OwnerView {...ownerProps} />
          <MemberView {...memberProps} />
        </div>
      )}
    </div>
  );
}
