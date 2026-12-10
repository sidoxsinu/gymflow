import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { setTimeout } from 'node:timers/promises';
import { analyzerSnapshotSchema, PUBLISH_INTERVAL_MS } from '../shared/api.js';
import type { MachineStatus } from '../shared/api.js';

const status = process.argv[2] ?? 'occupied';
if (!['available', 'occupied', 'unknown'].includes(status)) throw new Error('Usage: npm run fixture -- available|occupied|unknown [--watch]');
const token = process.env.ANALYZER_TOKEN;
if (!token) throw new Error('Run npm run env:init before publishing a fixture');
const config = JSON.parse(readFileSync(new URL('../fixtures/demo-gym.json', import.meta.url), 'utf8')) as {
  equipment: { id: string; name: string; category: string; location: string }[];
};
const producerSessionId = randomUUID();
const controller = new AbortController();
process.on('SIGINT', () => controller.abort());
process.on('SIGTERM', () => controller.abort());
let sequence = 0;
try {
  do {
    const selected: MachineStatus = status as MachineStatus;
    const body = analyzerSnapshotSchema.parse({ protocolVersion: 1, producerSessionId, sequence: ++sequence, mode: 'simulated',
      machines: config.equipment.map((machine, index) => ({ ...machine,
        status: index === 3 ? 'unknown' : index === 0 ? selected : 'available',
        conflict: false, reason: 'SIMULATED foundation plumbing fixture; not camera evidence',
        source: index === 3 ? 'none' : 'camera', lastObservedAgeMs: index === 3 ? null : 0,
      })),
    });
    const response = await fetch(`http://127.0.0.1:${process.env.PORT ?? 8787}/api/analyzer/snapshot`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(body), signal: AbortSignal.any([controller.signal, AbortSignal.timeout(5_000)]),
    });
    if (!response.ok) throw new Error(`Fixture rejected (${response.status}): ${await response.text()}`);
    console.log('SIMULATED fixture published:', await response.json());
    if (!process.argv.includes('--watch')) break;
    await setTimeout(PUBLISH_INTERVAL_MS, undefined, { signal: controller.signal });
  } while (!controller.signal.aborted);
} catch (error) {
  if (!controller.signal.aborted) throw error;
}
