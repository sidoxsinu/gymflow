import { expect, it } from 'vitest';
import { createRelay } from '../../server/relay.js';
import { analyzerSnapshotSchema } from '../../shared/api.js';
import { machine, payload } from '../../shared/test-fixtures.js';
import { applyReroute, completeExercise, createPlan, recommend, startExercise } from '../features/workout/planner.js';
import { acceptSnapshot, deriveConnection } from './connection.js';
import { fuseEvidence, publicState, reduceEquipment } from '../features/occupancy/engine.js';
import type { Observation } from '../../shared/domain.js';

it('fuses two camera views into one relay machine and blocks routing on their conflict', () => {
  const views: Observation[] = ['C1', 'C2'].map((cameraId) => ({
    zoneId: `Z-${cameraId}`, cameraId, equipmentId: 'M001', evidence: 'present',
    observedAtMs: 0, mode: 'live', reason: 'Synthetic integration observations',
  }));
  const candidate = fuseEvidence('M001', views, undefined, 0, 'live');
  const initial = reduceEquipment(undefined, candidate, 0);
  const refreshed = views.map((view) => ({ ...view, observedAtMs: 3000 }));
  const occupied = fuseEvidence('M001', refreshed, undefined, 3000, 'live');
  const memory = reduceEquipment(initial, occupied, 3000);
  const equipment = { id: 'M001', name: 'Synthetic bench', category: 'strength' };
  const relay = createRelay();
  const published = relay.publish(analyzerSnapshotSchema.parse(payload({
    mode: 'live', machines: [publicState(equipment, occupied, memory), machine({ id: 'M003' })],
  })));
  expect(published.machines.filter((item) => item.id === 'M001')).toHaveLength(1);
  expect(published.machines[0]?.status).toBe('occupied');

  refreshed[1] = { ...refreshed[1]!, evidence: 'empty' };
  const conflict = fuseEvidence('M001', refreshed, undefined, 3000, 'live');
  const uncertain = publicState(equipment, conflict, reduceEquipment(memory, conflict, 3000));
  const latest = relay.publish(payload({ sequence: 2, mode: 'live', machines: [uncertain] }));
  expect(latest.machines[0]).toMatchObject({ status: 'unknown', conflict: true });
  const created = createPlan({ templateId: 'full-body', mode: 'gym', durationBudgetSec: 1800, lockedExerciseIds: [] }, 'conflict-plan');
  if (!created.ok) throw new Error(created.error);
  expect(recommend(created.plan, { snapshot: latest, connection: 'live', nowMs: 3000 })?.blocked).toBe(true);
});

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
