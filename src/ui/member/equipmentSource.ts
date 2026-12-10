import type { PublicMachine } from '../../../shared/api.js';

export function manualSourceLabel(source: PublicMachine['source'] | null): string | null {
  if (source === 'manual') return 'Manual staff report';
  if (source === 'mixed') return 'Camera + manual staff report';
  return null;
}
