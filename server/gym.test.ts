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
  } finally {
    runtime.close(); server.closeAllConnections(); await new Promise<void>((resolve) => server.close(() => resolve()));
    rmSync(directory, { recursive: true });
  }
});
