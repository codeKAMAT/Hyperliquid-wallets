import { useEffect, useMemo, useState } from 'react';
import { WALLETS, type WalletConfig } from '../domain/config';
import { toNumber } from '../domain/decimal';
import { compareNewestFirst, type Fill } from '../domain/fills';
import { useSession } from '../state/SessionProvider';
import { type AccountState, type Portfolio, type PortfolioSeries, type PortfolioWindow, fetchAccountState, fetchPortfolio } from './info';
import { useQuery } from './query';

/**
 * Live-session helpers for the SaaS screens: the merged tape across every streamed wallet, and
 * account state for several wallets in one request batch.
 */

export interface TapeFill extends Fill {
  readonly address: string;
  readonly label: string;
  readonly usd: number;
}

/**
 * Newest-first union of every live wallet's fills (already deduplicated per wallet by its
 * repository), re-merged when any wallet changes. Capped so a busy tape stays cheap to render.
 */
export function useLiveTape(limit = 400): { fills: readonly TapeFill[]; wallets: readonly WalletConfig[] } {
  const session = useSession();
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const unsubs = [...session.repositories.values()].map((r) => r.state.subscribe(() => setTick((n) => n + 1)));
    return () => unsubs.forEach((u) => u());
  }, [session]);
  const fills = useMemo(() => {
    void tick;
    const all: TapeFill[] = [];
    for (const w of session.wallets) {
      const s = session.repositories.get(w.address)?.state.get();
      if (!s) continue;
      for (const f of s.fills.slice(0, limit)) all.push({ ...f, address: w.address, label: w.label, usd: toNumber(f.notional) });
    }
    return all.sort(compareNewestFirst).slice(0, limit);
  }, [session, tick, limit]);
  return { fills, wallets: session.wallets };
}

/** Account state for a fixed set of addresses (the live desk, a watchlist), polled together. */
export function useAccountStates(addresses: readonly string[], refreshMs = 30_000) {
  const key = addresses.length ? `accounts:${addresses.map((a) => a.toLowerCase()).join(',')}` : null;
  return useQuery<Record<string, AccountState | null>>(
    key,
    async (signal) => {
      const results = await Promise.allSettled(addresses.map((a) => fetchAccountState(a, signal)));
      const out: Record<string, AccountState | null> = {};
      results.forEach((r, i) => (out[addresses[i].toLowerCase()] = r.status === 'fulfilled' ? r.value : null));
      return out;
    },
    { staleMs: 15_000, refreshMs },
  );
}

export const LIVE_ADDRESSES: readonly string[] = WALLETS.map((w) => w.address);

export interface Exposure {
  readonly coin: string;
  readonly long: number;
  readonly short: number;
  readonly net: number;
  readonly gross: number;
  readonly upnl: number;
  readonly holders: number;
}

/** Aggregate positions across accounts by market, largest gross exposure first. */
export function aggregateExposure(accounts: readonly (AccountState | null | undefined)[]): Exposure[] {
  const by = new Map<string, { long: number; short: number; upnl: number; holders: number }>();
  for (const a of accounts) {
    if (!a) continue;
    for (const p of a.positions) {
      const e = by.get(p.coin) ?? { long: 0, short: 0, upnl: 0, holders: 0 };
      if (p.size > 0) e.long += p.positionValue;
      else e.short += p.positionValue;
      e.upnl += p.unrealizedPnl;
      e.holders += 1;
      by.set(p.coin, e);
    }
  }
  return [...by.entries()]
    .map(([coin, e]) => ({ coin, ...e, net: e.long - e.short, gross: e.long + e.short }))
    .sort((a, b) => b.gross - a.gross);
}

/** Fills per weekday (Mon=0) × hour, in local time. */
export function activityGrid(fills: readonly Pick<Fill, 'time'>[]): number[][] {
  const grid = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
  for (const f of fills) {
    const d = new Date(f.time);
    grid[(d.getDay() + 6) % 7][d.getHours()] += 1;
  }
  return grid;
}

/** Notional traded per coin, largest first. */
export function volumeByCoin(fills: readonly Fill[]): { coin: string; usd: number; count: number }[] {
  const by = new Map<string, { usd: number; count: number }>();
  for (const f of fills) {
    const e = by.get(f.coin) ?? { usd: 0, count: 0 };
    e.usd += toNumber(f.notional);
    e.count += 1;
    by.set(f.coin, e);
  }
  return [...by.entries()].map(([coin, e]) => ({ coin, ...e })).sort((a, b) => b.usd - a.usd);
}

/** Daily changes from a cumulative series (PnL per day from cumulative PnL). */
export function dailyDeltas(series: readonly { t: number; v: number }[]): { t: number; v: number }[] {
  const byDay = new Map<number, { first: number; last: number }>();
  for (const p of series) {
    const day = new Date(p.t).setHours(0, 0, 0, 0);
    const e = byDay.get(day);
    if (!e) byDay.set(day, { first: p.v, last: p.v });
    else e.last = p.v;
  }
  const days = [...byDay.entries()].sort((a, b) => a[0] - b[0]);
  return days.map(([t, e], i) => ({ t, v: e.last - (i === 0 ? e.first : days[i - 1][1].last) }));
}

/** Portfolio history for several wallets at once (compare). */
export function usePortfolios(addresses: readonly string[]) {
  const key = addresses.length ? `portfolios:${addresses.map((a) => a.toLowerCase()).join(',')}` : null;
  return useQuery<Record<string, Portfolio | null>>(
    key,
    async (signal) => {
      const results = await Promise.allSettled(addresses.map((a) => fetchPortfolio(a, signal)));
      const out: Record<string, Portfolio | null> = {};
      results.forEach((r, i) => (out[addresses[i].toLowerCase()] = r.status === 'fulfilled' ? r.value : null));
      return out;
    },
    { staleMs: 300_000 },
  );
}

/** Largest peak-to-trough fall of a series, as a fraction (0.25 = −25%). */
export function maxDrawdown(series: readonly { v: number }[]): number {
  let peak = -Infinity;
  let worst = 0;
  for (const p of series) {
    if (p.v > peak) peak = p.v;
    if (peak > 0) worst = Math.max(worst, (peak - p.v) / peak);
  }
  return worst;
}

/** PnL as a percentage of the equity at the start of the window (deposits don't count as gains). */
export function returnSeries(equity: readonly { t: number; v: number }[], pnl: readonly { t: number; v: number }[]): { t: number; v: number }[] {
  const base = equity.find((p) => p.v > 0)?.v ?? 0;
  if (!base) return [];
  return pnl.map((p) => ({ t: p.t, v: (p.v / base) * 100 }));
}

function sampleSeriesAt(pts: readonly { t: number; v: number }[], t: number): number {
  if (pts.length === 0) return 0;
  if (t <= pts[0].t) return pts[0].v;
  const last = pts[pts.length - 1];
  if (t >= last.t) return last.v;
  let lo = 0;
  let hi = pts.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (pts[mid].t <= t) lo = mid;
    else hi = mid;
  }
  const a = pts[lo];
  const b = pts[hi];
  if (b.t === a.t) return a.v;
  return a.v + ((t - a.t) / (b.t - a.t)) * (b.v - a.v);
}

/** Combine multiple wallets' portfolio series (equity or cumulative PnL) onto one aligned time grid. */
export function aggregatePortfolioSeries(
  portfolios: Readonly<Record<string, Portfolio | null | undefined>>,
  addresses: readonly string[],
  window: PortfolioWindow,
  metric: keyof Pick<PortfolioSeries, 'pnl' | 'equity'>,
): { t: number; v: number }[] {
  const series = addresses
    .map((a) => portfolios[a.toLowerCase()]?.[window]?.[metric] ?? [])
    .filter((pts) => pts.length > 1);
  if (series.length === 0) return [];
  const grid = series.reduce((best, cur) => (cur.length > best.length ? cur : best), series[0]);
  return grid.map((pt) => ({
    t: pt.t,
    v: series.reduce((sum, pts) => sum + sampleSeriesAt(pts, pt.t), 0),
  }));
}

export interface WalletTradeStats {
  readonly totalFills: number;
  readonly volumeUsd: number;
  readonly realizedPnl: number;
  readonly feesPaid: number;
  readonly closingFills: number;
  readonly wins: number;
  readonly losses: number;
  readonly winRate: number | null;
  readonly avgTradeUsd: number;
  readonly buyVolumeUsd: number;
  readonly sellVolumeUsd: number;
}

/** Summarize execution quality and realized performance across a wallet's fills. */
export function walletTradeStats(fills: readonly Fill[]): WalletTradeStats {
  let volumeUsd = 0;
  let realizedPnl = 0;
  let feesPaid = 0;
  let closingFills = 0;
  let wins = 0;
  let losses = 0;
  let buyVolumeUsd = 0;
  let sellVolumeUsd = 0;
  for (const f of fills) {
    const usd = toNumber(f.notional);
    if (Number.isFinite(usd)) {
      volumeUsd += usd;
      if (f.side === 'B') buyVolumeUsd += usd;
      else sellVolumeUsd += usd;
    }
    const closed = Number(f.closedPnl);
    if (Number.isFinite(closed) && closed !== 0) {
      realizedPnl += closed;
      closingFills++;
      if (closed > 0) wins++;
      else losses++;
    }
    const fee = Number(f.fee);
    if (Number.isFinite(fee)) feesPaid += fee;
  }
  return {
    totalFills: fills.length,
    volumeUsd,
    realizedPnl,
    feesPaid,
    closingFills,
    wins,
    losses,
    winRate: closingFills > 0 ? wins / closingFills : null,
    avgTradeUsd: fills.length > 0 ? volumeUsd / fills.length : 0,
    buyVolumeUsd,
    sellVolumeUsd,
  };
}
