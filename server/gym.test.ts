import { once } from 'node:events';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { createApp } from './app.js';

it('creates a persistent gym, joins a member, updates their profile and restricts owner controls', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'gymflow-members-'));
  const file = join(directory, 'gym.json');
  const runtime = createApp({ token: 'synthetic-gym-test-token-not-a-secret', gymDataFile: file });
  const server = runtime.app.listen(0, '127.0.0.1'); await once(server, 'listening');
  const address = server.address(); if (!address || typeof address === 'string') throw new Error('Missing address');
  const base = `http://127.0.0.1:${address.port}`;
  const owner = { Origin: base, 'X-GymFlow-Local': '1', 'Content-Type': 'application/json' };
  try {
    const emptyGym = await (await fetch(`${base}/api/gym`)).json();
    expect(emptyGym).toEqual({ gym: null });
    expect((await fetch(`${base}/api/gym`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Demo', location: '' }) })).status).toBe(403);
    const created = await (await fetch(`${base}/api/gym`, { method: 'PUT', headers: owner, body: JSON.stringify({ name: 'Flow Studio', location: 'Demo venue' }) })).json();
    expect(created.gym.name).toBe('Flow Studio');
    const profile = { displayName: 'Demo Member', goal: 'fitness', level: 'beginner', timeBudgetMinutes: 30, preferredEquipmentIds: [] };
    expect((await fetch(`${base}/api/join`, { method: 'POST', headers: owner, body: JSON.stringify({ joinCode: 'invalid', profile }) })).status).toBe(404);
    const joined = await (await fetch(`${base}/api/join`, { method: 'POST', headers: owner, body: JSON.stringify({ joinCode: created.gym.joinCode, profile }) })).json();
    expect(joined.member.profile.displayName).toBe('Demo Member');
    expect(readFileSync(file, 'utf8')).not.toContain(joined.token);
    const self = { 'Content-Type': 'application/json', Authorization: `Bearer ${joined.token}` };
    const updated = await (await fetch(`${base}/api/me`, { method: 'PUT', headers: self, body: JSON.stringify({ ...profile, goal: 'strength' }) })).json();
    expect(updated.member.profile.goal).toBe('strength');
    expect((await fetch(`${base}/api/members`, { headers: self })).status).toBe(403);
    const members = await (await fetch(`${base}/api/members`, { headers: owner })).json();
    expect(members.members).toHaveLength(1); expect(JSON.stringify(members)).not.toContain('tokenHash');
    await fetch(`${base}/api/members/${joined.member.id}`, { method: 'PATCH', headers: owner, body: JSON.stringify({ active: false }) });
    expect((await fetch(`${base}/api/me`, { headers: self })).status).toBe(401);
    const persisted = JSON.parse(readFileSync(file, 'utf8'));
    expect(persisted.gym.joinCode).toBe(created.gym.joinCode);
    expect(persisted.members[0].active).toBe(false);

    // Owner config & workout history endpoints + unauthorized rejection
    expect((await fetch(`${base}/api/owner/config`, { headers: self })).status).toBe(403);
    const configPayload = { version: 1, gymName: 'Flow Studio', equipment: [{ id: 'M1', name: 'Bench press', category: 'strength' }], cameras: [], zones: [] };
    expect((await fetch(`${base}/api/owner/config`, { method: 'PUT', headers: owner, body: JSON.stringify(configPayload) })).status).toBe(200);
    const readCfg = await (await fetch(`${base}/api/owner/config`, { headers: owner })).json();
    expect(readCfg.config.equipment[0].name).toBe('Bench press');

    await fetch(`${base}/api/members/${joined.member.id}`, { method: 'PATCH', headers: owner, body: JSON.stringify({ active: true }) });
    const plan = { version: 1, id: 'w-1', name: 'Full body', mode: 'gym', revision: 1, durationBudgetSec: 900, startedAtMs: 1000,
      exercises: [{ id: 'e1', name: 'Bench press', originalIndex: 0, eligibleEquipmentIds: ['M1'], durationSec: 180, sets: 3, reps: 10, restSec: 30, prerequisites: [], locked: false, state: 'completed', startedAtMs: 1000, completedAtMs: 2000, approvedAlternativeIds: [] }] };
    expect((await fetch(`${base}/api/workouts`, { method: 'POST', headers: self, body: JSON.stringify(plan) })).status).toBe(201);
    const loadedWorkouts = await (await fetch(`${base}/api/workouts`, { headers: self })).json();
    expect(loadedWorkouts.workouts).toHaveLength(1);
    const integrations = await (await fetch(`${base}/api/integrations`)).json();
    expect(integrations.exerciseDb.provider).toBe('wger+curated');
  } finally {
    runtime.close(); server.closeAllConnections(); await new Promise<void>((resolve) => server.close(() => resolve()));
    rmSync(directory, { recursive: true });
  }
});

it('registers and authenticates an owner without exposing password material', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'gymflow-owner-auth-'));
  const file = join(directory, 'gym.json');
  const runtime = createApp({ token: 'synthetic-owner-auth-token-not-a-secret', gymDataFile: file });
  const server = runtime.app.listen(0, '127.0.0.1'); await once(server, 'listening');
  const address = server.address(); if (!address || typeof address === 'string') throw new Error('Missing address');
  const base = `http://127.0.0.1:${address.port}`;
  const headers = { ...{ 'Content-Type': 'application/json', Origin: base, 'X-GymFlow-Local': '1' } };
  try {
    const registered = await (await fetch(`${base}/api/auth/register`, { method: 'POST', headers, body: JSON.stringify({ email: 'owner@example.com', password: 'strong-password-123', displayName: 'Owner' }) })).json();
    expect(registered.owner.email).toBe('owner@example.com');
    expect(registered.token).toEqual(expect.any(String));
    expect(JSON.stringify(registered)).not.toContain('passwordHash');
    expect((await fetch(`${base}/api/auth/register`, { method: 'POST', headers, body: JSON.stringify({ email: 'owner@example.com', password: 'strong-password-123', displayName: 'Owner' }) })).status).toBe(409);
    const signedIn = await (await fetch(`${base}/api/auth/login`, { method: 'POST', headers, body: JSON.stringify({ email: 'owner@example.com', password: 'strong-password-123' }) })).json();
    expect(signedIn.owner.id).toBe(registered.owner.id);
    const authHeaders = { ...headers, Authorization: `Bearer ${signedIn.token}` };
    expect((await (await fetch(`${base}/api/auth/me`, { headers: authHeaders })).json()).owner.email).toBe('owner@example.com');
    const created = await (await fetch(`${base}/api/gyms`, { method: 'POST', headers: authHeaders, body: JSON.stringify({ name: 'Owner Gym', location: 'Main street' }) })).json();
    expect(created.gym.name).toBe('Owner Gym');
    expect((await (await fetch(`${base}/api/gym`, { headers: authHeaders })).json()).gym).toBeNull();
    const restored = await (await fetch(`${base}/api/gym?id=${created.gym.id}`, { headers: authHeaders })).json();
    expect(restored.gym.name).toBe('Owner Gym');
    expect((await fetch(`${base}/api/owner/config`, { headers: authHeaders })).status).toBe(200);
    expect((await fetch(`${base}/api/owner/config`, { headers: { ...headers, Authorization: `Bearer ${signedIn.token}`, 'X-Gym-Id': '00000000-0000-4000-8000-000000000000' } })).status).toBe(403);
  } finally {
    runtime.close(); server.closeAllConnections(); await new Promise<void>((resolve) => server.close(() => resolve()));
    rmSync(directory, { recursive: true });
  }
});
