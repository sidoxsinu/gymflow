import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { Router, json } from 'express';
import type { RequestHandler } from 'express';
import { z } from 'zod';
import { equipmentConfigSchema, workoutPlanSchema } from '../shared/domain.js';
import type { EquipmentConfig, WorkoutPlan } from '../shared/domain.js';
import { fitnessProfileSchema, gymInputSchema, gymSchema, memberSchema } from '../shared/gym.js';
import { deriveGymOwnerToken, isHostedDeployment, isOwnerAuthorized, isSameOriginHostedRequest, isLocalOwnerRequest } from './local-session.js';
import { clientIp, createRateLimiter } from './rate-limit.js';
import type { SupabaseBridge } from './supabase.js';
import { createOwnerSession, makeOwnerAccount, normalizeOwnerEmail, ownerIdFromSession, publicOwner, verifyOwnerPassword } from './owner-auth.js';

const savedMember = memberSchema.extend({ tokenHash: z.string() });
const dataSchema = z.strictObject({ gym: gymSchema.nullable(), members: z.array(savedMember).max(500) });
const ownerDataSchema = z.array(z.object({ id: z.string().uuid(), email: z.string().email(), displayName: z.string(), gymId: z.string().uuid().nullable(), passwordHash: z.string(), createdAt: z.number() })).max(10_000);
const hash = (token: string) => createHash('sha256').update(token).digest('hex');
export function gymStore(file?: string, supabase?: SupabaseBridge, options: { analyzerToken?: string } = {}) {
  let data = file && existsSync(file) ? dataSchema.parse(JSON.parse(readFileSync(file, 'utf8'))) : dataSchema.parse({ gym: null, members: [] });
  // The earlier hackathon fixture was intentionally local-only. Never restore it as a real owner workspace.
  if (data.gym?.name === 'GymFlow Demo Studio' && data.gym.location.toLowerCase().includes('hackathon demo')) {
    data = { gym: null, members: [] };
  }
  const configFile = file ? resolve(dirname(file), 'config.json') : undefined;
  const workoutsFile = file ? resolve(dirname(file), 'workouts.json') : undefined;
  const ownersFile = file ? resolve(dirname(file), 'owners.json') : undefined;
  let owners = ownersFile && existsSync(ownersFile)
    ? (() => { try { return ownerDataSchema.parse(JSON.parse(readFileSync(ownersFile, 'utf8'))); } catch { return []; } })()
    : [];
  let ownerConfig: EquipmentConfig | null = configFile && existsSync(configFile)
    ? (() => { try { return equipmentConfigSchema.parse(JSON.parse(readFileSync(configFile, 'utf8'))); } catch { return null; } })()
    : null;
  if (ownerConfig?.gymName === 'Interactive Demo Gym' || ownerConfig?.equipment.some((item) => ['M001', 'M002', 'M003', 'M004'].includes(item.id))) {
    ownerConfig = null;
  }
  let localWorkouts: Record<string, WorkoutPlan[]> = workoutsFile && existsSync(workoutsFile)
    ? (() => { try { return JSON.parse(readFileSync(workoutsFile, 'utf8')) as Record<string, WorkoutPlan[]>; } catch { return {}; } })()
    : {};
  const joinLimiter = createRateLimiter({ windowMs: 15 * 60_000, max: 15 });
  const gymCreateLimiter = createRateLimiter({ windowMs: 60 * 60_000, max: 10 });
  const workoutLimiter = createRateLimiter({ windowMs: 15 * 60_000, max: 60 });
  function writeAtomic(target: string | undefined, value: unknown) {
    if (!target) return;
    try {
      mkdirSync(dirname(target), { recursive: true, mode: 0o700 });
      writeFileSync(`${target}.tmp`, JSON.stringify(value), { mode: 0o600 });
      renameSync(`${target}.tmp`, target);
    } catch { /* Read-only serverless runtimes persist via Supabase instead of local disk. */ }
  }
  function commit(next: typeof data) {
    writeAtomic(file, next);
    data = next;
  }
  function commitOwners(next: typeof owners) { writeAtomic(ownersFile, next); owners = next; }
  async function loadOwnerByEmail(email: string) {
    const normalized = normalizeOwnerEmail(email);
    const local = owners.find((item) => item.email === normalized);
    if (local) return local;
    return supabase?.configured ? await supabase.loadOwnerByEmail(normalized) : null;
  }
  async function loadOwnerById(id: string) {
    const local = owners.find((item) => item.id === id);
    if (local) return local;
    return supabase?.configured ? await supabase.loadOwnerById(id) : null;
  }
  async function ownerFromRequest(req: Parameters<RequestHandler>[0]) {
    const header = req.get('Authorization')?.replace(/^Bearer /, '') ?? '';
    const ownerId = ownerIdFromSession(header, options.analyzerToken ?? '');
    if (!ownerId) return null;
    return loadOwnerById(ownerId);
  }
  async function selectOwnerGym(owner: Awaited<ReturnType<typeof loadOwnerById>>) {
    if (!owner?.gymId || data.gym?.id === owner.gymId) return;
    if (!supabase?.configured) return;
    const found = await supabase.loadGymById(owner.gymId);
    if (found) { commit({ gym: found.gym, members: found.members }); ownerConfig = await supabase.loadGymConfig(found.gym.id); }
  }
  let lastSyncAt = 0;
  async function syncFromSupabase(force = false) {
    if (!supabase?.configured) return;
    // Anonymous requests must never receive whichever gym happened to be created most recently.
    if (!data.gym) return;
    if (!force && data.gym && Date.now() - lastSyncAt < 5_000) return;
    lastSyncAt = Date.now();
    const remote = await supabase.loadGymById(data.gym.id);
    if (remote) {
      commit({ gym: remote.gym, members: remote.members });
    } else if (data.gym) {
      await supabase.upsertGym(data.gym);
      for (const member of data.members) await supabase.upsertMember(data.gym.id, member);
    }
  }
  const initialSync = syncFromSupabase(true).catch(() => undefined);
  async function ensureReady(forceRefresh = false) {
    await initialSync;
    if (forceRefresh && supabase?.configured && process.env.VERCEL === '1') {
      await syncFromSupabase(false);
    }
  }
  const router = Router();
  const owner: RequestHandler = async (req, res, next) => {
    const account = await ownerFromRequest(req);
    if (account) {
      await selectOwnerGym(account);
      const requestedGymId = req.get('X-Gym-Id') || account.gymId;
      if (account.gymId && requestedGymId !== account.gymId) { res.sendStatus(403); return; }
      res.locals.owner = account; next(); return;
    }
    const requestedGymId = req.get('X-Gym-Id') || data.gym?.id;
    if (!isOwnerAuthorized(req, { analyzerToken: options.analyzerToken, gymId: requestedGymId, requireOrigin: req.method !== 'GET' }) || req.get('X-GymFlow-Local') !== '1') {
      res.sendStatus(403);
      return;
    }
    next();
  };
  const publicMember = (member: z.infer<typeof savedMember>) => memberSchema.parse({ id: member.id, profile: member.profile, joinedAt: member.joinedAt, active: member.active });
  router.get('/gym', async (req, res) => {
    await ensureReady(true);
    const join = typeof req.query.join === 'string' ? req.query.join.trim() : '';
    const id = typeof req.query.id === 'string' ? req.query.id.trim() : '';
    const account = await ownerFromRequest(req);
    if (id && !account && !isLocalOwnerRequest(req, false)) { res.sendStatus(403); return; }
    if (account) await selectOwnerGym(account);
    if (join && data.gym?.joinCode !== join && supabase?.configured) {
      const found = await supabase.loadGymByJoinCode(join);
      if (found) commit({ gym: found.gym, members: found.members });
      else { res.json({ gym: null }); return; }
    } else if (id && data.gym?.id !== id && supabase?.configured) {
      const found = await supabase.loadGymById(id);
      if (found) commit({ gym: found.gym, members: found.members });
      else { res.json({ gym: null }); return; }
    }
    // A bare request is intentionally empty. Owners restore by id; members arrive with a join code.
    res.json({ gym: join || id ? data.gym : null });
  });
  router.post('/gyms', json({ limit: '2kb' }), async (req, res) => {
    const account = await ownerFromRequest(req);
    if (!account && !isLocalOwnerRequest(req, true)) { res.status(401).json({ error: 'Sign in to create and manage a gym.' }); return; }
    const limit = gymCreateLimiter.consume(clientIp(req));
    if (!limit.allowed) { res.status(429).json({ error: `Too many gyms created recently. Wait ${limit.retryAfterSec}s.` }); return; }
    await ensureReady();
    const parsed = gymInputSchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: 'Enter a gym name and a location up to 160 characters.' }); return; }
    const gym = { id: randomUUID(), joinCode: randomBytes(12).toString('hex'), createdAt: Date.now(), ...parsed.data };
    commit({ gym, members: [] });
    ownerConfig = null;
    await supabase?.upsertGym(gym);
    if (account) {
      const updated = { ...account, gymId: gym.id };
      commitOwners(owners.some((item) => item.id === updated.id) ? owners.map((item) => item.id === updated.id ? updated : item) : [...owners, updated]);
      await supabase?.upsertOwner(updated);
    }
    const ownerToken = deriveGymOwnerToken(gym.id, options.analyzerToken ?? '');
    res.status(201).json({ gym, ownerToken });
  });
  router.put('/gym', owner, json({ limit: '2kb' }), async (req, res) => {
    await ensureReady();
    const parsed = gymInputSchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: 'Enter a gym name and a location up to 160 characters.' }); return; }
    const gym = { ...(data.gym ?? { id: randomUUID(), joinCode: randomBytes(12).toString('hex'), createdAt: Date.now() }), ...parsed.data };
    commit({ ...data, gym });
    await supabase?.upsertGym(gym);
    const account = res.locals.owner as Awaited<ReturnType<typeof loadOwnerById>> | undefined;
    if (account && account.gymId !== gym.id) {
      const updated = { ...account, gymId: gym.id };
      commitOwners(owners.some((item) => item.id === updated.id) ? owners.map((item) => item.id === updated.id ? updated : item) : [...owners, updated]);
      await supabase?.upsertOwner(updated);
    }
    const ownerToken = deriveGymOwnerToken(gym.id, options.analyzerToken ?? '');
    res.json({ gym, ownerToken });
  });
  router.post('/join', json({ limit: '16kb' }), async (req, res) => {
    const limit = joinLimiter.consume(clientIp(req));
    if (!limit.allowed) { res.status(429).json({ error: `Too many join attempts. Wait ${limit.retryAfterSec}s and try again.` }); return; }
    await ensureReady(true);
    const parsed = z.strictObject({ joinCode: z.string(), profile: fitnessProfileSchema }).safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: 'Check your fitness profile.' }); return; }
    if (data.gym?.joinCode !== parsed.data.joinCode && supabase?.configured) {
      const found = await supabase.loadGymByJoinCode(parsed.data.joinCode);
      if (found) commit({ gym: found.gym, members: found.members });
    }
    if (!data.gym || parsed.data.joinCode !== data.gym.joinCode) { res.status(404).json({ error: 'This gym link is no longer valid. Scan the owner’s current QR code.' }); return; }
    if (data.members.length >= 500) { res.status(409).json({ error: 'The local demo membership limit has been reached.' }); return; }
    const token = randomBytes(32).toString('hex');
    const member = { id: randomUUID(), profile: parsed.data.profile, joinedAt: Date.now(), active: true, tokenHash: hash(token) };
    commit({ ...data, members: [...data.members, member] });
    await supabase?.upsertMember(data.gym.id, member);
    res.status(201).json({ token, member: publicMember(member), gym: data.gym });
  });
  router.get('/members', owner, async (_req, res) => { await ensureReady(true); res.json({ members: data.members.map(publicMember) }); });
  router.patch('/members/:id', owner, json({ limit: '1kb' }), async (req, res) => {
    await ensureReady(true);
    const parsed = z.strictObject({ active: z.boolean() }).safeParse(req.body);
    if (!parsed.success) { res.sendStatus(400); return; }
    if (!data.members.some((member) => member.id === req.params.id)) { res.sendStatus(404); return; }
    commit({ ...data, members: data.members.map((member) => member.id === req.params.id ? { ...member, active: parsed.data.active } : member) });
    await supabase?.updateMemberActive(String(req.params.id), parsed.data.active);
    res.json({ members: data.members.map(publicMember) });
  });
  const self: RequestHandler = async (req, res, next) => {
    await ensureReady();
    const token = req.get('Authorization')?.replace(/^Bearer /, '') ?? '';
    let member = data.members.find((item) => item.tokenHash === hash(token));
    if (!member && token && supabase?.configured) {
      await syncFromSupabase(true);
      member = data.members.find((item) => item.tokenHash === hash(token));
    }
    if (!member || !member.active) { res.status(401).json({ error: 'Your membership is unavailable. Ask the owner to reactivate it or join again.' }); return; }
    res.locals.memberId = member.id; next();
  };
  router.get('/me', self, (_req, res) => { res.json({ member: publicMember(data.members.find((member) => member.id === res.locals.memberId)!), gym: data.gym }); });
  router.put('/me', self, json({ limit: '16kb' }), (req, res) => {
    const parsed = fitnessProfileSchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: 'Check your fitness profile.' }); return; }
    const member = { ...data.members.find((item) => item.id === res.locals.memberId)!, profile: parsed.data };
    commit({ ...data, members: data.members.map((item) => item.id === member.id ? member : item) });
    if (data.gym) void supabase?.upsertMember(data.gym.id, member);
    res.json({ member: publicMember(member), gym: data.gym });
  });
  router.get('/owner/config', owner, async (_req, res) => {
    if (!ownerConfig && data.gym && supabase?.configured) {
      ownerConfig = await supabase.loadGymConfig(data.gym.id);
    }
    res.json({ config: ownerConfig });
  });
  router.put('/owner/config', owner, json({ limit: '128kb' }), (req, res) => {
    const parsed = equipmentConfigSchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: 'Invalid equipment configuration.' }); return; }
    ownerConfig = parsed.data;
    writeAtomic(configFile, ownerConfig);
    if (data.gym) void supabase?.saveGymConfig(data.gym.id, ownerConfig);
    res.json({ config: ownerConfig });
  });
  router.get('/owner/events', owner, async (_req, res) => {
    const events = data.gym && supabase?.configured ? await supabase.loadEquipmentEvents(data.gym.id) : [];
    res.json({ events });
  });
  router.get('/workouts', self, async (_req, res) => {
    const memberId = String(res.locals.memberId);
    let workouts = localWorkouts[memberId] ?? [];
    if (supabase?.configured) {
      const remote = await supabase.loadWorkoutSessions(memberId);
      if (remote.length > workouts.length) workouts = remote;
    }
    res.json({ workouts });
  });
  router.post('/workouts', self, json({ limit: '64kb' }), async (req, res) => {
    const limit = workoutLimiter.consume(clientIp(req));
    if (!limit.allowed) { res.status(429).json({ error: 'Too many workout sync requests. Your local log is preserved.' }); return; }
    const parsed = workoutPlanSchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: 'Invalid workout session.' }); return; }
    const memberId = String(res.locals.memberId);
    const existing = localWorkouts[memberId] ?? [];
    const next = [parsed.data, ...existing.filter((item) => item.id !== parsed.data.id)].slice(0, 50);
    localWorkouts = { ...localWorkouts, [memberId]: next };
    writeAtomic(workoutsFile, localWorkouts);
    await supabase?.upsertWorkoutSession(data.gym?.id ?? null, memberId, parsed.data);
    res.status(201).json({ workouts: next });
  });
  const authorizeAi: RequestHandler = (req, res, next) => {
    if (req.method === 'GET' || (isOwnerAuthorized(req, { analyzerToken: options.analyzerToken, gymId: req.get('X-Gym-Id') || data.gym?.id }) && req.get('X-GymFlow-Local') === '1')) { next(); return; }
    void ownerFromRequest(req).then(async (account) => {
      if (account) { await selectOwnerGym(account); res.locals.owner = account; next(); return; }
      if (req.get('Authorization')?.startsWith('Bearer ')) { void self(req, res, next); return; }
      // Home workout users without a gym membership can still invoke rate-limited AI generation from same-origin.
      if (isLocalOwnerRequest(req, true) || (isHostedDeployment() && isSameOriginHostedRequest(req, true))) { next(); return; }
      void self(req, res, next);
    }).catch(() => res.sendStatus(401));
  };
  router.post('/auth/register', json({ limit: '4kb' }), async (req, res) => {
    if (!isLocalOwnerRequest(req, true) && !isSameOriginHostedRequest(req, true)) { res.sendStatus(403); return; }
    const parsed = z.strictObject({ email: z.string().email().max(254), password: z.string().min(6).max(128), displayName: z.string().trim().min(1).max(80) }).safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: 'Use a valid email, a name and a password of at least 6 characters. No symbols are required.' }); return; }
    const email = normalizeOwnerEmail(parsed.data.email);
    if (await loadOwnerByEmail(email)) { res.status(409).json({ error: 'An owner account already exists for this email. Sign in instead.' }); return; }
    const account = makeOwnerAccount(email, parsed.data.password, parsed.data.displayName);
    commitOwners([...owners, account]); await supabase?.upsertOwner(account);
    res.status(201).json({ token: createOwnerSession(account.id, options.analyzerToken ?? ''), owner: publicOwner(account) });
  });
  router.post('/auth/login', json({ limit: '4kb' }), async (req, res) => {
    if (!isLocalOwnerRequest(req, true) && !isSameOriginHostedRequest(req, true)) { res.sendStatus(403); return; }
    const parsed = z.strictObject({ email: z.string().email().max(254), password: z.string().min(1).max(128) }).safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: 'Enter your account email and password.' }); return; }
    const account = await loadOwnerByEmail(parsed.data.email);
    if (!account || !verifyOwnerPassword(parsed.data.password, account.passwordHash)) { res.status(401).json({ error: 'Email or password is incorrect.' }); return; }
    res.json({ token: createOwnerSession(account.id, options.analyzerToken ?? ''), owner: publicOwner(account) });
  });
  router.get('/auth/me', async (req, res) => {
    const account = await ownerFromRequest(req);
    if (!account) { res.status(401).json({ error: 'Sign in required.' }); return; }
    res.json({ owner: publicOwner(account) });
  });
  return { router, gym: () => data.gym, ensureReady, authorizeAi, ownerFromRequest };
}
