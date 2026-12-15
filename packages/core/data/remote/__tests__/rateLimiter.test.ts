import { WeightLimiter, fillsRequestWeight } from '../rateLimiter';
import { backoffDelay } from '../../../shared/backoff';

describe('WeightLimiter', () => {
  it('delays requests that would exceed the sliding-window budget', () => {
    let now = 0;
    const l = new WeightLimiter(100, 60_000, () => now);
    l.record(60);
    now = 10_000;
    l.record(30);
    expect(l.delayFor(10)).toBe(0);
    expect(l.delayFor(20)).toBe(50_000); // wait for the first entry to expire
    now = 60_001;
    expect(l.delayFor(20)).toBe(0);
  });

  it('imposes an escalating cooldown after 429s', () => {
    let now = 0;
    const l = new WeightLimiter(100, 60_000, () => now);
    expect(l.penalize()).toBe(10_000);
    expect(l.delayFor(1)).toBe(10_000);
    expect(l.penalize()).toBe(20_000);
    l.succeeded();
    expect(l.penalize()).toBe(10_000);
  });

  it('computes Hyperliquid fills weight', () => {
    expect(fillsRequestWeight(0)).toBe(20);
    expect(fillsRequestWeight(2000)).toBe(120);
  });

  it('exposes sliding-window budget telemetry', () => {
    let now = 0;
    const l = new WeightLimiter(100, 60_000, () => now);
    l.record(35);
    expect(l.snapshot()).toEqual({ used: 35, budget: 100, remaining: 65, cooldownRemainingMs: 0, penalties: 0 });
    now = 60_001;
    expect(l.snapshot().remaining).toBe(100);
  });
});

describe('backoffDelay', () => {
  it('grows exponentially with jitter and caps', () => {
    expect(backoffDelay(0, { random: () => 0 })).toBe(500);
    expect(backoffDelay(3, { random: () => 1 })).toBe(8000);
    expect(backoffDelay(50, { random: () => 1 })).toBe(30_000);
  });
});
