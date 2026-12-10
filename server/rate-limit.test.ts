import { describe, expect, it } from 'vitest';
import { createDailyBudget, createRateLimiter } from './rate-limit.js';

describe('server rate limiting and daily AI budget', () => {
  it('throttles bursts per key and resets cleanly after the window', () => {
    let time = 10_000;
    const limiter = createRateLimiter({ windowMs: 60_000, max: 2, now: () => time });
    expect(limiter.consume('1.2.3.4').allowed).toBe(true);
    expect(limiter.consume('1.2.3.4').allowed).toBe(true);
    expect(limiter.consume('1.2.3.4')).toMatchObject({ allowed: false, remaining: 0 });
    expect(limiter.consume('5.6.7.8').allowed).toBe(true);
    time += 61_000;
    expect(limiter.consume('1.2.3.4').allowed).toBe(true);
  });

  it('caps shared daily AI calls and resets after 24 hours', () => {
    let time = 1_000;
    const budget = createDailyBudget(2, () => time);
    expect(budget.consume().allowed).toBe(true);
    expect(budget.consume().allowed).toBe(true);
    expect(budget.consume().allowed).toBe(false);
    time += 86_400_000;
    expect(budget.consume().allowed).toBe(true);
  });
});
