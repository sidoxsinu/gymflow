import { ageMachines, CLIENT_TIMEOUT_MS, PRODUCER_TTL_MS } from '../../shared/api.js';
import type { Snapshot } from '../../shared/api.js';
import type { ConnectionState } from '../../shared/views.js';

export interface SnapshotReceipt { snapshot: Snapshot; receivedAt: number }
export function acceptSnapshot(previous: SnapshotReceipt | null, incoming: Snapshot, now: number): SnapshotReceipt {
  if (previous?.snapshot.sessionId === incoming.sessionId && previous.snapshot.revision > incoming.revision) return previous;
  return { snapshot: incoming, receivedAt: now };
}
export function deriveConnection(receipt: SnapshotReceipt | null, lastTransportAt: number | null, transportOpen: boolean, now: number) {
  let connection: ConnectionState = 'offline';
  const elapsed = receipt ? Math.max(0, now - receipt.receivedAt) : 0;
  const producerFresh = receipt !== null && receipt.snapshot.analyzerOnline && receipt.snapshot.producerAgeMs !== null
    && receipt.snapshot.producerAgeMs + elapsed < PRODUCER_TTL_MS;
  if (transportOpen && lastTransportAt !== null && now - lastTransportAt < CLIENT_TIMEOUT_MS) {
    connection = producerFresh ? 'live' : 'stale';
  }
  return { connection,
    snapshot: receipt ? { ...receipt.snapshot, analyzerOnline: producerFresh,
      machines: ageMachines(receipt.snapshot.machines, elapsed, producerFresh && connection === 'live') } : null,
  };
}
