import { describe, expect, it } from 'vitest';
import { defaultConfig, demoConfig, normalizeConfig, readConfig, saveConfig } from './config.js';
import { publicMachineSchema } from '../../../shared/api.js';

describe('private local configuration', () => {
  it('roundtrips only validated metadata and starts without asserted occupancy', () => {
    let saved = '';
    saveConfig(defaultConfig(), { setItem: (_key, value) => { saved = value; } });
    const restored = readConfig({ getItem: () => saved });
    expect(restored.config.equipment).toHaveLength(0);
    expect(restored.config.cameras).toEqual([]);
    expect(saved).not.toContain('status'); expect(saved).not.toContain('token');
  });
  it('keeps sample equipment isolated from a real owner registry', () => {
    expect(defaultConfig().equipment).toEqual([]);
    expect(demoConfig().equipment).toHaveLength(4);
  });
  it('clears the legacy demo fixture when restoring an owner workspace', () => {
    const legacy = { ...demoConfig(), cameras: [], zones: [] };
    expect(readConfig({ getItem: () => JSON.stringify(legacy) }).config).toEqual(defaultConfig());
  });
  it('recovers from malformed or incompatible saved configuration honestly', () => {
    expect(readConfig({ getItem: () => '{bad' }).error).toBeTruthy();
    expect(readConfig({ getItem: () => JSON.stringify({ ...defaultConfig(), version: 99 }) }).error).toBeTruthy();
  });
  it.each([undefined, '', '   '])('normalizes optional location %j to omitted, including saved legacy values', (location) => {
    const config = { ...defaultConfig(), equipment: [{ id: 'M5', name: 'New machine', category: 'strength', ...(location === undefined ? {} : { location }) }] };
    const normalized = normalizeConfig(config);
    expect(normalized.equipment[0]).not.toHaveProperty('location');
    expect(publicMachineSchema.safeParse({ ...normalized.equipment[0], status: 'unknown', conflict: false, source: 'none', reason: 'Test', lastObservedAgeMs: null }).success).toBe(true);
    expect(readConfig({ getItem: () => JSON.stringify(config) }).config.equipment[0]).not.toHaveProperty('location');
    let saved = '';
    saveConfig(config, { setItem: (_key, value) => { saved = value; } });
    expect(JSON.parse(saved).equipment[0]).not.toHaveProperty('location');
  });
  it.each(['<Bench>', '   ', 'Bench\u0001'])('rejects non-publishable display name %j before saving', (name) => {
    const config = { ...defaultConfig(), equipment: [{ id: 'M5', name, category: 'strength' }] };
    expect(() => normalizeConfig(config)).toThrow();
    expect(readConfig({ getItem: () => JSON.stringify(config) }).error).toBeTruthy();
  });
});
