import { afterEach, describe, expect, it, vi } from 'vitest';
import { OwnerSession } from './session.js';
import type { Observation } from '../../../shared/domain.js';
import type { MachineMemory } from '../occupancy/engine.js';

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); });
describe('owner source recovery safety', () => {
  it('remains usable when acquiring localStorage itself is blocked', () => {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('Synthetic blocked storage'); } });
    try {
      const session = new OwnerSession();
      expect(session.config.equipment).toHaveLength(4); expect(session.error).toContain('memory');
    } finally {
      if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor);
      else Reflect.deleteProperty(globalThis, 'localStorage');
    }
  });
  it('resets sole-view debounce on seek/disconnect while retaining separate fresh coverage', () => {
    vi.useFakeTimers();
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined });
    vi.spyOn(performance, 'now').mockReturnValue(4_000);
    const session = new OwnerSession();
    const observation: Observation = { zoneId: 'Z1', cameraId: 'C1', equipmentId: 'M001', observedAtMs: 4_000, mode: 'live', evidence: 'present', reason: 'Synthetic frame' };
    const memory: MachineMemory = { status: 'occupied', candidate: 'occupied', candidateSince: 0, sinceMs: 3_000 };
    const memories = new Map([['M001', memory], ['M002', memory]]);
    const observations = new Map([
      ['Z1', observation],
      ['Z2', { ...observation, zoneId: 'Z2', equipmentId: 'M002' }],
      ['Z3', { ...observation, zoneId: 'Z3', equipmentId: 'M002', cameraId: 'C2' }],
    ]);
    session.config.zones = [...observations.values()].map((item) => ({ id: item.zoneId, cameraId: item.cameraId, equipmentId: item.equipmentId, rect: { x: 0, y: 0, w: 1, h: 1 }, enabled: true }));
    // Seed frame evidence as if delivered by the detector, without capturing hardware.
    Object.assign(session, { observations, memories });
    session.mount();
    session.invalidateCamera('C1');
    expect(session.machines.find((item) => item.id === 'M001')?.status).toBe('unknown');
    expect(session.machines.find((item) => item.id === 'M002')?.status).toBe('occupied');
    expect(memories.get('M001')?.candidate).toBe('unknown');
    session.dispose();
  });
});
