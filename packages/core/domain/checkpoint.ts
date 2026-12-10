import type { Fill } from './fills';

/**
 * Alert-processing checkpoint, stored per (profile, wallet).
 *
 * Tracks the newest fill time already classified for alerting (`t`) plus the keys of the
 * fills at exactly that millisecond (`keys`; several fills of one block share a timestamp).
 * A fill is "processed" if it is older than `t`, or at `t` and listed in `keys`.
 *
 * Every in-scope fill the app learns about advances the checkpoint - snapshots, history,
 * recovery backfills and live fills alike - but only live fills can raise alerts. So after a
 * reconnect or relaunch, anything the stream re-delivers is already behind the checkpoint and
 * cannot alert twice. This relies on Hyperliquid delivering a user's fills in block (time) order.
 */
export interface Checkpoint {
  readonly v: 1;
  readonly t: number;
  readonly keys: readonly string[];
}

export const EMPTY_CHECKPOINT: Checkpoint = { v: 1, t: 0, keys: [] };
const MAX_KEYS = 1000;

export function isProcessed(cp: Checkpoint, fill: Pick<Fill, 'time' | 'key'>): boolean {
  return fill.time < cp.t || (fill.time === cp.t && cp.keys.includes(fill.key));
}

/** Returns a new checkpoint covering `fill`, or the same object if it was already covered. */
export function advance(cp: Checkpoint, fill: Pick<Fill, 'time' | 'key'>): Checkpoint {
  if (fill.time > cp.t) return { v: 1, t: fill.time, keys: [fill.key] };
  if (fill.time === cp.t && !cp.keys.includes(fill.key)) {
    const keys = cp.keys.length >= MAX_KEYS ? cp.keys.slice(1) : cp.keys.slice();
    keys.push(fill.key);
    return { v: 1, t: cp.t, keys };
  }
  return cp;
}

export function parseCheckpoint(raw: unknown): Checkpoint {
  if (typeof raw !== 'object' || raw === null) return EMPTY_CHECKPOINT;
  const r = raw as Partial<Checkpoint>;
  if (r.v !== 1 || typeof r.t !== 'number' || !Number.isFinite(r.t) || r.t < 0 || !Array.isArray(r.keys)) {
    return EMPTY_CHECKPOINT;
  }
  const keys = r.keys.filter((k): k is string => typeof k === 'string' && k.length < 64).slice(-MAX_KEYS);
  return { v: 1, t: r.t, keys };
}
