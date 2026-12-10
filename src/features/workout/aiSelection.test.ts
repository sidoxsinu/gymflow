import { describe, expect, it } from 'vitest';
import { createPlan } from './planner.js';
import { applyAiSelection } from './aiSelection.js';

function candidate() {
  const result = createPlan({ templateId: 'full-body', durationBudgetSec: 1800, mode: 'gym', lockedExerciseIds: [] }, 'candidate');
  if (!result.ok) throw new Error(result.error); return result.plan;
}
describe('local validation of AI-selected workouts', () => {
  it('selects only original exercises without changing doses, IDs or constraints', () => {
    const plan = candidate();
    const result = applyAiSelection(plan, { provider: 'OpenAI', exerciseIds: ['row', 'bench'] });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.plan.exercises).toEqual([plan.exercises[1], plan.exercises[0]]);
    expect(result.plan.generation).toBe('ai-selection');
    expect(plan.generation).toBe('curated-rules');
    expect(plan.exercises).toHaveLength(3);
  });
  it('rejects locked/started edits, duplicate/unknown IDs, prerequisite loss and budget overflow', () => {
    const plan = candidate();
    const response = { provider: 'OpenAI', exerciseIds: ['row'] };
    expect(applyAiSelection({ ...plan, startedAtMs: 1000 }, response).ok).toBe(false);
    expect(applyAiSelection({ ...plan, exercises: plan.exercises.map((exercise) => ({ ...exercise, locked: true })) }, response).ok).toBe(false);
    expect(applyAiSelection(plan, { ...response, exerciseIds: ['row', 'row'] }).ok).toBe(false);
    expect(applyAiSelection(plan, { ...response, exerciseIds: ['other'] }).ok).toBe(false);
    expect(applyAiSelection({ ...plan, durationBudgetSec: 60 }, response).ok).toBe(false);
    const constrained = { ...plan, exercises: plan.exercises.map((exercise) => exercise.id === 'row' ? { ...exercise, prerequisites: ['bench'] } : exercise) };
    expect(applyAiSelection(constrained, response).ok).toBe(false);
  });
});
