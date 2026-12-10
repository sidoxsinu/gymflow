import express from 'express';
import { z } from 'zod';
import type { Relay } from './relay.js';

/** Opt-in, bounded demo measurements. Client labels are self-reported, not identities. */
export function demoLatency(relay: Relay, now = () => performance.now()) {
  const router = express.Router();
  const sent = new Map<string, number>();
  const samples: { client: string; revision: number; renderRoundTripMs: number }[] = [];
  const seen = new Set<string>();
  const unsubscribe = relay.subscribe((snapshot) => {
    sent.set(`${snapshot.sessionId}:${snapshot.revision}`, now());
    if (sent.size > 100) sent.delete(sent.keys().next().value!);
  });
  const schema = z.strictObject({ sessionId: z.string().uuid(), revision: z.number().int().positive(), client: z.enum(['iphone', 'mac']) });
  router.post('/receipt', express.json({ limit: '1kb', inflate: false }), (req, res) => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) { res.sendStatus(400); return; }
    const { sessionId, revision, client } = parsed.data;
    const key = `${sessionId}:${revision}`;
    const started = sent.get(key);
    if (started === undefined || now() - started > 30_000) { res.sendStatus(409); return; }
    const sampleKey = `${client}:${key}`;
    if (!seen.has(sampleKey)) {
      samples.push({ client, revision, renderRoundTripMs: Math.round((now() - started) * 10) / 10 });
      seen.add(sampleKey);
      if (samples.length > 100) { samples.shift(); seen.delete(seen.values().next().value!); }
    }
    res.sendStatus(204);
  });
  router.get('/', (_req, res) => res.json({
    measurement: 'Server emission → browser render acknowledgement → server receipt (conservative upper bound; no clock synchronization needed)',
    targetMs: 2000, samples,
  }));
  return { router, close: unsubscribe };
}
