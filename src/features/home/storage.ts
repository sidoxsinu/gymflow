import { homeSetupSchema } from './home.js';
import type { HomeSetup } from './home.js';
import type { PlanStorage } from '../workout/storage.js';

const HOME_SETUP_KEY = 'gymflow.member.home-setup.v1';
export function readHomeSetup(storage: PlanStorage | null): HomeSetup | undefined {
  try {
    const raw = storage?.getItem(HOME_SETUP_KEY);
    const parsed = raw ? homeSetupSchema.safeParse(JSON.parse(raw)) : null;
    return parsed?.success ? parsed.data : undefined;
  } catch { return undefined; }
}
export function saveHomeSetup(storage: PlanStorage | null, setup: HomeSetup): string | null {
  try {
    if (!storage) throw new Error('No storage');
    storage.setItem(HOME_SETUP_KEY, JSON.stringify(homeSetupSchema.parse(setup)));
    return null;
  } catch { return 'Home inventory could not be saved. Keep this page open and recheck inventory after reload.'; }
}
