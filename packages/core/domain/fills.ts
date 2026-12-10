import { Dec, formatUsd, mul, parseDecimal } from './decimal';

export type Side = 'B' | 'A';

/**
 * A validated, in-scope fill (USDC-quoted perp on Hyperliquid's original perp dex).
 * Fields map 1:1 to the API's WsFill / userFills schema; `notional` is derived (px * sz).
 */
export interface Fill {
  /** Dedup key: `tid:oid`. `tid` is the API's unique trade id, but both sides of a trade share it,
   * so a self-trade can yield two fills for one user with the same tid; `oid` disambiguates. */
  readonly key: string;
  readonly coin: string;
  readonly px: string;
  readonly sz: string;
  readonly side: Side;
  readonly time: number;
  readonly dir: string;
  readonly hash: string;
  readonly tid: number;
  readonly oid: number;
  readonly crossed: boolean;
  readonly fee: string;
  readonly feeToken: string;
  readonly closedPnl: string;
  readonly liquidation: boolean;
  readonly notional: Dec;
  readonly notionalText: string;
}

export type ParseOutcome =
  | { kind: 'fill'; fill: Fill; time: number }
  | { kind: 'out-of-scope'; time: number }
  | { kind: 'malformed' };

const COIN_RE = /^[A-Za-z0-9@:/._-]{1,40}$/;
const UNSIGNED_DEC_RE = /^\d{1,30}(\.\d{1,30})?$/;
const SIGNED_DEC_RE = /^-?\d{1,30}(\.\d{1,30})?$/;
const HASH_RE = /^0x[0-9a-fA-F]{1,128}$/;
const TEXT_RE = /^[\x20-\x7E]{0,40}$/; // printable ASCII, bounded (dir, feeToken)

/**
 * Scope: perps on the original (first) perp dex, which are all USDC-quoted.
 *  - spot fills use "@{index}" or "BASE/QUOTE" (e.g. "@107", "PURR/USDC")
 *  - HIP-3 builder-deployed perp dexes prefix the dex name ("xyz:XYZ100")
 */
export function isScopedPerpCoin(coin: string): boolean {
  return !coin.startsWith('@') && !coin.includes('/') && !coin.includes(':');
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function safeInt(v: unknown): v is number {
  return typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
}

/** Validate one raw API fill. Never throws. */
export function parseFill(raw: unknown): ParseOutcome {
  if (!isRecord(raw)) return { kind: 'malformed' };
  const { coin, px, sz, side, time, dir, hash, tid, oid, crossed, fee, feeToken, closedPnl, liquidation } = raw;
  if (typeof coin !== 'string' || !COIN_RE.test(coin)) return { kind: 'malformed' };
  if (!safeInt(time) || time === 0) return { kind: 'malformed' };
  if (!isScopedPerpCoin(coin)) return { kind: 'out-of-scope', time };
  if (typeof px !== 'string' || !UNSIGNED_DEC_RE.test(px)) return { kind: 'malformed' };
  if (typeof sz !== 'string' || !UNSIGNED_DEC_RE.test(sz)) return { kind: 'malformed' };
  if (side !== 'B' && side !== 'A') return { kind: 'malformed' };
  if (!safeInt(tid) || !safeInt(oid)) return { kind: 'malformed' };
  if (typeof hash !== 'string' || !HASH_RE.test(hash)) return { kind: 'malformed' };
  const pxDec = parseDecimal(px);
  const szDec = parseDecimal(sz);
  if (!pxDec || !szDec) return { kind: 'malformed' };
  const notional = mul(pxDec, szDec);
  const fill: Fill = {
    key: `${tid}:${oid}`,
    coin,
    px,
    sz,
    side,
    time,
    dir: typeof dir === 'string' && TEXT_RE.test(dir) ? dir : '',
    hash,
    tid,
    oid,
    crossed: crossed === true,
    fee: typeof fee === 'string' && SIGNED_DEC_RE.test(fee) ? fee : '',
    feeToken: typeof feeToken === 'string' && TEXT_RE.test(feeToken) ? feeToken : '',
    closedPnl: typeof closedPnl === 'string' && SIGNED_DEC_RE.test(closedPnl) ? closedPnl : '',
    liquidation: isRecord(liquidation),
    notional,
    notionalText: formatUsd(notional),
  };
  return { kind: 'fill', fill, time };
}

export interface ParsedBatch {
  /** In-scope fills, newest first. */
  fills: Fill[];
  /** Number of entries the API returned (used for the API's 2000-per-response cap). */
  rawCount: number;
  malformed: number;
  outOfScope: number;
  /** Min/max `time` over every well-formed entry, in or out of scope (pagination cursors). */
  newestRawTime: number | null;
  oldestRawTime: number | null;
}

export function parseFillBatch(raw: unknown): ParsedBatch | null {
  if (!Array.isArray(raw)) return null;
  const fills: Fill[] = [];
  let malformed = 0;
  let outOfScope = 0;
  let newest: number | null = null;
  let oldest: number | null = null;
  for (const item of raw) {
    const r = parseFill(item);
    if (r.kind === 'malformed') {
      malformed++;
      continue;
    }
    if (newest === null || r.time > newest) newest = r.time;
    if (oldest === null || r.time < oldest) oldest = r.time;
    if (r.kind === 'out-of-scope') outOfScope++;
    else fills.push(r.fill);
  }
  fills.sort(compareNewestFirst);
  return { fills, rawCount: raw.length, malformed, outOfScope, newestRawTime: newest, oldestRawTime: oldest };
}

/** Newest first; ties broken deterministically by tid then oid (both API identifiers). */
export function compareNewestFirst(a: Fill, b: Fill): number {
  return b.time - a.time || b.tid - a.tid || b.oid - a.oid;
}

/**
 * Merge `incoming` into `existing` (both newest-first). Duplicates by key are dropped.
 * Returns the same `existing` array when nothing new was added, so callers can skip work.
 * Fast paths cover the common shapes: live fills on top, older pages at the bottom.
 */
export function mergeFills(
  existing: readonly Fill[],
  incoming: readonly Fill[],
  keys: Set<string>,
): { merged: readonly Fill[]; added: Fill[] } {
  const added: Fill[] = [];
  for (const f of incoming) {
    if (!keys.has(f.key)) {
      keys.add(f.key);
      added.push(f);
    }
  }
  if (added.length === 0) return { merged: existing, added };
  added.sort(compareNewestFirst);
  if (existing.length === 0) return { merged: added, added };
  if (compareNewestFirst(added[added.length - 1], existing[0]) < 0) {
    return { merged: added.concat(existing), added };
  }
  if (compareNewestFirst(added[0], existing[existing.length - 1]) > 0) {
    return { merged: existing.concat(added), added };
  }
  const out: Fill[] = new Array(existing.length + added.length);
  let i = 0;
  let j = 0;
  let k = 0;
  while (i < existing.length && j < added.length) {
    out[k++] = compareNewestFirst(existing[i], added[j]) <= 0 ? existing[i++] : added[j++];
  }
  while (i < existing.length) out[k++] = existing[i++];
  while (j < added.length) out[k++] = added[j++];
  return { merged: out, added };
}

export type SideFilter = 'all' | Side;

export function normalizeCoinQuery(q: string): string {
  return q.trim().toUpperCase();
}

/** Case-insensitive prefix match on symbol, plus side. */
export function filterFills(fills: readonly Fill[], coinQuery: string, side: SideFilter): readonly Fill[] {
  const q = normalizeCoinQuery(coinQuery);
  if (!q && side === 'all') return fills;
  return fills.filter(
    (f) => (side === 'all' || f.side === side) && (!q || f.coin.toUpperCase().startsWith(q)),
  );
}
