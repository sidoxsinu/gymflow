import { describe, expect, it } from 'vitest';
import { acceptSnapshot, deriveConnection } from './connection.js';
import { machine } from '../../shared/test-fixtures.js';
import type { Snapshot } from '../../shared/api.js';

const snapshot: Snapshot = { protocolVersion: 1, sessionId: 'server-1', revision: 3, serverTime: 100,
  producerAgeMs: 0, analyzerOnline: true, mode: 'simulated', machines: [machine()] };
describe('member connection safety', () => {
  it('ignores old revisions but accepts a restarted server and current reconnect snapshot', () => {
    const receipt = acceptSnapshot(null, snapshot, 0);
    expect(acceptSnapshot(receipt, { ...snapshot, revision: 2 }, 10)).toBe(receipt);
    expect(acceptSnapshot(receipt, { ...snapshot, sessionId: 'server-2', revision: 0 }, 10).snapshot.revision).toBe(0);
    expect(acceptSnapshot(receipt, { ...snapshot, revision: 8 }, 10).snapshot.revision).toBe(8);
  });
  it('turns stale green into unknown when evidence expires even with active transport', () => {
    const receipt = acceptSnapshot(null, snapshot, 0);
    expect(deriveConnection(receipt, 5_000, true, 5_000).snapshot?.machines[0]?.status).toBe('unknown');
    expect(deriveConnection(receipt, 6_000, true, 6_000).connection).toBe('stale');
  });
  it('fails closed on transport errors and missed heartbeat, without editing the underlying snapshot', () => {
    const receipt = acceptSnapshot(null, snapshot, 0);
    expect(deriveConnection(receipt, 0, false, 1).snapshot?.machines[0]?.status).toBe('unknown');
    expect(deriveConnection(receipt, 0, true, 10_001).connection).toBe('offline');
    expect(receipt.snapshot.machines[0]?.status).toBe('available');
  });
  it('restores fresh state on reconnection using relative ages, not phone/server clock comparison', () => {
    const receipt = acceptSnapshot(null, { ...snapshot, serverTime: 900_000 }, 0);
    expect(deriveConnection(receipt, 0, false, 10).connection).toBe('offline');
    const recovered = acceptSnapshot(receipt, { ...snapshot, revision: 4, serverTime: 1 }, 20);
    expect(deriveConnection(recovered, 20, true, 20)).toMatchObject({ connection: 'live', snapshot: { machines: [{ status: 'available' }] } });
  });
});
