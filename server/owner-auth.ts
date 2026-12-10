import { createHmac, pbkdf2Sync, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';

const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const PASSWORD_ITERATIONS = 120_000;

export interface OwnerAccount {
  id: string;
  email: string;
  displayName: string;
  gymId: string | null;
  passwordHash: string;
  createdAt: number;
}

export interface PublicOwnerAccount {
  id: string;
  email: string;
  displayName: string;
  gymId: string | null;
  createdAt: number;
}

export function publicOwner(account: OwnerAccount): PublicOwnerAccount {
  return { id: account.id, email: account.email, displayName: account.displayName, gymId: account.gymId, createdAt: account.createdAt };
}

export function normalizeOwnerEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function hashOwnerPassword(password: string, salt = randomBytes(16).toString('base64url')): string {
  const derived = pbkdf2Sync(password, salt, PASSWORD_ITERATIONS, 32, 'sha256').toString('base64url');
  return `pbkdf2$${PASSWORD_ITERATIONS}$${salt}$${derived}`;
}

export function verifyOwnerPassword(password: string, encoded: string): boolean {
  const [scheme, iterationsText, salt, expected] = encoded.split('$');
  const iterations = Number(iterationsText);
  if (scheme !== 'pbkdf2' || !Number.isInteger(iterations) || iterations < 50_000 || !salt || !expected) return false;
  try {
    const actual = pbkdf2Sync(password, salt, iterations, 32, 'sha256').toString('base64url');
    const left = Buffer.from(actual); const right = Buffer.from(expected);
    return left.length === right.length && timingSafeEqual(left, right);
  } catch { return false; }
}

function sign(value: string, secret: string): string {
  return createHmac('sha256', secret || 'gymflow-owner-session-seed').update(value).digest('base64url');
}

export function createOwnerSession(ownerId: string, secret: string, now = Date.now()): string {
  const payload = Buffer.from(JSON.stringify({ sub: ownerId, exp: now + SESSION_TTL_MS })).toString('base64url');
  return `${payload}.${sign(payload, secret)}`;
}

export function ownerIdFromSession(token: string, secret: string, now = Date.now()): string | null {
  const [payload, signature] = token.split('.');
  if (!payload || !signature || !/^[A-Za-z0-9_-]+$/.test(payload) || !/^[A-Za-z0-9_-]+$/.test(signature)) return null;
  const expected = sign(payload, secret);
  const left = Buffer.from(signature); const right = Buffer.from(expected);
  if (left.length !== right.length || !timingSafeEqual(left, right)) return null;
  try {
    const value = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { sub?: unknown; exp?: unknown };
    return typeof value.sub === 'string' && /^[0-9a-f-]{36}$/i.test(value.sub) && typeof value.exp === 'number' && value.exp > now
      ? value.sub : null;
  } catch { return null; }
}

export function makeOwnerAccount(email: string, password: string, displayName: string): OwnerAccount {
  return { id: randomUUID(), email: normalizeOwnerEmail(email), displayName: displayName.trim(), gymId: null,
    passwordHash: hashOwnerPassword(password), createdAt: Date.now() };
}
