import { once } from 'node:events';
import express from 'express';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Server } from 'node:http';
import { createExerciseRouter } from './exercises.js';

const servers: Server[] = [];
afterEach(async () => {
  await Promise.all(servers.splice(0).map((s) => new Promise<void>((resolve) => { s.closeAllConnections(); s.close(() => resolve()); })));
});

describe('exercise catalog router', () => {
  it('enriches from wger.de when available and falls back cleanly when offline', async () => {
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({
      results: [{
        translations: [{ language: 2, name: 'Chest press', description: '<p>Press evenly with controlled descent.</p>' }],
        muscles: [{ name_en: 'Pectoralis major' }],
        muscles_secondary: [{ name_en: 'Triceps brachii' }],
      }],
    }));
    const app = express();
    app.use('/api/exercises', createExerciseRouter({ fetcher: mockFetch }));
    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    servers.push(server);
    const addr = server.address();
    if (!addr || typeof addr === 'string') throw new Error('Missing address');
    const body = await (await fetch(`http://127.0.0.1:${addr.port}/api/exercises`)).json() as { source: string; exercises: { name: string; primaryMuscles: string[]; source: string }[] };
    expect(body.source).toBe('wger+curated');
    const chest = body.exercises.find((ex) => ex.name === 'Chest press');
    expect(chest?.primaryMuscles).toEqual(['Pectoralis major']);
    expect(chest?.source).toBe('wger');

    const offlineApp = express();
    offlineApp.use('/api/exercises', createExerciseRouter({ fetcher: vi.fn<typeof fetch>().mockRejectedValue(new Error('offline')) }));
    const offServer = offlineApp.listen(0, '127.0.0.1');
    await once(offServer, 'listening');
    servers.push(offServer);
    const offAddr = offServer.address();
    if (!offAddr || typeof offAddr === 'string') throw new Error('Missing address');
    const offBody = await (await fetch(`http://127.0.0.1:${offAddr.port}/api/exercises`)).json() as { source: string; exercises: unknown[] };
    expect(offBody.source).toBe('curated');
    expect(offBody.exercises.length).toBeGreaterThan(20);
  });
});
