import { useEffect, useRef, useState } from 'react';
import type { PublicMachine } from '../../../shared/api.js';
import type {
  PlanInput,
  HomeEquipment,
  HomeSpace,
  WorkoutPlan,
  WorkoutTemplate,
} from '../../../shared/domain.js';
import type { FitnessProfile } from '../../../shared/gym.js';
import type { MemberViewProps, ConnectionState } from '../../../shared/views.js';
import { formatDurationSeconds } from '../format.js';
import {
  AlertIcon,
  BoltIcon,
  ClockIcon,
  DumbbellIcon,
  EquipmentGlyph,
  HomeIcon,
  LayersIcon,
  LockIcon,
  PlayIcon,
  SlidersIcon,
  UnlockIcon,
} from '../icons.js';
import { StatusPill } from '../components.js';
import { StaggerGroup } from '../motion.js';
import { manualSourceLabel } from './equipmentSource.js';
import { defaultHomeSetup, homeExerciseBlock } from '../../features/home/home.js';
import type { HomeSetup } from '../../features/home/home.js';

const BUDGET_PRESETS = [30, 45, 60] as const;

export function MemberPlanTab({
  templates,
  profile,
  preferredMode,
  machines,
  currentPlan,
  connection,
  homeSetup,
  onCreatePlan,
  onClearPlan,
  aiGeneration,
  onGenerateAiPlan,
  onPreviewBudgetChange,
  onPlanCreated,
}: {
  templates: WorkoutTemplate[];
  profile?: FitnessProfile;
  preferredMode?: 'gym' | 'home';
  machines: PublicMachine[];
  currentPlan: WorkoutPlan | null;
  connection: ConnectionState;
  mode: string;
  homeSetup?: HomeSetup;
  onCreatePlan: (input: PlanInput) => void;
  onClearPlan?: () => void;
  aiGeneration?: MemberViewProps['aiGeneration'];
  onGenerateAiPlan?: MemberViewProps['onGenerateAiPlan'];
  onPreviewBudgetChange?: (durationBudgetSec: number) => void;
  onPlanCreated: () => void;
}) {
  const initialMinutes = Math.round((currentPlan?.durationBudgetSec ?? (profile?.timeBudgetMinutes ?? 45) * 60) / 60);
  const [budgetPreset, setBudgetPreset] = useState<number | 'custom'>(
    (BUDGET_PRESETS as readonly number[]).includes(initialMinutes) ? initialMinutes : 'custom',
  );
  const [customMinutes, setCustomMinutes] = useState(String(initialMinutes));
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(
    templates.find((template) => template.name === currentPlan?.name)?.id ?? templates[0]?.id ?? '',
  );
  const [planMode, setPlanMode] = useState<'gym' | 'home'>(currentPlan?.mode ?? preferredMode ?? 'gym');
  const [inventory, setInventory] = useState<HomeEquipment[]>(homeSetup?.inventory ?? defaultHomeSetup.inventory);
  const [space, setSpace] = useState<HomeSpace>(homeSetup?.space ?? defaultHomeSetup.space);
  const [lockedIds, setLockedIds] = useState<string[]>([]);
  const [aiPrompt, setAiPrompt] = useState('');
  const pendingPlanId = useRef<{ id: string | null; revision: number } | undefined>(undefined);

  useEffect(() => {
    if (pendingPlanId.current !== undefined && currentPlan && (currentPlan.id !== pendingPlanId.current.id || currentPlan.revision !== pendingPlanId.current.revision)) {
      pendingPlanId.current = undefined;
      onPlanCreated();
    }
  }, [currentPlan, onPlanCreated]);

  const modeTemplates = templates.filter((template) => template.exercises.some((exercise) => exercise.homeRequirements !== undefined) === (planMode === 'home'));
  const activeTemplate = modeTemplates.find((t) => t.id === selectedTemplateId) ?? modeTemplates[0] ?? null;
  const updatingHome = planMode === 'home' && currentPlan?.mode === 'home' && currentPlan.exercises.some((exercise) => exercise.state !== 'completed');
  const previewExercises = updatingHome ? currentPlan.exercises : activeTemplate?.exercises ?? [];
  const setup = { inventory, space };
  const eligibleCount = previewExercises.filter((exercise) => planMode === 'gym' || homeExerciseBlock(exercise, setup) === null).length;

  const hasIncompleteActivePlan =
    currentPlan !== null &&
    currentPlan.exercises.some((e) => e.state !== 'pending') &&
    currentPlan.exercises.some((e) => e.state !== 'completed');

  const effectiveMinutes =
    budgetPreset === 'custom' ? Number(customMinutes) : budgetPreset;
  const validBudget = Number.isInteger(effectiveMinutes) && effectiveMinutes >= 5 && effectiveMinutes <= 240;

  useEffect(() => {
    if (validBudget) onPreviewBudgetChange?.(effectiveMinutes * 60);
  }, [effectiveMinutes, validBudget, onPreviewBudgetChange]);

  const machineStatusById = new Map(machines.map((m) => [m.id, m]));

  function toggleLock(exerciseId: string) {
    setLockedIds((prev) =>
      prev.includes(exerciseId)
        ? prev.filter((id) => id !== exerciseId)
        : [...prev, exerciseId],
    );
  }

  function handleGenerate(withAi = false) {
    if (!activeTemplate || !validBudget || (hasIncompleteActivePlan && !updatingHome) || (!updatingHome && !eligibleCount)) return;
    const validLocks = lockedIds.filter((id) =>
      activeTemplate.exercises.some((ex) => ex.id === id),
    );
    pendingPlanId.current = { id: currentPlan?.id ?? null, revision: currentPlan?.revision ?? -1 };
    const input: PlanInput = {
      templateId: activeTemplate.id,
      durationBudgetSec: effectiveMinutes * 60,
      mode: planMode,
      ...(planMode === 'home' ? { homeInventory: inventory, homeSpace: space } : {}),
      ...(withAi && aiPrompt.trim() ? { aiPrompt: aiPrompt.trim() } : {}),
      lockedExerciseIds: validLocks,
    };
    if (withAi) onGenerateAiPlan?.(input); else onCreatePlan(input);
  }

  return (
    <div className="gf-m-stack">
      <div className="gf-mode-toggle" role="group" aria-label="Workout environment">
        <button
          type="button"
          className={`gf-mode-pill ${planMode === 'gym' ? 'is-active' : ''}`}
          aria-pressed={planMode === 'gym'}
          disabled={aiGeneration?.busy}
          onClick={() => { setPlanMode('gym'); setLockedIds([]); }}
        >
          <DumbbellIcon size={16} />
          <span>Gym</span>
        </button>
        <button
          type="button"
          className={`gf-mode-pill ${planMode === 'home' ? 'is-active' : ''}`}
          aria-pressed={planMode === 'home'}
          disabled={aiGeneration?.busy}
          onClick={() => { setPlanMode('home'); setLockedIds([]); }}
        >
          <HomeIcon size={16} />
          <span>Home</span>
        </button>
      </div>

      {hasIncompleteActivePlan && !updatingHome && (
        <div className="gf-warning-banner" role="status">
          <AlertIcon size={16} />
          <div>
            <span>
              Finish your current workout first.
            </span>
            {onClearPlan && (
              <div style={{ marginTop: 8 }}>
                <button type="button" className="gf-btn gf-btn--secondary gf-btn--sm" onClick={onClearPlan}>
                  Reset workout
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      <StaggerGroup triggerKey={planMode} className="gf-m-stack" distance={10} stagger={0.04}>
      {profile && (
        <section className="gf-m-card gf-pref-summary">
          <div className="gf-card-title-group">
            <span className="gf-icon-badge" aria-hidden="true"><SlidersIcon size={16} /></span>
            <div>
              <h2>Your preferences</h2>
              <p className="gf-m-subtitle gf-num">{profile.goal} · {profile.level} · {profile.timeBudgetMinutes} min</p>
            </div>
          </div>
        </section>
      )}
      {planMode === 'home' && (
        <section className="gf-m-section" aria-label="Home setup">
          <h2>Home setup</h2>
          <div className="gf-chip-row" role="group" aria-label="Available home equipment">
            {([
              { id: 'bodyweight', label: 'Bodyweight' },
              { id: 'mat', label: 'Mat' },
              { id: 'dumbbells', label: 'Dumbbells' },
              { id: 'resistance-band', label: 'Resistance band' },
            ] as const).map((item) => (
              <button key={item.id} type="button" className={`gf-choice-chip ${inventory.includes(item.id) ? 'is-selected' : ''}`}
                disabled={aiGeneration?.busy} aria-pressed={inventory.includes(item.id)} onClick={() => setInventory((current) => current.includes(item.id) ? current.filter((value) => value !== item.id) : [...current, item.id])}>
                {item.label}
              </button>
            ))}
          </div>
          <div className="gf-chip-row" role="group" aria-label="Available home space">
            {(['standing', 'mat', 'large'] as const).map((item) => (
              <button key={item} type="button" className={`gf-choice-chip ${space === item ? 'is-selected' : ''}`}
                disabled={aiGeneration?.busy} aria-pressed={space === item} onClick={() => setSpace(item)}>{item === 'standing' ? 'Standing area' : item === 'mat' ? 'Mat-sized area' : 'Larger area'}</button>
            ))}
          </div>
          {updatingHome && <p className="gf-m-subtitle">Your progress stays saved.</p>}
        </section>
      )}
      <section className="gf-m-section" aria-labelledby="gf-budget-title">
        <div className="gf-m-section-head">
          <h2 id="gf-budget-title" className="gf-section-heading-icon"><ClockIcon size={16} /><span>Time</span></h2>
        </div>
        <div className="gf-chip-row">
          {BUDGET_PRESETS.map((minutes) => (
            <button
              key={minutes}
              type="button"
              className={`gf-choice-chip gf-num ${
                budgetPreset === minutes ? 'is-selected' : ''
              }`}
              disabled={aiGeneration?.busy}
              aria-pressed={budgetPreset === minutes}
              onClick={() => { setBudgetPreset(minutes); onPreviewBudgetChange?.(minutes * 60); }}
            >
              {minutes} min
            </button>
          ))}
          <button
            type="button"
            className={`gf-choice-chip ${budgetPreset === 'custom' ? 'is-selected' : ''}`}
            disabled={aiGeneration?.busy}
            aria-pressed={budgetPreset === 'custom'}
            onClick={() => { setBudgetPreset('custom'); if (Number.isInteger(Number(customMinutes)) && Number(customMinutes) >= 5 && Number(customMinutes) <= 240) onPreviewBudgetChange?.(Number(customMinutes) * 60); }}
          >
            Custom
          </button>
        </div>

        {budgetPreset === 'custom' && (
          <label className="gf-custom-minutes">
            <span>Minutes</span>
            <input
              disabled={aiGeneration?.busy}
              type="number"
              min={5}
              max={240}
              step={1}
              value={customMinutes}
              onChange={(e) => { setCustomMinutes(e.target.value); const minutes = Number(e.target.value); if (Number.isInteger(minutes) && minutes >= 5 && minutes <= 240) onPreviewBudgetChange?.(minutes * 60); }}
              aria-invalid={!validBudget}
              aria-describedby={!validBudget ? 'gf-custom-minutes-error' : undefined}
            />
          </label>
        )}
        {!validBudget && (
          <p id="gf-custom-minutes-error" className="gf-m-subtitle" role="alert">
            Choose 5–240 minutes.
          </p>
        )}
      </section>

      {planMode === 'gym' && (
        <section className="gf-m-section" aria-labelledby="gf-plan-equip-title">
          <div className="gf-m-section-head">
            <h2 id="gf-plan-equip-title">Equipment</h2>
            <span className="gf-inline-conn gf-inline-conn--inline">
              <span className={`gf-dot gf-dot--${connection}`} aria-hidden="true" />
              <span>{connection === 'live' ? 'Live' : 'Offline'}</span>
            </span>
          </div>

          {machines.length === 0 ? (
            <p className="gf-m-subtitle">
              No equipment yet. You can still create a plan.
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
                  {manualSourceLabel(machine.source) && (
                    <span className="gf-machine-meta">{manualSourceLabel(machine.source)}</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <section className="gf-m-section" aria-labelledby="gf-templates-title">
        <h2 id="gf-templates-title">Routine</h2>
        {modeTemplates.length === 0 ? (
          <div className="gf-m-card gf-m-empty">
            <p>No routines yet.</p>
          </div>
        ) : (
          <div className="gf-template-tabs" role="group" aria-label="Workout templates">
            {modeTemplates.map((tpl) => {
              const eligibleExercises = planMode === 'home'
                ? tpl.exercises.filter((ex) => homeExerciseBlock(ex, setup) === null)
                : tpl.exercises;
              const totalSec = eligibleExercises.reduce((sum, ex) => sum + ex.durationSec, 0);
              const selected = activeTemplate?.id === tpl.id;
              const countLabel = planMode === 'home' && eligibleExercises.length < tpl.exercises.length
                ? `${eligibleExercises.length} of ${tpl.exercises.length} fit`
                : `${eligibleExercises.length} exercises`;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  className={`gf-template-chip ${selected ? 'is-selected' : ''}`}
                  aria-pressed={selected}
                  disabled={updatingHome || aiGeneration?.busy}
                  onClick={() => {
                    setSelectedTemplateId(tpl.id);
                    setLockedIds([]);
                  }}
                >
                  <strong>{tpl.name}</strong>
                  <span className="gf-num">
                    {countLabel} · ~{formatDurationSeconds(totalSec)}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {activeTemplate && (
        <section className="gf-m-section" aria-labelledby="gf-preview-title">
        <h2 id="gf-preview-title">Preview</h2>
          <div className="gf-m-card gf-plan-preview">
            <div className="gf-plan-preview-head">
              <span className="gf-icon-badge" aria-hidden="true">
                <LayersIcon size={18} />
              </span>
              <div>
                <strong>{updatingHome ? currentPlan.name : activeTemplate.name}</strong>
                <p className="gf-m-subtitle gf-num">
                  {updatingHome ? previewExercises.length : eligibleCount} exercises · {validBudget ? `${effectiveMinutes} min budget` : 'Set a valid time budget'}
                </p>
              </div>
            </div>

            <ol className="gf-timeline">
              {previewExercises.map((exercise) => {
                const locked = exercise.locked || lockedIds.includes(exercise.id);
                const linkedMachine = exercise.eligibleEquipmentIds
                  .map((id) => machineStatusById.get(id))
                  .find((m) => m !== undefined);
                const homeBlock = planMode === 'home' ? homeExerciseBlock(exercise, setup) : null;
                const statusNote = planMode === 'home' ? homeBlock ? `${updatingHome ? 'Blocked after update' : 'Excluded'}: ${homeBlock}` : 'Fits declared setup' :
                  linkedMachine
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
                      <span className="gf-machine-meta gf-num"> · {exercise.reps !== undefined ? `${exercise.sets} × ${exercise.reps} reps` : `${exercise.sets} interval · ${Math.round(exercise.durationSec / 60)} min`} · {exercise.restSec}s rest</span>
                      {statusNote && (
                        <span className="gf-machine-meta"> · {statusNote}</span>
                      )}
                    </div>
                    <button
                      type="button"
                      className={`gf-lock-mini ${locked ? 'is-locked' : ''}`}
                      aria-pressed={locked}
                      aria-label={`${locked ? 'Unlock' : 'Lock'} ${exercise.name} position`}
                      disabled={aiGeneration?.busy || updatingHome || (planMode === 'home' && homeBlock !== null)}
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
        disabled={aiGeneration?.busy || !activeTemplate || !validBudget || (hasIncompleteActivePlan && !updatingHome) || (!updatingHome && eligibleCount === 0)}
        onClick={() => handleGenerate()}
      >
        <PlayIcon size={15} />
        <span>{updatingHome ? 'Update setup' : 'Create plan'}</span>
      </button>
      {onGenerateAiPlan && <section className="gf-m-card">
        <label className="gf-m-prompt-label">
          <span>Workout focus <small>(optional)</small></span>
          <input
            type="text"
            className="gf-input"
            maxLength={240}
            value={aiPrompt}
            disabled={!aiGeneration?.enabled || aiGeneration.busy}
            onChange={(e) => setAiPrompt(e.target.value)}
            placeholder="e.g. chest in 30 minutes"
          />
        </label>
        <div className="gf-chip-row" style={{ marginBottom: 10 }}>
          {['Upper body', 'Legs + core', 'Quick cardio'].map((preset) => (
            <button
              key={preset}
              type="button"
              className={`gf-choice-chip ${aiPrompt === preset ? 'is-selected' : ''}`}
              disabled={!aiGeneration?.enabled || aiGeneration.busy}
              onClick={() => setAiPrompt(aiPrompt === preset ? '' : preset)}
            >
              {preset}
            </button>
          ))}
        </div>
        <button type="button" className="gf-btn gf-btn--secondary gf-btn--full" onClick={() => handleGenerate(true)}
          disabled={!aiGeneration?.enabled || aiGeneration.busy || !activeTemplate || !validBudget || !eligibleCount || hasIncompleteActivePlan || updatingHome || lockedIds.length > 0 || Boolean(currentPlan?.exercises.some((exercise) => exercise.state !== 'completed' && exercise.locked))}>
          <BoltIcon size={15} />
          <span>{aiGeneration?.busy ? 'Creating…' : 'Use AI'}</span>
        </button>
        <p className="gf-machine-meta">{aiGeneration?.enabled ? 'Uses your focus and live gear.' : 'Built-in routines ready above.'}</p>
      </section>}
      </StaggerGroup>
    </div>
  );
}
