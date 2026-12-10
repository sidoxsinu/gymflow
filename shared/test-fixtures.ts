import type { AnalyzerSnapshot, PublicMachine } from './api.js';

export function machine(overrides: Partial<PublicMachine> = {}): PublicMachine {
  return { id: 'M001', name: 'Synthetic bench', category: 'strength', status: 'available',
    conflict: false, reason: 'Synthetic test evidence', source: 'camera', lastObservedAgeMs: 0, ...overrides };
}
export function payload(overrides: Partial<AnalyzerSnapshot> = {}): AnalyzerSnapshot {
  return { protocolVersion: 1, producerSessionId: 'producer-1', sequence: 1, mode: 'simulated', machines: [machine()], ...overrides };
}
