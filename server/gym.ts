import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { Router, json } from 'express';
import type { RequestHandler } from 'express';
import { z } from 'zod';
import { fitnessProfileSchema, gymInputSchema, gymSchema, memberSchema } from '../shared/gym.js';
import { isLocalOwnerRequest } from './local-session.js';

const savedMember = memberSchema.extend({ tokenHash: z.string() });
const dataSchema = z.strictObject({ gym: gymSchema.nullable(), members: z.array(savedMember).max(500) });
const hash = (token: string) => createHash('sha256').update(token).digest('hex');
export function gymStore(file?: string) {
  let data = file && existsSync(file) ? dataSchema.parse(JSON.parse(readFileSync(file, 'utf8'))) : dataSchema.parse({ gym: null, members: [] });
  function commit(next: typeof data) {
    if (file) {
      mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
      writeFileSync(`${file}.tmp`, JSON.stringify(next), { mode: 0o600 });
      renameSync(`${file}.tmp`, file);
    }
    data = next;
  }
  const router = Router();
  const owner: RequestHandler = (req, res, next) => {
    if (!isLocalOwnerRequest(req, req.method !== 'GET') || req.get('X-GymFlow-Local') !== '1') { res.sendStatus(403); return; }
    next();
  };
  const publicMember = (member: z.infer<typeof savedMember>) => memberSchema.parse({ id: member.id, profile: member.profile, joinedAt: member.joinedAt, active: member.active });
  router.get('/gym', (_req, res) => { res.json({ gym: data.gym }); });
  router.put('/gym', owner, json({ limit: '2kb' }), (req, res) => {
    const parsed = gymInputSchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: 'Enter a gym name and a location up to 160 characters.' }); return; }
    const gym = { ...(data.gym ?? { id: randomUUID(), joinCode: randomBytes(12).toString('hex'), createdAt: Date.now() }), ...parsed.data };
    commit({ ...data, gym }); res.json({ gym });
  });
  router.post('/join', json({ limit: '16kb' }), (req, res) => {
    const parsed = z.strictObject({ joinCode: z.string(), profile: fitnessProfileSchema }).safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: 'Check your fitness profile.' }); return; }
    if (!data.gym || parsed.data.joinCode !== data.gym.joinCode) { res.status(404).json({ error: 'This gym link is no longer valid. Scan the owner’s current QR code.' }); return; }
    if (data.members.length >= 500) { res.status(409).json({ error: 'The local demo membership limit has been reached.' }); return; }
    const token = randomBytes(32).toString('hex');
    const member = { id: randomUUID(), profile: parsed.data.profile, joinedAt: Date.now(), active: true, tokenHash: hash(token) };
    commit({ ...data, members: [...data.members, member] });
    res.status(201).json({ token, member: publicMember(member), gym: data.gym });
  });
  router.get('/members', owner, (_req, res) => { res.json({ members: data.members.map(publicMember) }); });
  router.patch('/members/:id', owner, json({ limit: '1kb' }), (req, res) => {
    const parsed = z.strictObject({ active: z.boolean() }).safeParse(req.body);
    if (!parsed.success) { res.sendStatus(400); return; }
    if (!data.members.some((member) => member.id === req.params.id)) { res.sendStatus(404); return; }
    commit({ ...data, members: data.members.map((member) => member.id === req.params.id ? { ...member, active: parsed.data.active } : member) });
    res.json({ members: data.members.map(publicMember) });
  });
  const self: RequestHandler = (req, res, next) => {
    const token = req.get('Authorization')?.replace(/^Bearer /, '') ?? '';
    const member = data.members.find((item) => item.tokenHash === hash(token));
    if (!member || !member.active) { res.status(401).json({ error: 'Your membership is unavailable. Ask the owner to reactivate it or join again.' }); return; }
    res.locals.memberId = member.id; next();
  };
  router.get('/me', self, (_req, res) => { res.json({ member: publicMember(data.members.find((member) => member.id === res.locals.memberId)!), gym: data.gym }); });
  router.put('/me', self, json({ limit: '16kb' }), (req, res) => {
    const parsed = fitnessProfileSchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: 'Check your fitness profile.' }); return; }
    const member = { ...data.members.find((item) => item.id === res.locals.memberId)!, profile: parsed.data };
    commit({ ...data, members: data.members.map((item) => item.id === member.id ? member : item) });
    res.json({ member: publicMember(member), gym: data.gym });
  });
  const authorizeAi: RequestHandler = (req, res, next) => {
    if (req.method === 'GET' || (isLocalOwnerRequest(req) && req.get('X-GymFlow-Local') === '1')) { next(); return; }
    self(req, res, next);
  };
  return { router, gym: () => data.gym, authorizeAi };
}
