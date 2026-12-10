import { describe, expect, it } from 'vitest';
import { createRelay } from './relay.js';
import { machine, payload } from '../shared/test-fixtures.js';

describe('relay freshness and producer sessions', () => {
  function setup() {
    let time = 0;
    let wall = 1_000;
    const relay = createRelay({ monotonicNow: () => time, wallNow: () => wall, sessionId: 'server-1' });
    return { relay, advance: (ms: number) => { time += ms; }, setWall: (ms: number) => { wall = ms; } };
  }
  it('starts empty offline with a new server session on restart', () => {
    expect(setup().relay.snapshot()).toMatchObject({ revision: 0, machines: [], analyzerOnline: false });
    expect(createRelay().snapshot().sessionId).not.toBe(createRelay().snapshot().sessionId);
  });
  it('expires evidence before producer timeout, broadcasts without new POST, and never infers free', () => {
    const { relay, advance } = setup();
    const snapshots: number[] = [];
    relay.subscribe((snapshot) => snapshots.push(snapshot.revision));
    relay.publish(payload());
    advance(5_000); relay.tick();
    expect(relay.snapshot().machines[0]?.status).toBe('unknown');
    expect(relay.snapshot().analyzerOnline).toBe(true);
    advance(1_000); relay.tick();
    expect(relay.snapshot().analyzerOnline).toBe(false);
    expect(snapshots).toEqual([1, 2, 3]);
    relay.tick(); expect(snapshots).toHaveLength(3);
  });
  it('uses receipt time rather than device or server wall-clock changes', () => {
    const { relay, setWall, advance } = setup();
    relay.publish(payload()); setWall(900_000);
    expect(relay.snapshot().analyzerOnline).toBe(true);
    advance(6_001); setWall(1);
    expect(relay.snapshot().analyzerOnline).toBe(false);
  });
  it('rejects replay and concurrent analyzer takeover, allowing takeover after expiry', () => {
    const { relay, advance } = setup();
    relay.publish(payload({ sequence: 2 }));
    expect(() => relay.publish(payload())).toThrow('Sequence');
    expect(() => relay.publish(payload({ producerSessionId: 'producer-2' }))).toThrow('Another analyzer');
    advance(6_000);
    expect(relay.publish(payload({ producerSessionId: 'producer-2' })).analyzerOnline).toBe(true);
  });
  it('does not let another machine heartbeat revive old evidence', () => {
    const { relay } = setup();
    relay.publish(payload({ machines: [machine({ lastObservedAgeMs: 5_100 }), machine({ id: 'M2' })] }));
    expect(relay.snapshot().machines.map((item) => item.status)).toEqual(['unknown', 'available']);
  });
  it('retains source labels and converts conflicting evidence to unknown', () => {
    const { relay } = setup();
    relay.publish(payload({ mode: 'recorded', machines: [machine({ conflict: true })] }));
    expect(relay.snapshot()).toMatchObject({ mode: 'recorded', machines: [{ status: 'unknown', conflict: true }] });
  });
  it('records a bounded transition history and cleans subscriptions', () => {
    const { relay } = setup();
    const unsubscribe = relay.subscribe(() => undefined);
    expect(relay.subscriberCount()).toBe(1); unsubscribe(); expect(relay.subscriberCount()).toBe(0);
    for (let sequence = 1; sequence <= 210; sequence++) {
      relay.publish(payload({ sequence, machines: [machine({ status: sequence % 2 ? 'occupied' : 'available' })] }));
    }
    expect(relay.events()).toHaveLength(200);
  });
});
