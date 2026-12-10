import { networkInterfaces } from 'node:os';
import type { Request } from 'express';

export function isLocalOwnerRequest(request: { socket: Pick<Request['socket'], 'remoteAddress'>; headers: Request['headers'] }, requireOrigin = true): boolean {
  const peer = request.socket.remoteAddress;
  if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(peer ?? '')) return false;
  const host = request.headers.host ?? '';
  if (!/^(localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/.test(host)) return false;
  const site = request.headers['sec-fetch-site'];
  if (site && site !== 'same-origin' && site !== 'none') return false;
  if (requireOrigin && request.headers.origin !== `http://${host}`) return false;
  return true;
}

/** Physical member links only; VPN/public addresses are not advertised. */
export function memberUrls(port: number, interfaces = networkInterfaces()): string[] {
  const urls: string[] = [];
  const entries = Object.entries(interfaces).sort(([left], [right]) => Number(!left.startsWith('en')) - Number(!right.startsWith('en')));
  for (const [, addresses] of entries) for (const address of addresses ?? []) {
    if (address.internal || address.family !== 'IPv4') continue;
    if (!/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(address.address)) continue;
    urls.push(`http://${address.address}:${port}/workout`);
  }
  return [...new Set(urls)];
}
