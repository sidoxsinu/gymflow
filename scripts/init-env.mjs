import { randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';

try {
  writeFileSync('.env', `ANALYZER_TOKEN=${randomBytes(32).toString('hex')}\nPORT=8787\nVITE_PORT=5173\n`,
    { flag: 'wx', mode: 0o600 });
  console.log('Created private .env. Token is not printed or bundled.');
} catch (error) {
  if (error.code === 'EEXIST') console.log('.env already exists; left unchanged.');
  else throw error;
}
