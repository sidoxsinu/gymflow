import { equipmentConfigSchema } from '../../../shared/domain.js';
import type { EquipmentConfig } from '../../../shared/domain.js';
import { publicMachineSchema } from '../../../shared/api.js';

export const CONFIG_KEY = 'gymflow.config.v1';
export function defaultConfig(): EquipmentConfig {
  return { version: 1, gymName: 'Your gym', cameras: [], zones: [], equipment: [] };
}

/** Isolated sample data used only by /demo and the paired camera walkthrough. */
export function demoConfig(): EquipmentConfig {
  return { version: 1, gymName: 'Interactive Demo Gym', cameras: [], zones: [], equipment: [
    { id: 'M001', name: 'Bench press', category: 'strength', location: 'Zone A' },
    { id: 'M002', name: 'Leg press', category: 'strength', location: 'Zone B' },
    { id: 'M003', name: 'Cable row', category: 'strength', location: 'Zone C' },
    { id: 'M004', name: 'Dumbbell station', category: 'strength', location: 'Blind spot' },
  ] };
}
/** Local configuration must be publishable before it replaces the working registry. */
export function normalizeConfig(input: unknown): EquipmentConfig {
  const parsed = equipmentConfigSchema.parse(input);
  const equipment = parsed.equipment.map((item) => {
    const { location, ...required } = item;
    const normalized = { ...required, name: item.name.trim(), category: item.category.trim(),
      ...(location?.trim() ? { location: location.trim() } : {}) };
    publicMachineSchema.parse({ ...normalized, status: 'unknown', conflict: false,
      source: 'none', reason: 'Configuration validation', lastObservedAgeMs: null });
    return normalized;
  });
  return { ...parsed, equipment };
}
export function readConfig(storage: Pick<Storage, 'getItem'>): { config: EquipmentConfig; error: string | null } {
  try {
    const saved = storage.getItem(CONFIG_KEY);
    if (!saved) return { config: defaultConfig(), error: null };
    const config = normalizeConfig(JSON.parse(saved));
    // Older builds persisted the interactive sample in the real owner key. Do
    // not carry that fixture into a real workspace after upgrading.
    if (config.gymName === 'Interactive Demo Gym' || config.equipment.some((item) => ['M001', 'M002', 'M003', 'M004'].includes(item.id))) {
      return { config: defaultConfig(), error: null };
    }
    return { config, error: null };
  } catch { return { config: defaultConfig(), error: 'Saved configuration could not be read. Starting with an empty equipment registry.' }; }
}
export function saveConfig(config: EquipmentConfig, storage: Pick<Storage, 'setItem'>) {
  storage.setItem(CONFIG_KEY, JSON.stringify(normalizeConfig(config)));
}
