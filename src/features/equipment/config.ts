import { equipmentConfigSchema } from '../../../shared/domain.js';
import type { EquipmentConfig } from '../../../shared/domain.js';
import { publicMachineSchema } from '../../../shared/api.js';

export const CONFIG_KEY = 'gymflow.config.v1';
export function defaultConfig(): EquipmentConfig {
  return { version: 1, gymName: 'GymFlow Demo Gym', cameras: [], zones: [], equipment: [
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
    return { config: normalizeConfig(JSON.parse(saved)), error: null };
  } catch { return { config: defaultConfig(), error: 'Saved configuration could not be read. Demo registry loaded with UNKNOWN status; reset or save to replace it.' }; }
}
export function saveConfig(config: EquipmentConfig, storage: Pick<Storage, 'setItem'>) {
  storage.setItem(CONFIG_KEY, JSON.stringify(normalizeConfig(config)));
}
