import { existsSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { resolve } from 'node:path';
import { createApp } from './app.js';

const port = Number(process.env.PORT ?? 8787);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be an integer from 1 to 65535');
const staticDirectory = resolve('dist/client');
const runtime = createApp({ token: process.env.ANALYZER_TOKEN ?? '',
  gymDataFile: resolve('server/local-data/gym.json'),
  demoMeasurements: process.env.DEMO_MEASUREMENTS === '1',
  ...(existsSync(resolve(staticDirectory, 'index.html')) ? { staticDirectory } : {}) });
const server = runtime.app.listen(port, '0.0.0.0', () => {
  console.log(`GymFlow relay: http://localhost:${port}/owner`);
  for (const addresses of Object.values(networkInterfaces())) {
    for (const address of addresses ?? []) if (address.family === 'IPv4' && !address.internal) {
      console.log(`Private LAN member candidate: http://${address.address}:${port}/workout`);
    }
  }
  if (!existsSync(resolve(staticDirectory, 'index.html'))) console.log('No built app yet; use Vite in development or run npm run build.');
});
server.on('error', (error) => { runtime.close(); console.error(`Server failed: ${error.message}`); process.exitCode = 1; });
function stop() {
  runtime.close();
  server.close();
  server.closeIdleConnections();
}
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
