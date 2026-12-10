import { expect, it } from 'vitest';
import { createRelay } from '../../server/relay.js';
import { analyzerSnapshotSchema } from '../../shared/api.js';
import { machine, payload } from '../../shared/test-fixtures.js';
import { applyReroute, completeExercise, createPlan, recommend, startExercise } from '../features/workout/planner.js';
import { acceptSnapshot, deriveConnection } from './connection.js';

it('routes actual validated relay state and refuses an old proposal after an intervening snapshot', () => {
  let now = 0;
  const relay = createRelay({ monotonicNow: () => now });
  const input = analyzerSnapshotSchema.parse(payload({ machines: [
    machine({ id: 'M001', status: 'occupied' }), machine({ id: 'M003' }), machine({ id: 'M002' }),
  ] }));
  const received = relay.publish(input);
  const created = createPlan({ templateId: 'full-body', mode: 'gym', durationBudgetSec: 1800, lockedExerciseIds: [] }, 'integration-plan');
  if (!created.ok) throw new Error(created.error);
  const connection = deriveConnection(acceptSnapshot(null, received, now), now, true, now);
  const context = { snapshot: connection.snapshot, connection: connection.connection, nowMs: 1000 };
  const proposal = recommend(created.plan, context)!;
  expect(proposal.nextExerciseId).toBe('row');
  expect(created.plan.exercises[0]?.id).toBe('bench');
  const applied = applyReroute(created.plan, proposal, context);
  if (!applied.ok) throw new Error(applied.error);
  const started = startExercise(applied.plan, 'row', context);
  if (!started.ok) throw new Error(started.error);
  now = 2000;
  const newer = relay.publish({ ...input, sequence: 2, machines: input.machines.map((item) => ({ ...item, status: 'available' })) });
  expect(applyReroute(created.plan, proposal, { ...context, snapshot: newer }).ok).toBe(false);
  expect(recommend(started.plan, { ...context, snapshot: newer })?.nextExerciseId).toBeNull();

  now = 8000;
  const stale = relay.snapshot();
  const staleConnection = deriveConnection(acceptSnapshot(null, stale, now), now, true, now);
  expect(staleConnection.connection).toBe('stale');
  expect(staleConnection.snapshot?.machines.every((item) => item.status === 'unknown')).toBe(true);
  expect(startExercise(created.plan, 'bench', { ...context, ...staleConnection }).ok).toBe(false);
  const completed = completeExercise(started.plan, 'row', 2000);
  if (!completed.ok) throw new Error(completed.error);
  expect(completed.plan.exercises[0]).toMatchObject({ id: 'row', state: 'completed' });
  const reconnected = relay.publish({ ...input, sequence: 3, machines: newer.machines.map((item) => ({ ...item, lastObservedAgeMs: 0 })) });
  const afterReconnect = recommend(completed.plan, { ...context, snapshot: reconnected, nowMs: 47000 });
  expect(afterReconnect?.nextExerciseId).toBe('bench');
  expect(completed.plan.exercises[0]?.state).toBe('completed');
});
