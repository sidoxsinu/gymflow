import { describe, expect, it } from 'vitest';
import { defaultConfig, readConfig, saveConfig } from './config.js';

describe('private local configuration', () => {
  it('roundtrips only validated metadata and starts without asserted occupancy', () => {
    let saved = '';
    saveConfig(defaultConfig(), { setItem: (_key, value) => { saved = value; } });
    const restored = readConfig({ getItem: () => saved });
    expect(restored.config.equipment).toHaveLength(4);
    expect(restored.config.cameras).toEqual([]);
    expect(saved).not.toContain('status'); expect(saved).not.toContain('token');
  });
  it('recovers from malformed or incompatible saved configuration honestly', () => {
    expect(readConfig({ getItem: () => '{bad' }).error).toBeTruthy();
    expect(readConfig({ getItem: () => JSON.stringify({ ...defaultConfig(), version: 99 }) }).error).toBeTruthy();
  });
});
