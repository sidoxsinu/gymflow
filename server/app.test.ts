import { once } from 'node:events';
import type { Server } from 'node:http';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { payload } from '../shared/test-fixtures.js';
import { snapshotSchema } from '../shared/api.js';
import type { Snapshot } from '../shared/api.js';

const token = 'synthetic-test-token-never-a-real-secret';
const cleanup: (() => Promise<void>)[] = [];
afterEach(async () => { for (const stop of cleanup.splice(0)) await stop(); });
async function start(demoMeasurements = false) {
  const runtime = createApp({ token, heartbeatMs: 40, tickMs: 20, demoMeasurements });
  const server: Server = runtime.app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Missing test server address');
  const base = `http://127.0.0.1:${address.port}`;
  cleanup.push(async () => { runtime.close(); server.closeAllConnections(); await new Promise<void>((resolve) => server.close(() => resolve())); });
  return { ...runtime, base };
}
function post(base: string, body: unknown = payload(), authorization = `Bearer ${token}`) {
  return fetch(`${base}/api/analyzer/snapshot`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: authorization }, body: JSON.stringify(body) });
}
async function eventReader(base: string) {
  const controller = new AbortController();
  const response = await fetch(`${base}/api/events`, { signal: controller.signal });
  expect(response.headers.get('content-type')).toContain('text/event-stream');
  const reader = response.body!.getReader();
  cleanup.push(async () => { controller.abort(); await reader.cancel().catch(() => undefined); });
  const decoder = new TextDecoder();
  let buffer = '';
  return async function nextEvent(kind: string): Promise<unknown> {
    const timeout = setTimeout(() => controller.abort(), 2_000);
    try {
      while (true) {
        const end = buffer.indexOf('\n\n');
        if (end >= 0) {
          const message = buffer.slice(0, end); buffer = buffer.slice(end + 2);
          if (message.includes(`event: ${kind}\n`)) {
            const data = message.split('\n').find((line) => line.startsWith('data: '));
            if (data) return JSON.parse(data.slice(6)) as unknown;
          }
        } else {
          const { value, done } = await reader.read();
          if (done) throw new Error('Stream ended before expected event');
          buffer += decoder.decode(value, { stream: true });
        }
      }
    } finally { clearTimeout(timeout); }
  };
}
describe('actual HTTP and SSE plumbing', () => {
  it('automatically authorizes a same-origin loopback owner while rejecting cross-site and LAN-host attempts', async () => {
    const { base } = await start();
    const session = (headers: Record<string, string>) => fetch(`${base}/api/local/session`, { method: 'POST', headers });
    expect((await fetch(`${base}/api/local/session`)).status).toBe(404);
    expect((await session({})).status).toBe(403);
    expect((await session({ Origin: base })).status).toBe(403);
    expect((await session({ Origin: 'http://evil.example', 'X-GymFlow-Local': '1' })).status).toBe(403);
    expect((await session({ Host: '192.168.1.5:8791', Origin: 'http://192.168.1.5:8791', 'X-GymFlow-Local': '1' })).status).toBe(403);
    expect((await session({ Origin: base, 'X-GymFlow-Local': '1', 'Sec-Fetch-Site': 'cross-site' })).status).toBe(403);
    const response = await session({ Origin: base, 'X-GymFlow-Local': '1' });
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.has('access-control-allow-origin')).toBe(false);
    expect(await response.json()).toMatchObject({ token, memberUrls: expect.any(Array) });
    const urlsResponse = await fetch(`${base}/api/local/member-urls`);
    expect(urlsResponse.status).toBe(200);
    expect(await urlsResponse.json()).toMatchObject({ memberUrls: expect.any(Array) });
    expect((await fetch(`${base}/api/local/member-urls`, { headers: { Origin: 'http://evil.example' } })).status).toBe(403);
    expect((await fetch(`${base}/api/local/member-urls`, { headers: { 'Sec-Fetch-Site': 'cross-site' } })).status).toBe(403);
    expect((await fetch(`${base}/api/local/member-qr.svg?url=https://evil.example`)).status).toBe(400);
    expect((await post(base, payload(), '')).status).toBe(401);
    expect(JSON.stringify(await (await fetch(`${base}/api/snapshot`)).json())).not.toContain(token);
  });
  it('rejects unauthorized, malformed, oversized and private writes', async () => {
    const { base } = await start();
    expect((await post(base, payload(), '')).status).toBe(401);
    expect((await post(base, { ...payload(), rawVideo: 'forbidden' })).status).toBe(400);
    expect((await post(base, { padding: 'a'.repeat(66_000) })).status).toBe(413);
    expect((await fetch(`${base}/api/analyzer/snapshot`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: '{bad' })).status).toBe(400);
    expect((await fetch(`${base}/api/snapshot`)).headers.get('cache-control')).toBe('no-store');
  });
  it('delivers initial/current/reconnect snapshots and heartbeat over real sockets', async () => {
    const { base } = await start();
    const next = await eventReader(base);
    expect(await next('snapshot')).toMatchObject({ revision: 0, analyzerOnline: false });
    const beforePost = performance.now();
    expect((await post(base)).status).toBe(200);
    const received = snapshotSchema.parse(await next('snapshot'));
    const elapsed = performance.now() - beforePost;
    expect(received).toMatchObject({ revision: 1, mode: 'simulated', machines: [{ id: 'M001', status: 'available' }] });
    expect(elapsed).toBeLessThan(2_000);
    console.log(`Local POST-to-SSE latency upper bound: ${elapsed.toFixed(1)} ms (loopback, NOT physical iPhone)`);
    expect(await next('heartbeat')).toMatchObject({ sessionId: received.sessionId, analyzerOnline: true });
    const reconnect = await eventReader(base);
    expect(await reconnect('snapshot')).toMatchObject({ revision: 1, sessionId: received.sessionId });
    expect(JSON.stringify(received)).not.toContain(token);
    expect((await post(base)).status).toBe(409);
  });
  it('publishes stale UNKNOWN on the real timer with no further producer calls', async () => {
    const { base, relay } = await start();
    const next = await eventReader(base); await next('snapshot');
    await post(base, payload({ machines: [{ ...payload().machines[0]!, lastObservedAgeMs: 4_950 }] }));
    await next('snapshot');
    const expired = await next('snapshot') as Snapshot;
    expect(expired.machines[0]?.status).toBe('unknown');
    expect(relay.snapshot().machines[0]?.status).toBe('unknown');
  });
  it('rejects unknown API routes and never serves the dev preview in the relay', async () => {
    const { base } = await start();
    expect((await fetch(`${base}/api/owner/write`)).status).toBe(404);
    expect((await fetch(`${base}/__preview`)).status).toBe(404);
    expect((await fetch(`${base}/api/demo/latency`)).status).toBe(404);
  });
  it('measures only matching emitted revisions, deduplicates receipts and rejects private payloads', async () => {
    const { base, relay } = await start(true);
    const ack = (body: unknown) => fetch(`${base}/api/demo/latency/receipt`, { method: 'POST',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    await post(base);
    const snapshot = relay.snapshot();
    const receipt = { sessionId: snapshot.sessionId, revision: snapshot.revision, client: 'iphone' };
    expect((await ack({ ...receipt, rawVideo: 'forbidden' })).status).toBe(400);
    expect((await ack({ ...receipt, revision: snapshot.revision + 1 })).status).toBe(409);
    expect((await ack({ ...receipt, sessionId: '00000000-0000-4000-8000-000000000000' })).status).toBe(409);
    expect((await ack(receipt)).status).toBe(204);
    expect((await ack(receipt)).status).toBe(204);
    const report = await (await fetch(`${base}/api/demo/latency`)).json() as { samples: { client: string; renderRoundTripMs: number }[] };
    expect(report.samples).toHaveLength(1);
    expect(report.samples[0]?.client).toBe('iphone');
    expect(report.samples[0]?.renderRoundTripMs).toBeGreaterThanOrEqual(0);
    expect(relay.snapshot().revision).toBe(snapshot.revision);
  });
});
