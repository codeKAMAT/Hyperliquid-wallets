/**
 * Client-side guard for Hyperliquid's REST limit (1200 weight / minute / IP).
 *
 * Tracks the weight we have spent in a sliding 60s window and makes callers wait before a
 * request that would push us past our budget (kept below the hard limit for headroom).
 * After a 429 we also impose a cooldown. The limiter is module-global, not per session,
 * because the server limit is per IP: switching profiles must not reset it.
 */
export interface LimiterSnapshot {
  readonly used: number;
  readonly budget: number;
  readonly remaining: number;
  readonly cooldownRemainingMs: number;
  readonly penalties: number;
}

export class WeightLimiter {
  private entries: { t: number; w: number }[] = [];
  private cooldownUntil = 0;
  private penalties = 0;

  constructor(
    private readonly budget = 900,
    private readonly windowMs = 60_000,
    private readonly now: () => number = Date.now,
  ) {}

  private prune(): void {
    const cutoff = this.now() - this.windowMs;
    let i = 0;
    while (i < this.entries.length && this.entries[i].t <= cutoff) i++;
    if (i > 0) this.entries.splice(0, i);
  }

  used(): number {
    this.prune();
    return this.entries.reduce((sum, e) => sum + e.w, 0);
  }

  snapshot(): LimiterSnapshot {
    const used = this.used();
    return {
      used,
      budget: this.budget,
      remaining: Math.max(0, this.budget - used),
      cooldownRemainingMs: Math.max(0, this.cooldownUntil - this.now()),
      penalties: this.penalties,
    };
  }

  /** Milliseconds until `weight` fits in the budget (0 = now). */
  delayFor(weight: number): number {
    const now = this.now();
    if (now < this.cooldownUntil) return this.cooldownUntil - now;
    this.prune();
    let used = this.used();
    if (used + weight <= this.budget) return 0;
    for (const e of this.entries) {
      used -= e.w;
      if (used + weight <= this.budget) return Math.max(0, e.t + this.windowMs - now);
    }
    return this.windowMs;
  }

  record(weight: number): void {
    if (weight > 0) this.entries.push({ t: this.now(), w: weight });
  }

  /** Called on HTTP 429: back off 10s, 20s, 40s... capped at 60s. */
  penalize(): number {
    const ms = Math.min(60_000, 10_000 * 2 ** this.penalties);
    this.penalties++;
    this.cooldownUntil = this.now() + ms;
    return ms;
  }

  succeeded(): void {
    this.penalties = 0;
  }

  async acquire(weight: number, signal?: AbortSignal): Promise<void> {
    for (;;) {
      if (signal?.aborted) throw new DOMExceptionLike('Aborted', 'AbortError');
      const wait = this.delayFor(weight);
      if (wait <= 0) {
        this.record(weight);
        return;
      }
      await sleep(wait, signal);
    }
  }
}

export class DOMExceptionLike extends Error {
  constructor(message: string, public readonly name: string) {
    super(message);
  }
}

export function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new DOMExceptionLike('Aborted', 'AbortError'));
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMExceptionLike('Aborted', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

/** Weight Hyperliquid charges for a fills request: 20 + 1 per 20 items returned. */
export function fillsRequestWeight(items: number): number {
  return 20 + Math.ceil(items / 20);
}

export const globalLimiter = new WeightLimiter();
