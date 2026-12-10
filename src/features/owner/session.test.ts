import { afterEach, describe, expect, it, vi } from 'vitest';
import { OwnerSession } from './session.js';
import type { Observation } from '../../../shared/domain.js';
import type { MachineMemory } from '../occupancy/engine.js';
import { demoConfig } from '../equipment/config.js';

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); });
describe('owner source recovery safety', () => {
  it('confirms equipment using canonical IDs without inventing zones or availability', () => {
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined });
    const session = new OwnerSession();
    session.updateConfig(demoConfig());
    session.config.cameras = [{ id: 'C1', name: 'Front', mode: 'live' }, { id: 'C2', name: 'Side', mode: 'live' }];
    expect(session.confirmEquipmentSetup({ cameraId: 'C1', equipmentId: 'M001', name: 'Ignored AI label', category: 'strength' })).toBe(true);
    expect(session.config.equipment).toHaveLength(4); expect(session.selectedEquipmentId).toBe('M001');
    expect(session.confirmEquipmentSetup({ cameraId: 'C2', equipmentId: 'M001', name: 'Same physical bench', category: 'strength' })).toBe(true);
    expect(session.config.equipment).toHaveLength(4); expect(session.selectedCameraId).toBe('C2');
    expect(session.confirmEquipmentSetup({ cameraId: 'C2', name: 'Treadmill', category: 'cardio' })).toBe(true);
    expect(session.config.equipment).toHaveLength(5);
    expect(session.config.equipment.find((equipment) => equipment.id === session.selectedEquipmentId)?.name).toBe('Treadmill');
    expect(session.config.zones).toEqual([]); expect(session.machines.every((machine) => machine.status === 'unknown')).toBe(true);
    const working = session.config;
    expect(session.confirmEquipmentSetup({ cameraId: 'C2', name: '<invalid>', category: 'cardio' })).toBe(false);
    expect(session.config).toBe(working);
    expect(session.confirmEquipmentSetup({ cameraId: 'missing', name: 'Bench', category: 'strength' })).toBe(false);
    expect(session.confirmEquipmentSetup({ cameraId: 'C2', equipmentId: 'missing', name: 'Bench', category: 'strength' })).toBe(false);
  });
  it('remains usable when acquiring localStorage itself is blocked', () => {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('Synthetic blocked storage'); } });
    try {
      const session = new OwnerSession();
      expect(session.config.equipment).toHaveLength(0); expect(session.error).toContain('memory');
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
    session.updateConfig(demoConfig());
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
  it('adds equipment without a location, clears an existing location, and keeps working config on invalid names', () => {
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined });
    const session = new OwnerSession();
    session.updateConfig(demoConfig());
    session.updateConfig({ ...session.config, equipment: [...session.config.equipment, { id: 'M5', name: 'New machine', category: 'strength', location: '' }] });
    expect(session.config.equipment.find((item) => item.id === 'M5')).toEqual({ id: 'M5', name: 'New machine', category: 'strength' });
    session.updateConfig({ ...session.config, equipment: session.config.equipment.map((item) => item.id === 'M001' ? { ...item, location: '' } : item) });
    expect(session.config.equipment.find((item) => item.id === 'M001')).not.toHaveProperty('location');
    const working = session.config;
    session.updateConfig({ ...working, equipment: working.equipment.map((item) => item.id === 'M001' ? { ...item, name: '<script>bad</script>' } : item) });
    expect(session.config).toBe(working); expect(session.error).toContain('working configuration was kept');
  });
  it.each(['write', 'getter'])('zone edits invalidate old evidence despite local storage %s failure', (failure) => {
    vi.useFakeTimers();
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined });
    vi.spyOn(performance, 'now').mockReturnValue(4_000);
    const session = new OwnerSession();
    session.updateConfig(demoConfig());
    const observation: Observation = { zoneId: 'Z1', cameraId: 'C1', equipmentId: 'M001', observedAtMs: 4_000, mode: 'live', evidence: 'present', reason: 'Synthetic frame' };
    const memories = new Map([['M001', { status: 'occupied', candidate: 'occupied', candidateSince: 0, sinceMs: 3_000 } satisfies MachineMemory]]);
    const observations = new Map([['Z1', observation]]);
    const zone = { id: 'Z1', cameraId: 'C1', equipmentId: 'M001', rect: { x: 0, y: 0, w: 1, h: 1 }, enabled: true };
    session.config.cameras = [{ id: 'C1', name: 'Synthetic camera', mode: 'live' }];
    session.config.zones = [zone];
    Object.assign(session, { observations, memories });
    session.mount();
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    if (failure === 'getter') Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('Blocked'); } });
    else vi.stubGlobal('localStorage', { setItem() { throw new Error('Quota exceeded'); } });
    try {
      session.saveZone({ ...zone, rect: { x: 0.1, y: 0.1, w: 0.5, h: 0.5 } });
      expect(session.config.zones[0]?.rect.x).toBe(0.1);
      expect(session.machines.find((item) => item.id === 'M001')?.status).toBe('unknown');
      expect(observations.size).toBe(0); expect(memories.get('M001')?.candidate).toBe('unknown');
      expect(session.storageWarning).toContain('memory only');
    } finally {
      if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor);
      session.dispose();
    }
  });
});
