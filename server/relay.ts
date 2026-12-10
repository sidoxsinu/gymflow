import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { ageMachines, PRODUCER_TTL_MS, PROTOCOL_VERSION } from '../shared/api.js';
import type { AnalyzerSnapshot, Heartbeat, Snapshot } from '../shared/api.js';
import type { EquipmentEvent } from '../shared/domain.js';

export class ProducerConflict extends Error {}
export interface RelayOptions { monotonicNow?: () => number; wallNow?: () => number; sessionId?: string }

/** No videos, detections, member plans, or credentials enter this store. */
export function createRelay(options: RelayOptions = {}) {
  const monotonicNow = options.monotonicNow ?? (() => performance.now());
  const wallNow = options.wallNow ?? Date.now;
  const sessionId = options.sessionId ?? randomUUID();
  let receivedAt: number | null = null;
  let producerSessionId: string | null = null;
  let lastSequence = 0;
  let input: AnalyzerSnapshot | null = null;
  let state: Snapshot = {
    protocolVersion: PROTOCOL_VERSION, sessionId, revision: 0, serverTime: wallNow(),
    analyzerOnline: false, producerAgeMs: null, mode: 'live', machines: [],
  };
  const listeners = new Set<(snapshot: Snapshot) => void>();
  const events: EquipmentEvent[] = [];

  function materialize(): Snapshot {
    const elapsed = receivedAt === null ? null : Math.max(0, Math.floor(monotonicNow() - receivedAt));
    const analyzerOnline = elapsed !== null && elapsed < PRODUCER_TTL_MS;
    return { ...state, serverTime: wallNow(), analyzerOnline, producerAgeMs: elapsed,
      machines: ageMachines(input?.machines ?? [], elapsed ?? 0, analyzerOnline) };
  }
  function commit(next: Snapshot) {
    for (const machine of next.machines) {
      const previous = state.machines.find((item) => item.id === machine.id)?.status ?? 'unknown';
      if (previous !== machine.status) events.push({
        id: `${sessionId}-${next.revision}-${machine.id}`, equipmentId: machine.id,
        previous, status: machine.status, atMs: next.serverTime, reason: machine.reason, mode: next.mode,
      });
    }
    events.splice(0, Math.max(0, events.length - 200));
    state = next;
    for (const listener of listeners) listener(structuredClone(next));
  }
  function tick() {
    const next = materialize();
    const changed = next.analyzerOnline !== state.analyzerOnline || next.machines.some((machine, index) =>
      machine.status !== state.machines[index]?.status || machine.reason !== state.machines[index]?.reason);
    if (changed) commit({ ...next, revision: state.revision + 1 });
  }
  function snapshot(): Snapshot {
    tick();
    return materialize();
  }
  function publish(nextInput: AnalyzerSnapshot): Snapshot {
    tick();
    if (producerSessionId === nextInput.producerSessionId && nextInput.sequence <= lastSequence) {
      throw new ProducerConflict('Sequence must increase within the producer session');
    }
    if (producerSessionId !== nextInput.producerSessionId && materialize().analyzerOnline) {
      throw new ProducerConflict('Another analyzer is active; stop it and wait six seconds before takeover');
    }
    producerSessionId = nextInput.producerSessionId;
    lastSequence = nextInput.sequence;
    receivedAt = monotonicNow();
    input = structuredClone(nextInput);
    const next = { ...materialize(), mode: input.mode, revision: state.revision + 1 };
    commit(next);
    return structuredClone(next);
  }
  function heartbeat(): Heartbeat {
    const current = snapshot();
    return { protocolVersion: current.protocolVersion, sessionId, revision: current.revision,
      serverTime: current.serverTime, analyzerOnline: current.analyzerOnline, producerAgeMs: current.producerAgeMs };
  }
  return {
    publish, snapshot, heartbeat, tick,
    subscribe(listener: (snapshot: Snapshot) => void) { listeners.add(listener); return () => listeners.delete(listener); },
    events: () => structuredClone(events),
    subscriberCount: () => listeners.size,
  };
}
export type Relay = ReturnType<typeof createRelay>;
