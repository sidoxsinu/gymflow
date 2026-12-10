import { createHash } from 'node:crypto';
import { createApp } from '../server/app.js';

function resolvedAnalyzerToken(): string {
  const configured = (process.env.ANALYZER_TOKEN ?? '').trim();
  if (/^[A-Za-z0-9_-]{32,256}$/.test(configured)) return configured;
  const seed = process.env.OWNER_PASSCODE ?? process.env.SUPABASE_SERVER_PASSWORD ?? 'gymflow-ephemeral-demo-seed';
  return createHash('sha256').update(`gymflow-analyzer:${seed}`).digest('base64url');
}

const runtime = createApp({
  token: resolvedAnalyzerToken(),
  demoMeasurements: process.env.DEMO_MEASUREMENTS === '1',
});

export default runtime.app;
