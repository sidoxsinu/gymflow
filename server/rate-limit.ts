import type { Request } from 'express';

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSec: number;
}

/** Extracts a safe key per client for fixed-window throttling. */
export function clientIp(req: Pick<Request, 'ip' | 'socket' | 'headers'>): string {
  const ip = req.ip ?? req.socket?.remoteAddress ?? '';
  if (ip) return ip;
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0]!.trim();
  }
  return 'unknown';
}

/** Bounded fixed-window per-key rate limiter. Never stores unbounded key maps. */
export function createRateLimiter(options: { windowMs: number; max: number; maxEntries?: number; now?: () => number }) {
  const windowMs = Math.max(1_000, options.windowMs);
  const max = Math.max(1, options.max);
  const maxEntries = options.maxEntries ?? 2_000;
  const now = options.now ?? Date.now;
  const buckets = new Map<string, { count: number; resetAt: number }>();

  function prune(current: number) {
    if (buckets.size < maxEntries) return;
    for (const [key, entry] of buckets) {
      if (current >= entry.resetAt) buckets.delete(key);
    }
    while (buckets.size >= maxEntries) {
      const oldest = buckets.keys().next().value;
      if (oldest === undefined) break;
      buckets.delete(oldest);
    }
  }

  return {
    consume(key: string): RateLimitResult {
      const current = now();
      const existing = buckets.get(key);
      if (!existing || current >= existing.resetAt) {
        prune(current);
        buckets.set(key, { count: 1, resetAt: current + windowMs });
        return { allowed: true, remaining: Math.max(0, max - 1), retryAfterSec: Math.ceil(windowMs / 1000) };
      }
      if (existing.count >= max) {
        return {
          allowed: false,
          remaining: 0,
          retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - current) / 1000)),
        };
      }
      existing.count += 1;
      return {
        allowed: true,
        remaining: Math.max(0, max - existing.count),
        retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - current) / 1000)),
      };
    },
    reset() { buckets.clear(); },
  };
}

/** Shared daily cap across all OpenAI endpoints to prevent runaway public-demo costs. */
export function createDailyBudget(maxPerDay = Number(process.env.OPENAI_DAILY_LIMIT ?? 150), now: () => number = Date.now) {
  const limit = Number.isFinite(maxPerDay) && maxPerDay > 0 ? Math.floor(maxPerDay) : 150;
  let dayStart = now();
  let used = 0;

  return {
    consume(): RateLimitResult {
      const current = now();
      if (current - dayStart >= 86_400_000) {
        dayStart = current;
        used = 0;
      }
      if (used >= limit) {
        return {
          allowed: false,
          remaining: 0,
          retryAfterSec: Math.max(60, Math.ceil((dayStart + 86_400_000 - current) / 1000)),
        };
      }
      used += 1;
      return {
        allowed: true,
        remaining: Math.max(0, limit - used),
        retryAfterSec: 0,
      };
    },
  };
}

export const sharedAiDailyBudget = createDailyBudget();
