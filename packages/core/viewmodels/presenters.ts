/**
 * Pure presentation logic: domain/repository state in, display-ready strings and view states out.
 * No React, no I/O, so every rule here is unit-tested.
 */
import type { AlertItem, AlertRule } from '../data/repositories/alertRepository';
import type { WalletState } from '../data/repositories/walletRepository';
import type { ConnState } from '../data/remote/wsClient';
import { shortAddress, type WalletConfig } from '../domain/config';
import { formatPrice, formatUsd, formatUsdCompact, formatUsdShort, parseDecimal, toNumber } from '../domain/decimal';
import type { ThresholdResult } from '../domain/threshold';
import { compareNewestFirst, type Fill, type Side } from '../domain/fills';
import { formatAgo, formatDateTime, sideLabel, sideVerb, trimCents } from '../shared/format';
import type { Tone } from './connectionStatus';

// ------------------------------------------------------------------ identity

/** Two-or-three character monogram: "Trader 1" → "T1", "Whale Alpha" → "WA", "Avery (demo)" → "AV". */
export function monogram(label: string): string {
  const words = label
    .replace(/\([^)]*\)/g, ' ')
    .split(/\s+/)
    .map((w) => w.replace(/[^\p{L}\p{N}]/gu, ''))
    .filter(Boolean);
  if (words.length === 0) return '?';
  const last = words[words.length - 1];
  if (words.length > 1 && /^\d{1,2}$/.test(last)) return (words[0][0] + last).toUpperCase();
  if (words.length > 1) return (words[0][0] + words[1][0]).toUpperCase();
  return words[0].slice(0, 2).toUpperCase();
}

// ------------------------------------------------------------------ trades

/** "0.1 @ $64,000" */
export function sizeAtPrice(f: { sz: string; px: string }): string {
  return `${f.sz} @ ${formatPrice(f.px)}`;
}

/** "0.1 @ $64,000, Open Long" */
export function tradeDetail(f: { sz: string; px: string; dir: string }): string {
  return `${sizeAtPrice(f)}${f.dir ? `, ${f.dir}` : ''}`;
}

export function lastTradeText(latest: Fill | undefined, now: number): string {
  return latest ? `Last trade ${formatAgo(latest.time, now)}` : 'No trades loaded yet';
}

// ------------------------------------------------------------------ flow strip

export interface FlowBar {
  readonly key: string;
  readonly side: Side;
  /** 0..1: trade value on a log scale, relative to the other bars in the strip. */
  readonly level: number;
}

export interface FlowView {
  /** Oldest first (left to right), so the newest print is at the right edge. */
  readonly bars: readonly FlowBar[];
  readonly buys: number;
  readonly sells: number;
  readonly accessibilityLabel: string;
}

export const FLOW_BARS = 24;

/** The wallet's most recent prints as a strip of bars: colour = side, height = size. */
export function presentFlow(fills: readonly Fill[], max = FLOW_BARS): FlowView {
  const recent = fills.slice(0, max);
  const logs = recent.map((f) => Math.log10(Math.max(1, toNumber(f.notional))));
  const lo = Math.min(...logs);
  const hi = Math.max(...logs);
  const bars: FlowBar[] = [];
  let buys = 0;
  for (let i = recent.length - 1; i >= 0; i--) {
    const f = recent[i];
    if (f.side === 'B') buys++;
    bars.push({ key: f.key, side: f.side, level: hi > lo ? (logs[i] - lo) / (hi - lo) : 0.5 });
  }
  const sells = recent.length - buys;
  return {
    bars,
    buys,
    sells,
    accessibilityLabel: recent.length ? `Last ${recent.length} trades: ${buys} buys, ${sells} sells` : 'No recent trades',
  };
}

// ------------------------------------------------------------------ alert rules

export interface RuleSummary {
  readonly kind: 'none' | 'on' | 'paused';
  readonly text: string;
}

export function ruleSummary(rule: AlertRule | undefined, noneText = 'No alert set'): RuleSummary {
  const threshold = rule ? parseDecimal(rule.threshold) : null;
  if (!rule || !threshold) return { kind: 'none', text: noneText };
  return rule.enabled
    ? { kind: 'on', text: `Alert on trades ≥ ${formatUsdShort(threshold)}` }
    : { kind: 'paused', text: `Alert paused (≥ ${formatUsdShort(threshold)})` };
}

/** Short form for list rows: "Alert ≥ $100M", "Alert paused", or nothing. */
export function ruleChip(rule: AlertRule | undefined): { readonly text: string; readonly on: boolean } | null {
  const threshold = rule ? parseDecimal(rule.threshold) : null;
  if (!rule || !threshold) return null;
  return rule.enabled ? { text: `Alert ≥ ${formatUsdCompact(threshold)}`, on: true } : { text: 'Alert paused', on: false };
}

export const THRESHOLD_PRESETS = ['1,000', '10,000', '50,000', '100,000'] as const;

/** The saved threshold as the user would type it ("10,000"). */
export function thresholdInputFromRule(rule: AlertRule | undefined): string {
  return rule ? Number(rule.threshold).toLocaleString('en-US', { maximumFractionDigits: 6 }) : '';
}

// ------------------------------------------------------------------ alerts inbox / toast

export function alertHeadline(a: Pick<AlertItem, 'label' | 'side' | 'notionalText' | 'coin'>): string {
  return `${a.label} ${sideVerb(a.side)} ${a.notionalText} of ${a.coin}`;
}

export interface AlertRowView {
  readonly id: string;
  readonly address: string;
  readonly read: boolean;
  readonly side: Side;
  readonly title: string;
  readonly amount: string;
  readonly detail: string;
  readonly ago: string;
  readonly when: string;
  readonly matched: string;
  readonly accessibilityLabel: string;
}

export function presentAlertRow(a: AlertItem, now: number): AlertRowView {
  return {
    id: a.id,
    address: a.address,
    read: a.read,
    side: a.side,
    title: `${a.label} ${sideVerb(a.side)} ${a.coin}`,
    amount: a.notionalText,
    detail: tradeDetail(a),
    ago: formatAgo(a.fillTime, now),
    when: formatDateTime(a.fillTime, now),
    matched: `Matched your alert ≥ ${trimCents(a.thresholdText)}`,
    accessibilityLabel: `${a.read ? '' : 'Unread. '}${alertHeadline(a)}, ${formatAgo(a.fillTime, now)}`,
  };
}

// ------------------------------------------------------------------ watchlist card

export type CardTradeView =
  | {
      readonly kind: 'trade';
      /** Identity of the latest fill: changes only when a new trade arrives (drives the change highlight). */
      readonly id: string;
      readonly side: Side;
      readonly sideWord: 'Buy' | 'Sell';
      readonly coin: string;
      readonly notional: string;
      readonly detail: string;
      readonly ago: string;
    }
  | { readonly kind: 'message'; readonly text: string };

/** A single fill as the compact "latest trade" shown on wallet rows. */
function presentTrade(f: Fill, now: number): CardTradeView {
  return {
    kind: 'trade',
    id: f.key,
    side: f.side,
    sideWord: sideLabel(f.side),
    coin: f.coin,
    notional: f.notionalText,
    detail: tradeDetail(f),
    ago: formatAgo(f.time, now),
  };
}

export function presentCardTrade(
  w: Pick<WalletState, 'fills' | 'emptyReason' | 'history' | 'snapshotSeen'>,
  online: boolean,
  now: number,
): CardTradeView {
  const f = w.fills[0];
  if (f) return presentTrade(f, now);
  if (w.emptyReason === 'no-fills') return { kind: 'message', text: 'No trades found for this wallet yet.' };
  if (w.emptyReason === 'no-perp-fills' && w.history !== 'loading') {
    return { kind: 'message', text: "No recent perp trades (only spot or other venues, which aren't shown)." };
  }
  if (!online) return { kind: 'message', text: 'No saved trades yet. They load when you reconnect.' };
  return { kind: 'message', text: w.snapshotSeen ? 'Looking further back for the latest perp trade…' : 'Loading latest trade…' };
}

// ------------------------------------------------------------------ wallet feed

export type FeedEmptyView =
  | { readonly kind: 'loading'; readonly title: string }
  | { readonly kind: 'message'; readonly title: string; readonly body: string }
  | { readonly kind: 'error'; readonly title: string; readonly body: string | null; readonly action: 'retryHistory' };

type FeedState = Pick<WalletState, 'fills' | 'history' | 'historyError' | 'emptyReason' | 'older' | 'olderError'>;

export function presentFeedEmpty(s: FeedState, filtersActive: boolean, online: boolean): FeedEmptyView {
  if (s.history === 'error' && s.fills.length === 0) {
    return { kind: 'error', title: "Couldn't load trade history", body: s.historyError, action: 'retryHistory' };
  }
  if (s.emptyReason === 'no-fills') {
    return { kind: 'message', title: 'No trades yet', body: 'Hyperliquid has no trades for this wallet. New trades will appear here as they happen.' };
  }
  if (s.emptyReason === 'no-perp-fills' && s.history === 'loaded') {
    return {
      kind: 'message',
      title: 'No perp trades',
      body: "This wallet's available history only has spot or other-venue trades, which this monitor doesn't show.",
    };
  }
  if (s.fills.length > 0 && filtersActive) {
    return { kind: 'message', title: 'No trades match these filters', body: 'Clear the symbol or choose All to see every trade.' };
  }
  if (!online) {
    return { kind: 'message', title: "You're offline", body: "There are no saved trades for this wallet on this device yet. They'll load when you reconnect." };
  }
  return { kind: 'loading', title: 'Loading trades…' };
}

export type FeedFooterView =
  | null
  | { readonly kind: 'loading' }
  | { readonly kind: 'note'; readonly text: string }
  | { readonly kind: 'loadOlder'; readonly title: string; readonly error: string | null; readonly disabled: boolean };

export function presentFeedFooter(s: FeedState, online: boolean): FeedFooterView {
  if (s.fills.length === 0) return null;
  if (s.older === 'loading') return { kind: 'loading' };
  if (s.older === 'exhausted') {
    return s.history === 'loaded'
      ? { kind: 'note', text: 'Start of available history. Hyperliquid keeps only the 10,000 most recent trades per wallet.' }
      : null;
  }
  if (s.history !== 'loaded') {
    return online ? null : { kind: 'note', text: "Showing saved trades only. Full history loads when you're back online." };
  }
  if (!online) return { kind: 'loadOlder', title: 'Load older trades', error: 'Connect to the internet to load older trades.', disabled: true };
  return {
    kind: 'loadOlder',
    title: s.older === 'error' ? 'Retry loading older trades' : 'Load older trades',
    error: s.older === 'error' ? s.olderError : null,
    disabled: false,
  };
}

export function loadedCountText(
  s: Pick<WalletState, 'fills' | 'outOfScope' | 'malformed'>,
  shown: number,
  filtersActive: boolean,
): string {
  return (
    (filtersActive ? `Showing ${shown.toLocaleString()} of ` : '') +
    `${s.fills.length.toLocaleString()} trades loaded` +
    (s.outOfScope > 0 ? `, ${s.outOfScope.toLocaleString()} spot/other-venue hidden` : '') +
    (s.malformed > 0 ? `, ${s.malformed} malformed ignored` : '')
  );
}

// ------------------------------------------------------------------ chunking and recognition helpers

/**
 * A 0x address split into 4-character groups ("0x f5d8 1a13 … ad53") so it can be read and
 * compared chunk by chunk. Display only: copying always uses the unbroken address.
 */
export function addressChunks(address: string): string[] {
  const hex = address.startsWith('0x') ? address.slice(2) : address;
  const groups = hex.match(/.{1,4}/g) ?? [];
  return address.startsWith('0x') ? ['0x', ...groups] : groups;
}

/**
 * The symbols this wallet trades most, from its newest fills (most frequent first, ties by
 * recency), offered as one-tap filters so nobody has to remember or type a ticker.
 */
export function topSymbols(fills: readonly Pick<Fill, 'coin'>[], limit = 6, window = 300): string[] {
  const counts = new Map<string, { n: number; first: number }>();
  const n = Math.min(fills.length, window);
  for (let i = 0; i < n; i++) {
    const c = counts.get(fills[i].coin);
    if (c) c.n++;
    else counts.set(fills[i].coin, { n: 1, first: i });
  }
  return [...counts.entries()]
    .sort((a, b) => b[1].n - a[1].n || a[1].first - b[1].first)
    .slice(0, limit)
    .map(([coin]) => coin);
}

/** Positive inline feedback under the threshold field, with the amount written out in full. */
export function thresholdPreview(result: ThresholdResult): string | null {
  return result.ok ? `You'll be alerted for any single trade worth ${trimCents(formatUsd(result.dec))} or more.` : null;
}

// ------------------------------------------------------------------ signed-out live preview

export interface PreviewRowView {
  readonly address: string;
  readonly label: string;
  readonly shortAddress: string;
  readonly trade: CardTradeView;
  readonly flow: FlowView | null;
  readonly accessibilityLabel: string;
}

/**
 * One wallet on the signed-out landing preview: its latest in-scope perp trade and the recent
 * buy/sell strip. `fills` is undefined until the wallet's subscription snapshot arrives.
 */
export function presentPreviewRow(wallet: WalletConfig, fills: readonly Fill[] | undefined, now: number): PreviewRowView {
  const base = { address: wallet.address, label: wallet.label, shortAddress: shortAddress(wallet.address) };
  if (fills === undefined || fills.length === 0) {
    const text = fills === undefined ? 'Waiting for trades…' : 'No recent perp trades';
    return { ...base, trade: { kind: 'message', text }, flow: null, accessibilityLabel: `${wallet.label}: ${text}` };
  }
  const trade = presentTrade(fills[0], now);
  const spoken = trade.kind === 'trade' ? `${trade.sideWord} ${trade.coin}, ${trade.notional}, ${trade.ago}` : '';
  return { ...base, trade, flow: presentFlow(fills), accessibilityLabel: `${wallet.label}: latest trade ${spoken}` };
}

/** Newest-first union of two fill lists, without duplicates, capped to what the preview draws. */
export function mergePreviewFills(prev: readonly Fill[], incoming: readonly Fill[], limit = FLOW_BARS): Fill[] {
  const seen = new Set<string>();
  const out: Fill[] = [];
  for (const f of [...incoming, ...prev].sort(compareNewestFirst)) {
    if (seen.has(f.key)) continue;
    seen.add(f.key);
    out.push(f);
    if (out.length === limit) break;
  }
  return out;
}

/** The preview socket's state in one word, for the "Live" indicator. */
export function previewStatus(state: ConnState): { readonly tone: Tone; readonly label: string } {
  switch (state) {
    case 'open':
      return { tone: 'ok', label: 'Live' };
    case 'waiting':
      return { tone: 'warn', label: 'Reconnecting' };
    case 'offline':
      return { tone: 'bad', label: 'Offline' };
    case 'paused':
    case 'stopped':
      return { tone: 'idle', label: 'Paused' };
    default:
      return { tone: 'idle', label: 'Connecting' };
  }
}

// ------------------------------------------------------------------ desktop overview summary

export interface OverviewWalletInput {
  readonly wallet: WalletConfig;
  readonly latestFills: readonly Fill[];
  readonly live: boolean;
  readonly rule: AlertRule | undefined;
}

export interface OverviewSummaryView {
  readonly totalWallets: number;
  readonly liveWallets: number;
  readonly armedRules: number;
  readonly pausedRules: number;
  readonly totalPrints: number;
  readonly buys: number;
  readonly sells: number;
  readonly buyPct: number | null;
  readonly latestPrint: {
    readonly address: string;
    readonly walletLabel: string;
    readonly coin: string;
    readonly side: Side;
    readonly sideWord: 'Buy' | 'Sell';
    readonly notional: string;
    readonly ago: string;
  } | null;
}

/**
 * Pure aggregate metrics for the desktop Overview header cards, derived strictly from live
 * per-wallet windows and saved alert rules already in memory.
 */
export function presentOverviewSummary(inputs: readonly OverviewWalletInput[], now: number): OverviewSummaryView {
  let liveWallets = 0;
  let armedRules = 0;
  let pausedRules = 0;
  let buys = 0;
  let sells = 0;
  let newest: { wallet: WalletConfig; fill: Fill } | null = null;

  for (const item of inputs) {
    if (item.live) liveWallets++;
    if (item.rule) {
      if (item.rule.enabled) armedRules++;
      else pausedRules++;
    }
    const windowFills = item.latestFills.slice(0, FLOW_BARS);
    for (const f of windowFills) {
      if (f.side === 'B') buys++;
      else sells++;
    }
    const head = item.latestFills[0];
    if (head && (!newest || compareNewestFirst(head, newest.fill) < 0)) {
      newest = { wallet: item.wallet, fill: head };
    }
  }

  const totalPrints = buys + sells;
  return {
    totalWallets: inputs.length,
    liveWallets,
    armedRules,
    pausedRules,
    totalPrints,
    buys,
    sells,
    buyPct: totalPrints > 0 ? Math.round((buys / totalPrints) * 100) : null,
    latestPrint: newest
      ? {
          address: newest.wallet.address,
          walletLabel: newest.wallet.label,
          coin: newest.fill.coin,
          side: newest.fill.side,
          sideWord: sideLabel(newest.fill.side),
          notional: newest.fill.notionalText,
          ago: formatAgo(newest.fill.time, now),
        }
      : null,
  };
}
