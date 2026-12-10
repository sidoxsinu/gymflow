import { createHash, timingSafeEqual } from 'node:crypto';
import { resolve } from 'node:path';
import express from 'express';
import type { ErrorRequestHandler, Response } from 'express';
import { ageMachines, analyzerSnapshotSchema, PRODUCER_TTL_MS, SSE_HEARTBEAT_MS } from '../shared/api.js';
import type { Snapshot } from '../shared/api.js';
import { createRelay, ProducerConflict } from './relay.js';
import type { Relay } from './relay.js';
import { getModelAsset, validModelFile } from './model.js';
import { demoLatency } from './demo-latency.js';
import {
  deriveCameraPairToken,
  isHostedDeployment,
  isLocalOwnerRequest,
  isOwnerAuthorized,
  isSameOriginHostedRequest,
  matchesSecret,
  publicMemberUrls,
  resolvePublicOrigin,
} from './local-session.js';
import { clientIp, createRateLimiter } from './rate-limit.js';
import qrcode from 'qrcode-generator';
import { gymStore } from './gym.js';
import { createVisionRouter } from './vision.js';
import { createWorkoutAiRouter } from './workout-ai.js';
import { createAdviceRouter } from './advice.js';
import { createSupabaseBridge } from './supabase.js';
import { createExerciseRouter } from './exercises.js';

export interface AppOptions {
  token: string; relay?: Relay; staticDirectory?: string;
  heartbeatMs?: number; tickMs?: number; maxClients?: number;
  demoMeasurements?: boolean;
  gymDataFile?: string;
}

export function createApp(options: AppOptions) {
  if (!/^[A-Za-z0-9_-]{32,256}$/.test(options.token)) throw new Error('ANALYZER_TOKEN must be 32–256 URL-safe characters. Run npm run env:init.');
  const expectedToken = createHash('sha256').update(options.token).digest();
  const app = express();
  const hosted = isHostedDeployment();
  if (hosted) app.set('trust proxy', 1);
  const relay = options.relay ?? createRelay();
  const supabase = createSupabaseBridge();
  const gym = gymStore(options.gymDataFile, supabase, { analyzerToken: options.token });
  const clients = new Set<Response>();
  const authFailureLimiter = createRateLimiter({ windowMs: 15 * 60_000, max: 10 });
  function applyFreshness(snapshot: Snapshot): Snapshot {
    const elapsed = Math.max(0, Date.now() - snapshot.serverTime);
    const producerAgeMs = snapshot.producerAgeMs === null ? null : snapshot.producerAgeMs + elapsed;
    const analyzerOnline = snapshot.analyzerOnline && producerAgeMs !== null && producerAgeMs < PRODUCER_TTL_MS;
    return {
      ...snapshot,
      serverTime: Date.now(),
      producerAgeMs,
      analyzerOnline,
      machines: ageMachines(snapshot.machines, elapsed, analyzerOnline),
    };
  }
  async function currentSnapshot(): Promise<Snapshot> {
    const localSnap = relay.snapshot();
    if (!hosted || !supabase.configured) return localSnap;
    await gym.ensureReady();
    const currentGym = gym.gym();
    if (!currentGym) return localSnap;
    const remote = await supabase.loadRelaySnapshot(currentGym.id);
    if (!remote) return localSnap;
    if (localSnap.sessionId === remote.sessionId && localSnap.revision >= remote.revision) return localSnap;
    return applyFreshness(remote);
  }
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.set({ 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
      'Permissions-Policy': 'camera=(self), microphone=()',
      'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'" });
    next();
  });
  app.use('/api', (_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  const measurement = options.demoMeasurements ? demoLatency(relay) : null;
  if (measurement) app.use('/api/demo/latency', measurement.router);
  app.use('/api', gym.router);
  app.use('/api/exercises', createExerciseRouter());
  app.use('/api/local/vision', createVisionRouter({ analyzerToken: options.token, getGymId: () => gym.gym()?.id }));
  app.use('/api/workout-ai', gym.authorizeAi, createWorkoutAiRouter());
  app.use('/api/advice', gym.authorizeAi, createAdviceRouter());
  app.get('/api/integrations', async (_req, res) => {
    const supabaseConnected = supabase.configured ? await supabase.ping() : false;
    res.json({
      supabase: { configured: supabase.configured, connected: supabaseConnected, urlHost: supabase.urlHost },
      openai: {
        visionEnabled: process.env.VISION_ENABLED === '1' && Boolean(process.env.OPENAI_API_KEY),
        workoutEnabled: process.env.WORKOUT_AI_ENABLED === '1' && Boolean(process.env.OPENAI_API_KEY),
      },
      exerciseDb: { provider: 'wger+curated' },
      hostedDemo: hosted,
      ownerAuthRequired: hosted,
    });
  });
  let persistedEventCount = 0;
  const unsubscribeSupabase = supabase.configured ? relay.subscribe(() => {
    const currentGym = gym.gym();
    if (!currentGym) return;
    const allEvents = relay.events();
    if (allEvents.length > persistedEventCount) {
      const fresh = allEvents.slice(persistedEventCount);
      persistedEventCount = allEvents.length;
      for (const event of fresh) void supabase.recordEquipmentEvent(currentGym.id, event);
    }
  }) : () => {};
  // Local machine possession or a signed hosted owner session is the owner boundary. Members never receive the analyzer key.
  // Exact Host/Origin + a non-simple header block DNS rebinding and cross-site browser requests.
  app.post('/api/local/session', express.json({ limit: '4kb' }), async (req, res) => {
    if (req.get('X-GymFlow-Local') !== '1') { res.sendStatus(403); return; }
    const urls = publicMemberUrls(req.socket.localPort ?? 8787, req);
    if (isLocalOwnerRequest(req)) {
      res.json({ token: options.token, memberUrls: urls, authRequired: false, authorized: true });
      return;
    }
    if (!hosted || !isSameOriginHostedRequest(req, true)) { res.sendStatus(403); return; }
    await gym.ensureReady();
    const account = await gym.ownerFromRequest(req);
    if (account) {
      const requestedGymId = req.get('X-Gym-Id');
      if (requestedGymId && account.gymId && requestedGymId !== account.gymId) { res.sendStatus(403); return; }
      res.json({ token: options.token, memberUrls: urls, authRequired: true, authorized: true });
      return;
    }
    const requestedGymId = req.get('X-Gym-Id') || gym.gym()?.id;
    const ownerTokenHeader = req.get('X-Owner-Token');
    const expectedPasscode = (process.env.OWNER_PASSCODE ?? '').trim();
    const provided = req.get('X-Owner-Passcode') ?? (typeof (req.body as { passcode?: unknown } | undefined)?.passcode === 'string' ? (req.body as { passcode: string }).passcode : '');
    const validGymToken = Boolean(requestedGymId && ownerTokenHeader && isOwnerAuthorized(req, { analyzerToken: options.token, gymId: requestedGymId }));
    if (validGymToken || (expectedPasscode && matchesSecret(provided, expectedPasscode))) {
      res.json({ token: options.token, memberUrls: urls, authRequired: true, authorized: true });
      return;
    }
    const limit = authFailureLimiter.consume(clientIp(req));
    if (!limit.allowed) {
      res.status(429).json({ error: `Too many passcode attempts. Try again in ${limit.retryAfterSec}s.`, authRequired: true, authorized: false });
      return;
    }
    res.status(401).json({ error: 'Sign in or create an owner account to publish live camera availability.', authRequired: true, authorized: false });
  });
  app.get('/api/local/member-urls', (req, res) => {
    const requireOrigin = Boolean(req.headers.origin);
    if (!isLocalOwnerRequest(req, requireOrigin) && !isSameOriginHostedRequest(req, requireOrigin)) { res.sendStatus(403); return; }
    res.json({ memberUrls: publicMemberUrls(req.socket.localPort ?? 8787, req) });
  });
  app.get('/api/local/member-qr.svg', async (req, res) => {
    if (!isLocalOwnerRequest(req, false) && !isSameOriginHostedRequest(req, false)) { res.sendStatus(403); return; }
    await gym.ensureReady(true);
    const url = req.query.url;
    const bases = publicMemberUrls(req.socket.localPort ?? 8787, req);
    const currentGym = gym.gym();
    const pairToken = currentGym ? deriveCameraPairToken(currentGym.id, options.token) : '';
    const pairOrigins = [
      ...bases.map((base) => new URL(base).origin),
      ...(resolvePublicOrigin(req) ? [resolvePublicOrigin(req)!] : []),
      ...(req.headers.host ? [`http://${req.headers.host}`] : []),
    ];
    const cameraPairUrls = currentGym
      ? [...new Set(pairOrigins)].map((orig) => `${orig}/camera?gym=${encodeURIComponent(currentGym.id)}&pair=${encodeURIComponent(pairToken)}`)
      : [];
    const allowed = [
      ...bases,
      ...bases.map((base) => `${base}?join=${currentGym?.joinCode ?? ''}`),
      ...cameraPairUrls,
    ];
    if (typeof url !== 'string' || !allowed.includes(url)) { res.sendStatus(400); return; }
    const qr = qrcode(0, 'M'); qr.addData(url); qr.make();
    res.type('image/svg+xml').send(qr.createSvgTag({ cellSize: 4, margin: 16, scalable: true }));
  });
  app.post('/api/local/camera-pair', async (req, res) => {
    await gym.ensureReady(true);
    const ownerAccount = await gym.ownerFromRequest(req);
    const currentGymId = req.get('X-Gym-Id') || ownerAccount?.gymId || gym.gym()?.id;
    const ownerMatchesGym = Boolean(ownerAccount && (!ownerAccount.gymId || ownerAccount.gymId === currentGymId));
    if (req.get('X-GymFlow-Local') !== '1' || (!ownerMatchesGym && !isOwnerAuthorized(req, { analyzerToken: options.token, gymId: currentGymId }))) {
      res.sendStatus(403);
      return;
    }
    if (!currentGymId) {
      res.status(400).json({ error: 'Create or select your gym first to pair another device.' });
      return;
    }
    const baseMember = publicMemberUrls(req.socket.localPort ?? 8787, req)[0];
    const origin = baseMember ? new URL(baseMember).origin : (resolvePublicOrigin(req) ?? (req.headers.host ? `http://${req.headers.host}` : ''));
    if (!origin) { res.status(400).json({ error: 'Public or private network URL unavailable.' }); return; }
    const pairToken = deriveCameraPairToken(currentGymId, options.token);
    const pairUrl = `${origin}/camera?gym=${encodeURIComponent(currentGymId)}&pair=${encodeURIComponent(pairToken)}`;
    res.json({ pairUrl, qrSvgUrl: `/api/local/member-qr.svg?url=${encodeURIComponent(pairUrl)}` });
  });
  app.get('/api/health', (_req, res) => { res.json(relay.heartbeat()); });
  app.get('/api/snapshot', async (_req, res) => { res.json(await currentSnapshot()); });
  app.get('/api/model/:file', async (req, res) => {
    const file = req.params.file;
    if (!validModelFile(file)) { res.status(404).json({ error: 'Unknown model asset' }); return; }
    try {
      const asset = await getModelAsset(file);
      res.set('Cache-Control', 'public, max-age=86400').type(file === 'model.json' ? 'application/json' : 'application/octet-stream').send(asset);
    } catch {
      res.status(503).json({ error: 'Pretrained model unavailable. Connect the Mac to internet once, then retry model loading.' });
    }
  });
  app.post('/api/analyzer/snapshot', (req, res, next) => {
    const authorization = req.get('authorization') ?? '';
    const bearer = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
    const provided = createHash('sha256').update(bearer).digest();
    const gymId = req.get('X-Gym-Id') || gym.gym()?.id;
    const validMaster = timingSafeEqual(provided, expectedToken);
    const validCameraPair = Boolean(gymId && matchesSecret(bearer, deriveCameraPairToken(gymId, options.token)));
    if (!validMaster && !validCameraPair) { res.status(401).json({ error: 'Unauthorized analyzer' }); return; }
    // A custom bearer header is required; no cookies, wildcard CORS, or URL tokens.
    if (!req.is('application/json')) { res.status(415).json({ error: 'Expected application/json' }); return; }
    next();
  }, express.json({ limit: '64kb', strict: true, inflate: false }), async (req, res) => {
    const parsed = analyzerSnapshotSchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: 'Invalid sanitized snapshot' }); return; }
    try {
      const snapshot = relay.publish(parsed.data);
      if (supabase.configured) {
        await gym.ensureReady();
        const currentGym = gym.gym();
        if (currentGym) {
          if (hosted) await supabase.saveRelaySnapshot(currentGym.id, snapshot);
          else void supabase.saveRelaySnapshot(currentGym.id, snapshot);
        }
      }
      res.json({ sessionId: snapshot.sessionId, revision: snapshot.revision, serverTime: snapshot.serverTime });
    } catch (error) {
      if (error instanceof ProducerConflict) { res.status(409).json({ error: error.message }); return; }
      throw error;
    }
  });
  function send(res: Response, event: string, data: unknown, id?: string) {
    if (res.destroyed || res.writableEnded) return;
    // Drop slow clients instead of buffering unbounded state. Reconnect sends current state.
    if (!res.write(`${id ? `id: ${id}\n` : ''}event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)) res.end();
  }
  app.get('/api/events', async (req, res) => {
    if (clients.size >= (options.maxClients ?? 100)) { res.status(503).json({ error: 'Too many event clients' }); return; }
    res.status(200).set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.flushHeaders();
    res.write('retry: 2000\n\n');
    const initial = await currentSnapshot();
    let lastKey = `${initial.sessionId}:${initial.revision}:${initial.analyzerOnline}`;
    send(res, 'snapshot', initial, `${initial.sessionId}:${initial.revision}`);
    clients.add(res);
    const unsubscribe = relay.subscribe((snapshot) => send(res, 'snapshot', snapshot, `${snapshot.sessionId}:${snapshot.revision}`));
    const remoteSync = hosted && supabase.configured ? setInterval(() => {
      void currentSnapshot().then((latest) => {
        const key = `${latest.sessionId}:${latest.revision}:${latest.analyzerOnline}`;
        if (key !== lastKey) {
          lastKey = key;
          send(res, 'snapshot', latest, `${latest.sessionId}:${latest.revision}`);
        }
      }).catch(() => undefined);
    }, 1_500) : null;
    req.on('close', () => {
      unsubscribe();
      if (remoteSync) clearInterval(remoteSync);
      clients.delete(res);
    });
  });
  app.use('/api', (_req, res) => { res.status(404).json({ error: 'Unknown API route' }); });
  if (options.staticDirectory) {
    const staticDirectory = resolve(options.staticDirectory);
    app.use(express.static(staticDirectory, { index: false }));
    app.get(['/', '/exercises', '/camera', '/home', '/workout', '/plan', '/owner', '/owner/cameras', '/owner/equipment', '/owner/analytics', '/owner/members', '/owner/settings', '/owner/insights', '/setup'], (_req, res) => {
      res.set('Cache-Control', 'no-store').sendFile(resolve(staticDirectory, 'index.html'));
    });
  }
  app.use((_req, res) => { res.status(404).json({ error: 'Not found' }); });
  const errorHandler: ErrorRequestHandler = (error: unknown, _req, res, _next) => {
    void _next; // Express identifies error middleware by its four-argument signature.
    const status = typeof error === 'object' && error !== null && 'status' in error ? Number(error.status) : 500;
    const code = [400, 413, 415].includes(status) ? status : 500;
    res.status(code).json({ error: code === 413 ? 'Snapshot exceeds 64KB' : code === 500 ? 'Internal server error' : 'Invalid JSON request' });
  };
  app.use(errorHandler);
  const tick = setInterval(() => relay.tick(), options.tickMs ?? 250);
  const heartbeat = setInterval(() => {
    const data = relay.heartbeat();
    for (const client of clients) send(client, 'heartbeat', data);
  }, options.heartbeatMs ?? SSE_HEARTBEAT_MS);
  tick.unref(); heartbeat.unref();
  function close() {
    unsubscribeSupabase();
    measurement?.close();
    clearInterval(tick); clearInterval(heartbeat);
    for (const client of clients) client.end();
    clients.clear();
  }
  return { app, relay, close };
}
