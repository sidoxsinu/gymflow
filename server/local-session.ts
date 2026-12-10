import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { networkInterfaces } from 'node:os';
import type { Request } from 'express';

export type LocalRequestLike = {
  socket: Pick<Request['socket'], 'remoteAddress'>;
  headers: Request['headers'];
};

export function matchesSecret(provided: string | undefined, expected: string | undefined): boolean {
  if (!provided || !expected) return false;
  const left = createHash('sha256').update(provided).digest();
  const right = createHash('sha256').update(expected).digest();
  return timingSafeEqual(left, right);
}

export function isHostedDeployment(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.VERCEL === '1' || env.PUBLIC_HOSTED === '1' || Boolean(env.PUBLIC_ORIGIN?.trim());
}

export function resolvePublicOrigin(
  request?: Pick<Request, 'headers'>,
  env: NodeJS.ProcessEnv = process.env,
): string | null {
  const configured = env.PUBLIC_ORIGIN?.trim();
  if (configured) {
    try {
      const url = new URL(configured);
      if (url.protocol === 'https:' || url.hostname === 'localhost' || url.hostname === '127.0.0.1') {
        return url.origin;
      }
    } catch { /* Ignore invalid configured origin. */ }
  }
  if (!isHostedDeployment(env) || !request) return null;
  const protoHeader = Array.isArray(request.headers['x-forwarded-proto'])
    ? request.headers['x-forwarded-proto'][0]
    : request.headers['x-forwarded-proto'];
  const hostHeader = Array.isArray(request.headers['x-forwarded-host'])
    ? request.headers['x-forwarded-host'][0]
    : request.headers['x-forwarded-host'] ?? request.headers.host;
  const host = (hostHeader ?? '').split(',')[0]!.trim();
  if (!/^[a-z0-9.-]+(?::\d{1,5})?$/i.test(host)) return null;
  if (protoHeader === 'https' || env.VERCEL === '1') return `https://${host}`;
  return null;
}

export function isSameOriginHostedRequest(
  request: Pick<Request, 'headers'>,
  requireOrigin = true,
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  const origin = resolvePublicOrigin(request, env);
  if (!origin) return false;
  const site = request.headers['sec-fetch-site'];
  if (site && site !== 'same-origin' && site !== 'none') return false;
  if (requireOrigin && request.headers.origin !== origin) return false;
  if (!requireOrigin && request.headers.origin && request.headers.origin !== origin) return false;
  return true;
}

export function isLocalOwnerRequest(request: LocalRequestLike, requireOrigin = true): boolean {
  const peer = request.socket.remoteAddress;
  if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(peer ?? '')) return false;
  const host = request.headers.host ?? '';
  if (!/^(localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/.test(host)) return false;
  const site = request.headers['sec-fetch-site'];
  if (site && site !== 'same-origin' && site !== 'none') return false;
  if (requireOrigin && request.headers.origin !== `http://${host}`) return false;
  return true;
}

export function deriveGymOwnerToken(gymId: string, secret: string): string {
  return createHmac('sha256', secret || 'gymflow-local-owner-seed').update(`gym-owner:${gymId}`).digest('base64url');
}

export function deriveCameraPairToken(gymId: string, secret: string): string {
  return createHmac('sha256', secret || 'gymflow-local-owner-seed').update(`gym-camera:${gymId}`).digest('base64url');
}

export function isOwnerAuthorized(
  request: LocalRequestLike,
  options: { analyzerToken?: string; ownerPasscode?: string; gymId?: string; requireOrigin?: boolean; env?: NodeJS.ProcessEnv } = {},
): boolean {
  const env = options.env ?? process.env;
  const requireOrigin = options.requireOrigin ?? true;
  if (isLocalOwnerRequest(request, requireOrigin)) return true;
  if (!isHostedDeployment(env)) return false;
  if (!isSameOriginHostedRequest(request, requireOrigin, env)) return false;
  const expectedPasscode = (options.ownerPasscode ?? env.OWNER_PASSCODE ?? '').trim();
  const expectedToken = (options.analyzerToken ?? env.ANALYZER_TOKEN ?? '').trim();
  const headerPasscode = Array.isArray(request.headers['x-owner-passcode'])
    ? request.headers['x-owner-passcode'][0]
    : request.headers['x-owner-passcode'];
  if (expectedPasscode && matchesSecret(headerPasscode, expectedPasscode)) return true;
  const headerOwnerToken = Array.isArray(request.headers['x-owner-token'])
    ? request.headers['x-owner-token'][0]
    : request.headers['x-owner-token'];
  if (options.gymId && expectedToken && matchesSecret(headerOwnerToken, deriveGymOwnerToken(options.gymId, expectedToken))) return true;
  const authHeader = request.headers.authorization;
  const bearer = typeof authHeader === 'string' && authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
  if (expectedToken && matchesSecret(bearer, expectedToken)) return true;
  return false;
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

export function publicMemberUrls(
  port: number,
  request?: Pick<Request, 'headers'>,
  interfaces = networkInterfaces(),
  env: NodeJS.ProcessEnv = process.env,
): string[] {
  const origin = resolvePublicOrigin(request, env);
  if (origin) return [`${origin}/workout`];
  return memberUrls(port, interfaces);
}
