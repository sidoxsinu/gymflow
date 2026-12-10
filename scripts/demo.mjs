import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { loadEnvFile } from 'node:process';
import { fileURLToPath } from 'node:url';

// Run from any directory; keep each worktree's private configuration separate.
process.chdir(fileURLToPath(new URL('..', import.meta.url)));
function run(args) {
  const result = spawnSync(process.execPath, args, { stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
if (!existsSync('node_modules/vite/bin/vite.js')) {
  const result = spawnSync('npm', ['ci'], { stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
run(['scripts/init-env.mjs']);
loadEnvFile('.env');
process.env.DEMO_MEASUREMENTS = '1';
run(['node_modules/vite/bin/vite.js', 'build']);
run(['node_modules/typescript/bin/tsc', '-p', 'tsconfig.server.json']);

console.log('Preparing the public person-detection model for offline use…');
const { getModelAsset } = await import('../dist/server/model.js');
try {
  await Promise.all(['model.json', ...Array.from({ length: 5 }, (_, i) => `group1-shard${i + 1}of5`)].map(getModelAsset));
  console.log('Model cache ready.');
} catch {
  console.log('Model download unavailable. The app will still start; retry person detection when connected.');
}
console.log('Keep the owner tab visible and the Mac awake. Ctrl-C stops the relay.');
await import('../dist/server/index.js');
