import { once } from 'node:events';
import { request as httpRequest } from 'node:http';
import express from 'express';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createVisionRouter, equipmentSuggestionsSchema } from './vision.js';

const cleanup: (() => Promise<void>)[] = [];
afterEach(async () => { for (const stop of cleanup.splice(0)) await stop(); });
const syntheticImage = `data:image/jpeg;base64,${Buffer.from([0xff, 0xd8, 0xff, 0xd9]).toString('base64')}`;
async function start(options: Parameters<typeof createVisionRouter>[0] = {}) {
  const app = express(); app.use('/api/local/vision', createVisionRouter(options));
  const server = app.listen(0, '127.0.0.1'); await once(server, 'listening');
  const address = server.address(); if (!address || typeof address === 'string') throw new Error('Missing address');
  const base = `http://127.0.0.1:${address.port}`;
  cleanup.push(async () => { server.closeAllConnections(); await new Promise<void>((resolve) => server.close(() => resolve())); });
  const post = (body: unknown = { imageDataUrl: syntheticImage, consent: true }, headers: Record<string, string> = {}) => fetch(`${base}/api/local/vision`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: base, 'X-GymFlow-Local': '1', ...headers }, body: JSON.stringify(body),
  });
  return { base, post };
}
function completion(content = JSON.stringify({ suggestions: [{ name: 'Bench press', category: 'strength' }] })) {
  return Response.json({ choices: [{ finish_reason: 'stop', message: { content, refusal: null } }] });
}
describe('optional single-still equipment assistance', () => {
  it('makes no provider call without both deliberate enablement and a key', async () => {
    for (const options of [{ enabled: false, apiKey: 'synthetic-key' }, { enabled: true, apiKey: '' }]) {
      const fetcher = vi.fn<typeof fetch>(); const { base, post } = await start({ ...options, fetcher });
      expect(await (await fetch(`${base}/api/local/vision`)).json()).toMatchObject({ enabled: false });
      expect((await post()).status).toBe(503); expect(fetcher).not.toHaveBeenCalled();
    }
  });
  it('requires local same-origin opt-in and validated JPEG input before provider access', async () => {
    const fetcher = vi.fn<typeof fetch>(); const { base, post } = await start({ enabled: true, apiKey: 'synthetic-key', fetcher });
    expect((await post(undefined, { Origin: 'https://external.example' })).status).toBe(403);
    expect((await post(undefined, { 'X-GymFlow-Local': '' })).status).toBe(403);
    // Fetch normalizes Host; use a raw HTTP request to exercise the actual LAN-host rejection.
    const lanHostStatus = await new Promise<number>((resolve, reject) => {
      const request = httpRequest(`${base}/api/local/vision`, { method: 'POST', headers: {
        Host: '192.168.1.2', Origin: base, 'X-GymFlow-Local': '1', 'Content-Type': 'application/json',
      } }, (response) => { response.resume(); resolve(response.statusCode ?? 0); });
      request.on('error', reject); request.end(JSON.stringify({ imageDataUrl: syntheticImage, consent: true }));
    });
    expect(lanHostStatus).toBe(403);
    expect((await post({ imageDataUrl: syntheticImage, consent: false })).status).toBe(400);
    expect((await post({ imageDataUrl: 'https://external.example/private.jpg', consent: true })).status).toBe(400);
    expect((await post({ imageDataUrl: 'data:image/jpeg;base64,QUJDRA==', consent: true })).status).toBe(400);
    expect((await post({ imageDataUrl: 'x'.repeat(1_100_000), consent: true })).status).toBe(413);
    expect(fetcher).not.toHaveBeenCalled();
  });
  it('sends exactly one owner-approved still to the fixed provider and returns tentative bounded suggestions', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(completion());
    const { post } = await start({ enabled: true, apiKey: 'synthetic-key', fetcher });
    const response = await post(); expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ provider: 'OpenAI', suggestions: [{ name: 'Bench press', category: 'strength' }] });
    expect(fetcher).toHaveBeenCalledOnce();
    const [url, init] = fetcher.mock.calls[0]!;
    expect(url).toBe('https://api.openai.com/v1/chat/completions');
    const body = JSON.parse(String(init?.body));
    expect(body).toMatchObject({ model: 'gpt-4.1-mini', store: false, max_completion_tokens: 700 });
    expect(body.messages[1].content[1].image_url.url).toBe(syntheticImage);
    expect((await post()).status).toBe(429); expect(fetcher).toHaveBeenCalledOnce();
  });
  it.each(['{"suggestions":[{"name":"<bad>","category":"strength"}]}', '{"suggestions":[{"name":"Bench","category":"invented"}]}', 'not JSON'])('rejects invalid provider content without changing registry: %s', async (content) => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(completion(content));
    const { post } = await start({ enabled: true, apiKey: 'synthetic-key', fetcher });
    const response = await post(); expect(response.status).toBe(502);
    expect(await response.text()).not.toContain('synthetic-key'); expect(fetcher).toHaveBeenCalledOnce();
  });
  it('rejects unknown fields and oversized suggestion lists', () => {
    expect(equipmentSuggestionsSchema.safeParse({ suggestions: [], occupancy: 'available' }).success).toBe(false);
    expect(equipmentSuggestionsSchema.safeParse({ suggestions: Array.from({ length: 13 }, () => ({ name: 'Bench', category: 'strength' })) }).success).toBe(false);
  });
});
