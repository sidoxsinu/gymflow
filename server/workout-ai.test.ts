import express from 'express';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Server } from 'node:http';
import { createWorkoutAiRouter } from './workout-ai.js';

const servers: Server[] = [];
afterEach(async () => { await Promise.all(servers.splice(0).map((server) => new Promise<void>((resolve) => { server.closeAllConnections(); server.close(() => resolve()); }))); });
const body = { goal: 'fitness', level: 'beginner', timeBudgetMinutes: 5,
  candidates: [{ id: 'a', name: 'Bodyweight squat', durationSec: 120, sets: 2, reps: 10, restSec: 30 },
    { id: 'b', name: 'Standing calf raises', durationSec: 120, sets: 2, reps: 10, restSec: 30 }] };
function reply(exerciseIds: string[]) { return new Response(JSON.stringify({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify({ exerciseIds }), refusal: null } }] })); }
async function serve(options: Parameters<typeof createWorkoutAiRouter>[0]) {
  const app = express(); app.use('/ai', createWorkoutAiRouter(options));
  const server = await new Promise<Server>((resolve) => { const server = app.listen(0, '127.0.0.1', () => resolve(server)); }); servers.push(server);
  const address = server.address(); if (!address || typeof address === 'string') throw new Error('Missing socket');
  return `http://127.0.0.1:${address.port}/ai`;
}
const post = (url: string, value: unknown = body) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value) });

describe('optional curated AI workout selection', () => {
  it('stays disabled without a key and rejects private or unexpected request fields before provider access', async () => {
    const provider = vi.fn<typeof fetch>();
    const disabled = await serve({ enabled: true, apiKey: '', fetcher: provider });
    expect((await post(disabled)).status).toBe(503);
    expect(provider).not.toHaveBeenCalled();
    const enabled = await serve({ enabled: true, apiKey: 'synthetic-test-key', fetcher: provider });
    expect((await post(enabled, { ...body, displayName: 'Must not be accepted' })).status).toBe(400);
    expect((await post(enabled, { ...body, memberToken: 'Must not be accepted' })).status).toBe(400);
    expect(provider).not.toHaveBeenCalled();
  });
  it('forwards only validated candidate metadata, returns known IDs and rate limits explicit requests', async () => {
    const provider = vi.fn<typeof fetch>().mockResolvedValue(reply(['b', 'a']));
    const url = await serve({ enabled: true, apiKey: 'synthetic-test-key', fetcher: provider, now: () => 1000 });
    const response = await post(url);
    expect(await response.json()).toEqual({ exerciseIds: ['b', 'a'], provider: 'OpenAI' });
    const sent = JSON.parse(String(provider.mock.calls[0]![1]?.body)) as { messages: { content: string }[]; store: boolean };
    expect(JSON.parse(sent.messages[1]!.content)).toEqual(body);
    expect(sent.store).toBe(false);
    expect((await post(url)).status).toBe(429);
    expect(provider).toHaveBeenCalledTimes(1);
  });
  it('rejects unknown IDs, duplicates and provider failure with no automatic retry', async () => {
    for (const selected of [['invented'], ['a', 'a']]) {
      const provider = vi.fn<typeof fetch>().mockResolvedValue(reply(selected));
      const url = await serve({ enabled: true, apiKey: 'synthetic-test-key', fetcher: provider });
      expect((await post(url)).status).toBe(502);
      expect(provider).toHaveBeenCalledTimes(1);
    }
    const provider = vi.fn<typeof fetch>().mockRejectedValue(new Error('Synthetic provider outage'));
    const url = await serve({ enabled: true, apiKey: 'synthetic-test-key', fetcher: provider });
    expect((await post(url)).status).toBe(502);
    expect(provider).toHaveBeenCalledTimes(1);
  });
});
