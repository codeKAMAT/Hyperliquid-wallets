import { ApiError, INFO_URL } from '../data/remote/hyperliquidApi';
import { DOMExceptionLike, globalLimiter, type WeightLimiter } from '../data/remote/rateLimiter';
import { type Fill, parseFillBatch } from '../domain/fills';

/**
 * Typed reads of Hyperliquid's public info endpoint beyond fills: account state, portfolio
 * history, market contexts and candles. Every request goes through the same weight limiter as
 * the live feed, so analytics pages can never starve the monitor of its budget.
 *
 * Weights follow Hyperliquid's documentation: clearinghouseState and allMids cost 2, most other
 * info requests 20, and candle snapshots add 1 per 60 candles returned.
 */
const TIMEOUT_MS = 15_000;

export async function postInfo<T>(
  body: Record<string, unknown>,
  parse: (raw: unknown) => T | null,
  { weight = 20, signal, limiter = globalLimiter }: { weight?: number; signal?: AbortSignal; limiter?: WeightLimiter } = {},
): Promise<T> {
  await limiter.acquire(weight, signal);
  const controller = new AbortController();
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort, { once: true });
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, TIMEOUT_MS);
  try {
    let res: Response;
    try {
      res = await fetch(INFO_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
    } catch {
      if (signal?.aborted) throw new DOMExceptionLike('Aborted', 'AbortError');
      if (timedOut) throw new ApiError('Hyperliquid did not respond within 15s.', 'timeout');
      throw new ApiError('Network request failed. Check your connection.', 'network');
    }
    if (res.status === 429) {
      const wait = limiter.penalize();
      throw new ApiError(`Rate limited by Hyperliquid; pausing requests for ${Math.round(wait / 1000)}s.`, 'rate-limited', 429);
    }
    if (!res.ok) throw new ApiError(`Hyperliquid returned HTTP ${res.status}.`, 'http', res.status);
    const json: unknown = await res.json().catch(() => {
      throw new ApiError('Hyperliquid returned a response that is not valid JSON.', 'malformed');
    });
    const parsed = parse(json);
    if (parsed === null) throw new ApiError('Hyperliquid returned an unexpected response shape.', 'malformed');
    limiter.succeeded();
    return parsed;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

// ------------------------------------------------------------------ parsing helpers

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
/** Hyperliquid sends numbers as strings; NaN for anything unparseable. */
const num = (v: unknown): number => (typeof v === 'string' || typeof v === 'number' ? Number(v) : NaN);
const finite = (v: unknown, fallback = 0): number => {
  const n = num(v);
  return Number.isFinite(n) ? n : fallback;
};

// ------------------------------------------------------------------ account state

export interface Position {
  readonly coin: string;
  /** Signed size: positive long, negative short. */
  readonly size: number;
  readonly side: 'long' | 'short';
  readonly entryPx: number;
  readonly positionValue: number;
  readonly unrealizedPnl: number;
  /** Return on margin, as a fraction. */
  readonly roe: number;
  readonly liquidationPx: number | null;
  readonly leverage: number;
  readonly leverageType: 'cross' | 'isolated';
  readonly marginUsed: number;
  readonly fundingSinceOpen: number;
}

export interface AccountState {
  readonly accountValue: number;
  readonly totalNotional: number;
  readonly marginUsed: number;
  readonly maintenanceMargin: number;
  readonly withdrawable: number;
  readonly time: number;
  readonly positions: readonly Position[];
}

export function parseAccountState(raw: unknown): AccountState | null {
  if (!isObj(raw) || !isObj(raw.marginSummary) || !Array.isArray(raw.assetPositions)) return null;
  const m = raw.marginSummary;
  const positions: Position[] = [];
  for (const ap of raw.assetPositions) {
    const p = isObj(ap) && isObj(ap.position) ? ap.position : null;
    if (!p || typeof p.coin !== 'string') continue;
    const size = num(p.szi);
    if (!Number.isFinite(size) || size === 0) continue;
    const lev = isObj(p.leverage) ? p.leverage : {};
    const liq = num(p.liquidationPx);
    positions.push({
      coin: p.coin,
      size,
      side: size > 0 ? 'long' : 'short',
      entryPx: finite(p.entryPx),
      positionValue: finite(p.positionValue),
      unrealizedPnl: finite(p.unrealizedPnl),
      roe: finite(p.returnOnEquity),
      liquidationPx: Number.isFinite(liq) && liq > 0 ? liq : null,
      leverage: finite(lev.value, 1),
      leverageType: lev.type === 'isolated' ? 'isolated' : 'cross',
      marginUsed: finite(p.marginUsed),
      fundingSinceOpen: isObj(p.cumFunding) ? finite(p.cumFunding.sinceOpen) : 0,
    });
  }
  positions.sort((a, b) => b.positionValue - a.positionValue);
  return {
    accountValue: finite(m.accountValue),
    totalNotional: finite(m.totalNtlPos),
    marginUsed: finite(m.totalMarginUsed),
    maintenanceMargin: finite(raw.crossMaintenanceMarginUsed),
    withdrawable: finite(raw.withdrawable),
    time: finite(raw.time, Date.now()),
    positions,
  };
}

// ------------------------------------------------------------------ portfolio history

export type PortfolioWindow = 'day' | 'week' | 'month' | 'allTime';
export const PORTFOLIO_WINDOWS: readonly PortfolioWindow[] = ['day', 'week', 'month', 'allTime'];

export interface SeriesPoint {
  readonly t: number;
  readonly v: number;
}

export interface PortfolioSeries {
  readonly equity: readonly SeriesPoint[];
  /** Cumulative PnL since the window start. */
  readonly pnl: readonly SeriesPoint[];
  readonly volume: number;
}

export type Portfolio = Readonly<Record<PortfolioWindow, PortfolioSeries>>;

function parseSeries(raw: unknown): SeriesPoint[] {
  if (!Array.isArray(raw)) return [];
  const out: SeriesPoint[] = [];
  for (const pt of raw) {
    if (!Array.isArray(pt) || pt.length < 2) continue;
    const t = num(pt[0]);
    const v = num(pt[1]);
    if (Number.isFinite(t) && Number.isFinite(v)) out.push({ t, v });
  }
  return out.sort((a, b) => a.t - b.t);
}

export function parsePortfolio(raw: unknown): Portfolio | null {
  if (!Array.isArray(raw)) return null;
  const byKey = new Map<string, Obj>();
  for (const entry of raw) {
    if (Array.isArray(entry) && typeof entry[0] === 'string' && isObj(entry[1])) byKey.set(entry[0], entry[1]);
  }
  if (!PORTFOLIO_WINDOWS.some((w) => byKey.has(w))) return null;
  const pick = (w: PortfolioWindow): PortfolioSeries => {
    const o = byKey.get(w) ?? {};
    return { equity: parseSeries(o.accountValueHistory), pnl: parseSeries(o.pnlHistory), volume: finite(o.vlm) };
  };
  return { day: pick('day'), week: pick('week'), month: pick('month'), allTime: pick('allTime') };
}

// ------------------------------------------------------------------ markets

export interface Market {
  /** Venue-qualified name as the API spells it: `BTC`, or `xyz:NVDA` on a builder venue. */
  readonly coin: string;
  /** '' for the main venue; the builder venue's name otherwise. */
  readonly dex: string;
  readonly maxLeverage: number;
  /** The venue allows only isolated margin on this market. */
  readonly onlyIsolated: boolean;
  readonly szDecimals: number;
  readonly markPx: number;
  readonly prevDayPx: number;
  /** 24h change as a fraction. */
  readonly change24h: number;
  /** 24h notional volume, USD. */
  readonly volume24h: number;
  /** Open interest, USD (base OI × mark). */
  readonly openInterest: number;
  /** Hourly funding rate, as a fraction. */
  readonly funding: number;
  readonly oraclePx: number;
  readonly premium: number;
}

export function parseMarkets(raw: unknown, dex = ''): Market[] | null {
  if (!Array.isArray(raw) || raw.length < 2 || !isObj(raw[0]) || !Array.isArray(raw[0].universe) || !Array.isArray(raw[1])) return null;
  const universe = raw[0].universe as unknown[];
  const ctxs = raw[1] as unknown[];
  const out: Market[] = [];
  universe.forEach((u, i) => {
    const c = ctxs[i];
    if (!isObj(u) || !isObj(c) || typeof u.name !== 'string' || u.isDelisted === true) return;
    const markPx = finite(c.markPx);
    const prevDayPx = finite(c.prevDayPx);
    if (markPx <= 0) return;
    out.push({
      coin: u.name,
      dex,
      maxLeverage: finite(u.maxLeverage, 1),
      onlyIsolated: u.onlyIsolated === true,
      szDecimals: finite(u.szDecimals),
      markPx,
      prevDayPx,
      change24h: prevDayPx > 0 ? markPx / prevDayPx - 1 : 0,
      volume24h: finite(c.dayNtlVlm),
      openInterest: finite(c.openInterest) * markPx,
      funding: finite(c.funding),
      oraclePx: finite(c.oraclePx),
      premium: finite(c.premium),
    });
  });
  return out;
}

// ------------------------------------------------------------------ candles

export type CandleInterval = '1m' | '5m' | '15m' | '1h' | '4h' | '1d';

export interface Candle {
  readonly t: number;
  readonly o: number;
  readonly h: number;
  readonly l: number;
  readonly c: number;
  /** Base volume. */
  readonly v: number;
  readonly n: number;
}

export function parseCandles(raw: unknown): Candle[] | null {
  if (!Array.isArray(raw)) return null;
  const out: Candle[] = [];
  for (const c of raw) {
    if (!isObj(c)) continue;
    const k = { t: num(c.t), o: num(c.o), h: num(c.h), l: num(c.l), c: num(c.c), v: num(c.v), n: num(c.n) };
    if ([k.t, k.o, k.h, k.l, k.c].every(Number.isFinite)) out.push({ ...k, v: Number.isFinite(k.v) ? k.v : 0, n: Number.isFinite(k.n) ? k.n : 0 });
  }
  return out.sort((a, b) => a.t - b.t);
}

// ------------------------------------------------------------------ order book (L2) & funding history

export interface L2Level {
  readonly px: number;
  readonly sz: number;
  readonly n: number;
  readonly notional: number;
  readonly totalNotional: number;
}

export interface L2Book {
  readonly coin: string;
  readonly time: number;
  readonly bids: readonly L2Level[];
  readonly asks: readonly L2Level[];
  readonly mid: number;
  readonly spread: number;
  readonly spreadPct: number;
}

function parseBookSide(raw: unknown, limit = 12): L2Level[] {
  if (!Array.isArray(raw)) return [];
  const out: L2Level[] = [];
  let cum = 0;
  for (const row of raw) {
    if (out.length >= limit) break;
    if (!isObj(row)) continue;
    const px = num(row.px);
    const sz = num(row.sz);
    const n = finite(row.n, 1);
    if (!Number.isFinite(px) || !Number.isFinite(sz) || px <= 0 || sz <= 0) continue;
    const notional = px * sz;
    cum += notional;
    out.push({ px, sz, n, notional, totalNotional: cum });
  }
  return out;
}

export function parseL2Book(raw: unknown): L2Book | null {
  if (!isObj(raw) || !Array.isArray(raw.levels) || raw.levels.length < 2) return null;
  const bids = parseBookSide(raw.levels[0]);
  const asks = parseBookSide(raw.levels[1]);
  const bestBid = bids[0]?.px ?? 0;
  const bestAsk = asks[0]?.px ?? 0;
  const mid = bestBid > 0 && bestAsk > 0 ? (bestBid + bestAsk) / 2 : bestBid || bestAsk;
  const spread = bestBid > 0 && bestAsk > 0 ? Math.max(0, bestAsk - bestBid) : 0;
  return {
    coin: typeof raw.coin === 'string' ? raw.coin : '',
    time: finite(raw.time, Date.now()),
    bids,
    asks,
    mid,
    spread,
    spreadPct: mid > 0 ? spread / mid : 0,
  };
}

export interface FundingPoint {
  readonly t: number;
  readonly rate: number;
  readonly premium: number;
}

export function parseFundingHistory(raw: unknown): FundingPoint[] | null {
  if (!Array.isArray(raw)) return null;
  const out: FundingPoint[] = [];
  for (const row of raw) {
    if (!isObj(row)) continue;
    const t = num(row.time);
    const rate = num(row.fundingRate);
    if (!Number.isFinite(t) || !Number.isFinite(rate)) continue;
    out.push({ t, rate, premium: finite(row.premium) });
  }
  return out.sort((a, b) => a.t - b.t);
}

// ------------------------------------------------------------------ requests

export const fetchAccountState = (user: string, signal?: AbortSignal) =>
  postInfo({ type: 'clearinghouseState', user }, parseAccountState, { weight: 2, signal });

export const fetchPortfolio = (user: string, signal?: AbortSignal) => postInfo({ type: 'portfolio', user }, parsePortfolio, { signal });

/** Every listed perp on one venue: the main (crypto) venue by default, or a builder venue by name. */
export const fetchMarkets = (signal?: AbortSignal, dex = '') =>
  postInfo(dex ? { type: 'metaAndAssetCtxs', dex } : { type: 'metaAndAssetCtxs' }, (raw) => parseMarkets(raw, dex), { signal });

export function fetchCandles(coin: string, interval: CandleInterval, startTime: number, endTime: number, signal?: AbortSignal) {
  const spanMs: Record<CandleInterval, number> = { '1m': 60e3, '5m': 300e3, '15m': 900e3, '1h': 3600e3, '4h': 14400e3, '1d': 86400e3 };
  const expected = Math.ceil((endTime - startTime) / spanMs[interval]);
  return postInfo({ type: 'candleSnapshot', req: { coin, interval, startTime, endTime } }, parseCandles, {
    weight: 20 + Math.ceil(expected / 60),
    signal,
  });
}

/** One page (up to 2,000) of a wallet's most recent fills, for wallets outside the live set. */
export const fetchRecentFills = (user: string, signal?: AbortSignal): Promise<readonly Fill[]> =>
  postInfo({ type: 'userFills', user, aggregateByTime: true }, (raw) => parseFillBatch(raw)?.fills ?? null, { weight: 40, signal });

export const fetchL2Book = (coin: string, signal?: AbortSignal) =>
  postInfo({ type: 'l2Book', coin }, parseL2Book, { weight: 2, signal });

export const fetchFundingHistory = (coin: string, startTime: number, signal?: AbortSignal) =>
  postInfo({ type: 'fundingHistory', coin, startTime }, parseFundingHistory, { weight: 20, signal });
