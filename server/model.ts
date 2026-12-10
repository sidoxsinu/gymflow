import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

// Fixed public model assets only; never a general URL proxy or a video endpoint.
const base = 'https://storage.googleapis.com/tfjs-models/savedmodel/ssdlite_mobilenet_v2/';
const cache = resolve('server/model-cache');
const pending = new Map<string, Promise<Buffer>>();
export function validModelFile(file: string): boolean {
  return file === 'model.json' || /^group1-shard[1-5]of5$/.test(file);
}
export async function getModelAsset(file: string): Promise<Buffer> {
  if (!validModelFile(file)) throw new Error('Invalid model asset');
  const existing = pending.get(file);
  if (existing) return existing;
  const download = (async () => {
    try { return await readFile(resolve(cache, file)); } catch { /* First use downloads the public pretrained model. */ }
    const response = await fetch(`${base}${file}`, { signal: AbortSignal.timeout(30_000), redirect: 'error' });
    if (!response.ok) throw new Error(`Model download failed (${response.status}); connect to internet once and retry`);
    const size = Number(response.headers.get('content-length') ?? 0);
    if (size > 20_000_000) throw new Error('Unexpected model asset size');
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.byteLength > 20_000_000) throw new Error('Unexpected model asset size');
    await mkdir(cache, { recursive: true });
    await writeFile(resolve(cache, file), bytes);
    return bytes;
  })();
  pending.set(file, download);
  try { return await download; } finally { pending.delete(file); }
}
