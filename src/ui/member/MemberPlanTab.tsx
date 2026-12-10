import { useState } from 'react';
import type { PublicMachine } from '../../../shared/api.js';
import type {
  HomeEquipment,
  HomeSpace,
  PlanInput,
  WorkoutPlan,
  WorkoutTemplate,
} from '../../../shared/domain.js';
import type { ConnectionState } from '../../../shared/views.js';
import { formatDurationSeconds } from '../format.js';
import {
  AlertIcon,
  DumbbellIcon,
  EquipmentGlyph,
  HomeIcon,
  LayersIcon,
  LockIcon,
  UnlockIcon,
} from '../icons.js';
import { StatusPill } from '../components.js';

const BUDGET_PRESETS = [30, 45, 60] as const;
const HOME_EQUIPMENT_OPTIONS: { id: HomeEquipment; label: string }[] = [
  { id: 'bodyweight', label: 'Bodyweight' },
  { id: 'mat', label: 'Exercise mat' },
  { id: 'dumbbells', label: 'Dumbbells' },
  { id: 'resistance-band', label: 'Resistance band' },
];
const HOME_SPACE_OPTIONS: { id: HomeSpace; label: string }[] = [
  { id: 'standing', label: 'Standing only' },
  { id: 'mat', label: 'Mat space' },
  { id: 'large', label: 'Open floor' },
];

export function MemberPlanTab({
  templates,
  machines,
  currentPlan,
  connection,
  mode,
  onCreatePlan,
  onPlanCreated,
}: {
  templates: WorkoutTemplate[];
  machines: PublicMachine[];
  currentPlan: WorkoutPlan | null;
  connection: ConnectionState;
  mode: string;
  onCreatePlan: (input: PlanInput) => void;
  onPlanCreated: () => void;
}) {
  const [planMode, setPlanMode] = useState<'gym' | 'home'>('gym');
  const [budgetPreset, setBudgetPreset] = useState<number | 'custom'>(45);
  const [customMinutes, setCustomMinutes] = useState<number>(45);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(
    templates[0]?.id ?? '',
  );
  const [lockedIds, setLockedIds] = useState<string[]>([]);
  const [homeInventory, setHomeInventory] = useState<HomeEquipment[]>(['bodyweight', 'mat']);
  const [homeSpace, setHomeSpace] = useState<HomeSpace>('mat');

  const activeTemplate =
    templates.find((t) => t.id === selectedTemplateId) ?? templates[0] ?? null;

  const hasIncompleteActivePlan =
    currentPlan !== null &&
    currentPlan.exercises.some((e) => e.state !== 'pending') &&
    currentPlan.exercises.some((e) => e.state !== 'completed');

  const effectiveMinutes =
    budgetPreset === 'custom'
      ? Math.max(5, Math.min(240, Number.isFinite(customMinutes) ? customMinutes : 45))
      : budgetPreset;

  const machineStatusById = new Map(machines.map((m) => [m.id, m]));

  function toggleLock(exerciseId: string) {
    setLockedIds((prev) =>
      prev.includes(exerciseId)
        ? prev.filter((id) => id !== exerciseId)
        : [...prev, exerciseId],
    );
  }

  function toggleHomeItem(item: HomeEquipment) {
    setHomeInventory((prev) =>
      prev.includes(item) ? prev.filter((i) => i !== item) : [...prev, item],
    );
  }

  function handleGenerate() {
    if (!activeTemplate) return;
    const validLocks = lockedIds.filter((id) =>
      activeTemplate.exercises.some((ex) => ex.id === id),
    );
    onCreatePlan({
      templateId: activeTemplate.id,
      durationBudgetSec: effectiveMinutes * 60,
      mode: planMode,
      lockedExerciseIds: validLocks,
      ...(planMode === 'home' ? { homeInventory, homeSpace } : {}),
    });
    if (planMode === 'gym' && !hasIncompleteActivePlan) {
      onPlanCreated();
    }
  }

  return (
    <div className="gf-m-stack">
      <div className="gf-mode-toggle" role="group" aria-label="Workout environment">
        <button
          type="button"
          className={`gf-mode-pill ${planMode === 'gym' ? 'is-active' : ''}`}
          aria-pressed={planMode === 'gym'}
          onClick={() => setPlanMode('gym')}
        >
          <DumbbellIcon size={16} />
          <span>Gym</span>
        </button>
        <button
          type="button"
          className={`gf-mode-pill ${planMode === 'home' ? 'is-active' : ''}`}
          aria-pressed={planMode === 'home'}
          onClick={() => setPlanMode('home')}
        >
          <HomeIcon size={16} />
          <span>Home (P1)</span>
        </button>
      </div>

      {planMode === 'home' && (
        <div className="gf-warning-banner" role="status">
          <AlertIcon size={16} />
          <span>
            Home mode is P1 (no CCTV occupancy required). Gym mode is active for tonight&apos;s
            live demo.
          </span>
        </div>
      )}

      {hasIncompleteActivePlan && (
        <div className="gf-warning-banner" role="status">
          <AlertIcon size={16} />
          <span>
            An active workout is in progress. Complete it before replacing your current plan.
          </span>
        </div>
      )}

      <section className="gf-m-section" aria-labelledby="gf-budget-title">
        <h2 id="gf-budget-title">Time Budget</h2>
        <div className="gf-chip-row">
          {BUDGET_PRESETS.map((minutes) => (
            <button
              key={minutes}
              type="button"
              className={`gf-choice-chip gf-num ${
                budgetPreset === minutes ? 'is-selected' : ''
              }`}
              aria-pressed={budgetPreset === minutes}
              onClick={() => setBudgetPreset(minutes)}
            >
              {minutes} min
            </button>
          ))}
          <button
            type="button"
            className={`gf-choice-chip ${budgetPreset === 'custom' ? 'is-selected' : ''}`}
            aria-pressed={budgetPreset === 'custom'}
            onClick={() => setBudgetPreset('custom')}
          >
            Custom
          </button>
        </div>

        {budgetPreset === 'custom' && (
          <label className="gf-custom-minutes">
            <span>Custom minutes</span>
            <input
              type="number"
              min={5}
              max={240}
              step={5}
              value={customMinutes}
              onChange={(e) => setCustomMinutes(Number(e.target.value))}
            />
          </label>
        )}
      </section>

      {planMode === 'gym' ? (
        <section className="gf-m-section" aria-labelledby="gf-plan-equip-title">
          <div className="gf-m-section-head">
            <h2 id="gf-plan-equip-title">Equipment Availability (Gym)</h2>
            <span className="gf-inline-conn gf-inline-conn--inline">
              <span className={`gf-dot gf-dot--${connection}`} aria-hidden="true" />
              <span>{connection === 'live' ? mode.toUpperCase() : connection}</span>
            </span>
          </div>

          {machines.length === 0 ? (
            <p className="gf-m-subtitle">
              No equipment snapshot received yet. Plan generation remains available.
            </p>
          ) : (
            <div className="gf-avail-grid">
              {machines.map((machine) => (
                <div key={machine.id} className="gf-avail-tile">
                  <div className="gf-avail-top">
                    <EquipmentGlyph name={machine.name} size={18} />
                    <span className="gf-avail-name">{machine.name}</span>
                  </div>
                  <StatusPill status={machine.status} />
                </div>
              ))}
            </div>
          )}
        </section>
      ) : (
        <section className="gf-m-section" aria-labelledby="gf-home-inv-title">
          <h2 id="gf-home-inv-title">Home Inventory & Space</h2>
          <div className="gf-chip-row">
            {HOME_EQUIPMENT_OPTIONS.map((item) => {
              const selected = homeInventory.includes(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`gf-choice-chip ${selected ? 'is-selected' : ''}`}
                  aria-pressed={selected}
                  onClick={() => toggleHomeItem(item.id)}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
          <div className="gf-chip-row">
            {HOME_SPACE_OPTIONS.map((sp) => (
              <button
                key={sp.id}
                type="button"
                className={`gf-choice-chip ${homeSpace === sp.id ? 'is-selected' : ''}`}
                aria-pressed={homeSpace === sp.id}
                onClick={() => setHomeSpace(sp.id)}
              >
                {sp.label}
              </button>
            ))}
          </div>
        </section>
      )}

      <section className="gf-m-section" aria-labelledby="gf-templates-title">
        <h2 id="gf-templates-title">Curated Routine</h2>
        {templates.length === 0 ? (
          <div className="gf-m-card gf-m-empty">
            <p>No workout templates available from the routing controller yet.</p>
          </div>
        ) : (
          <div className="gf-template-tabs" role="group" aria-label="Workout templates">
            {templates.map((tpl) => {
              const totalSec = tpl.exercises.reduce((sum, ex) => sum + ex.durationSec, 0);
              const selected = activeTemplate?.id === tpl.id;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  className={`gf-template-chip ${selected ? 'is-selected' : ''}`}
                  aria-pressed={selected}
                  onClick={() => {
                    setSelectedTemplateId(tpl.id);
                    setLockedIds([]);
                  }}
                >
                  <strong>{tpl.name}</strong>
                  <span className="gf-num">
                    {tpl.exercises.length} exercises · ~{formatDurationSeconds(totalSec)}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {activeTemplate && (
        <section className="gf-m-section" aria-labelledby="gf-preview-title">
          <h2 id="gf-preview-title">Plan Preview</h2>
          <div className="gf-m-card gf-plan-preview">
            <div className="gf-plan-preview-head">
              <span className="gf-icon-badge" aria-hidden="true">
                <LayersIcon size={18} />
              </span>
              <div>
                <strong>{activeTemplate.name}</strong>
                <p className="gf-m-subtitle gf-num">
                  {activeTemplate.exercises.length} exercises · {effectiveMinutes} min budget
                </p>
              </div>
            </div>

            <ol className="gf-timeline">
              {activeTemplate.exercises.map((exercise) => {
                const locked = exercise.locked || lockedIds.includes(exercise.id);
                const linkedMachine = exercise.eligibleEquipmentIds
                  .map((id) => machineStatusById.get(id))
                  .find((m) => m !== undefined);
                const statusNote =
                  planMode === 'gym' && linkedMachine
                    ? linkedMachine.status === 'available'
                      ? 'Available'
                      : linkedMachine.status === 'occupied'
                        ? 'Occupied (may reorder)'
                        : 'Unknown'
                    : null;

                return (
                  <li key={exercise.id} className="gf-timeline-row">
                    <span className="gf-timeline-node" aria-hidden="true" />
                    <div className="gf-timeline-copy">
                      <span className="gf-timeline-name">{exercise.name}</span>
                      {statusNote && (
                        <span className="gf-machine-meta"> · {statusNote}</span>
                      )}
                    </div>
                    <button
                      type="button"
                      className={`gf-lock-mini ${locked ? 'is-locked' : ''}`}
                      aria-pressed={locked}
                      aria-label={`${locked ? 'Unlock' : 'Lock'} ${exercise.name} position`}
                      onClick={() => toggleLock(exercise.id)}
                    >
                      {locked ? <LockIcon size={14} /> : <UnlockIcon size={14} />}
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>
        </section>
      )}

      <button
        type="button"
        className="gf-btn gf-btn--primary gf-btn--full"
        disabled={!activeTemplate}
        onClick={handleGenerate}
      >
        Generate &amp; Start
      </button>
    </div>
  );
}
