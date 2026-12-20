import type { AccountState } from '../saas/info';
import { type Marks, type PaperAccount, type PaperPosition, type Side, unrealizedPnl } from './paper';

/**
 * Copy trading: mirror a real Hyperliquid wallet's open positions into the paper account,
 * scaled to the allocation you give it.
 *
 * Each sync reads the leader's live positions and works out a target for every coin:
 *
 *   target = leader size × (allocation ÷ leader account value)
 *
 * capped at your leverage limit and scaled down as a whole if the margin it needs would exceed
 * the allocation. The difference between target and what the copy holds becomes trades. Coins
 * the leader has left are closed. Syncs run while Wake is open (every 30 seconds); this is a
 * simulation, so nothing is ever sent to an exchange.
 */
export interface CopySettings {
  /** Most margin this copy may use, USDC. */
  readonly allocation: number;
  /** Never copy above this leverage, whatever the leader uses. */
  readonly maxLeverage: number;
  /** Stop copying and close everything if the copy loses this fraction of its allocation. */
  readonly stopLoss: number | null;
  /** Mirror positions the leader already holds (true) or only exposure added from now on. */
  readonly copyExisting: boolean;
}

export type CopyStatus = 'active' | 'paused' | 'stopped';

export interface CopyLogEntry {
  readonly at: number;
  readonly text: string;
  readonly tone: 'info' | 'up' | 'down' | 'warn';
}

export interface Copy {
  readonly id: string;
  readonly leader: string;
  readonly label: string;
  readonly settings: CopySettings;
  readonly status: CopyStatus;
  readonly startedAt: number;
  readonly stoppedAt: number | null;
  readonly lastSyncAt: number | null;
  /**
   * Leader exposure (signed base size) that predates the copy, per coin. Only used when
   * copyExisting is false; it ratchets toward zero as the leader trims those positions.
   */
  readonly baseline: Readonly<Record<string, number>>;
  readonly log: readonly CopyLogEntry[];
}

export const MIN_COPY_ALLOCATION = 100;
/** Adjustments smaller than this (USD notional) are ignored, so rounding noise is not traded. */
export const MIN_COPY_TRADE_USD = 20;
/**
 * Scaled-down positions smaller than this (USD notional) are not held at all. A whale's $2,000
 * side bet becomes $20 at a small allocation: dust that clutters the account and teaches nothing.
 */
export const MIN_COPY_POSITION_USD = 50;
const MAX_LOG = 60;

export function validateCopySettings(s: CopySettings, available: number): string | null {
  if (!(s.allocation >= MIN_COPY_ALLOCATION)) return `Allocate at least $${MIN_COPY_ALLOCATION}.`;
  if (s.allocation > available + 1e-6) return `You have $${available.toFixed(2)} available. Lower the allocation or add paper funds.`;
  if (!(s.maxLeverage >= 1 && s.maxLeverage <= 50)) return 'Leverage limit must be between 1× and 50×.';
  if (s.stopLoss !== null && !(s.stopLoss > 0 && s.stopLoss < 1)) return 'Stop loss must be between 1% and 99%.';
  return null;
}

export function appendLog(c: Copy, entry: CopyLogEntry): Copy {
  return { ...c, log: [entry, ...c.log].slice(0, MAX_LOG) };
}

const signed = (p: Pick<PaperPosition, 'side' | 'size'>) => (p.side === 'long' ? p.size : -p.size);

/** The leader's signed exposure per coin right now. */
export function leaderExposure(leader: Pick<AccountState, 'positions'>): Record<string, { size: number; leverage: number }> {
  const out: Record<string, { size: number; leverage: number }> = {};
  for (const p of leader.positions) out[p.coin] = { size: p.size, leverage: p.leverage };
  return out;
}

/** Move the baseline toward the leader: trimmed pre-existing exposure never comes back as "old". */
export function ratchetBaseline(baseline: Readonly<Record<string, number>>, leader: Readonly<Record<string, { size: number }>>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [coin, b] of Object.entries(baseline)) {
    const l = leader[coin]?.size ?? 0;
    if (Math.sign(l) === Math.sign(b) && l !== 0) {
      const kept = Math.sign(b) * Math.min(Math.abs(b), Math.abs(l));
      if (kept !== 0) out[coin] = kept;
    }
  }
  return out;
}

export interface CopyAction {
  readonly coin: string;
  readonly side: Side;
  /** Base units to trade in `side`'s direction. */
  readonly size: number;
  readonly leverage: number;
  readonly kind: 'open' | 'add' | 'reduce' | 'close' | 'flip';
}

export interface CopyPlan {
  readonly actions: readonly CopyAction[];
  readonly baseline: Record<string, number>;
  /** Leader coins that could not be copied (no live price), for the log. */
  readonly skipped: readonly string[];
  /** Fraction the targets were scaled by to fit the allocation (1 when they fit). */
  readonly fit: number;
}

/**
 * What to trade so this copy matches its leader. Pure: the caller executes the actions against
 * the paper account and records the outcome.
 */
export function planCopy(
  copy: Copy,
  leader: Pick<AccountState, 'accountValue' | 'positions'>,
  held: readonly PaperPosition[],
  marks: Marks,
  { minTradeUsd = MIN_COPY_TRADE_USD, minPositionUsd = MIN_COPY_POSITION_USD }: { minTradeUsd?: number; minPositionUsd?: number } = {},
): CopyPlan {
  const exposure = leaderExposure(leader);
  const baseline = copy.settings.copyExisting ? {} : ratchetBaseline(copy.baseline, exposure);
  const scale = leader.accountValue > 0 ? copy.settings.allocation / leader.accountValue : 0;
  const skipped: string[] = [];

  const targets: Record<string, { size: number; leverage: number }> = {};
  let marginNeed = 0;
  for (const [coin, l] of Object.entries(exposure)) {
    const m = marks[coin];
    if (!m) {
      skipped.push(coin);
      continue;
    }
    const effective = l.size - (baseline[coin] ?? 0);
    if (effective === 0) continue;
    const leverage = Math.max(1, Math.min(Math.round(l.leverage) || 1, copy.settings.maxLeverage, m.maxLeverage));
    const size = effective * scale;
    targets[coin] = { size, leverage };
    marginNeed += (Math.abs(size) * m.px) / leverage;
  }
  const fit = marginNeed > copy.settings.allocation && marginNeed > 0 ? copy.settings.allocation / marginNeed : 1;

  const actions: CopyAction[] = [];
  const coins = new Set([...Object.keys(targets), ...held.map((p) => p.coin)]);
  for (const coin of coins) {
    const m = marks[coin];
    if (!m) continue;
    const pos = held.find((p) => p.coin === coin);
    const cur = pos ? signed(pos) : 0;
    const scaled = (targets[coin]?.size ?? 0) * fit;
    const tgt = Math.abs(scaled) * m.px < minPositionUsd ? 0 : scaled;
    const delta = tgt - cur;
    const closing = tgt === 0 && cur !== 0;
    if (!closing && Math.abs(delta) * m.px < minTradeUsd) continue;
    if (delta === 0) continue;
    const kind: CopyAction['kind'] = closing ? 'close' : cur === 0 ? 'open' : Math.sign(tgt) !== Math.sign(cur) ? 'flip' : Math.abs(tgt) > Math.abs(cur) ? 'add' : 'reduce';
    actions.push({ coin, side: delta > 0 ? 'long' : 'short', size: Math.abs(delta), leverage: targets[coin]?.leverage ?? pos?.leverage ?? 1, kind });
  }
  // Reductions first, so the margin they free can back the opens.
  const order = { close: 0, reduce: 1, flip: 2, add: 3, open: 4 } as const;
  actions.sort((a, b) => order[a.kind] - order[b.kind]);
  return { actions, baseline, skipped, fit };
}

export interface CopyPerformance {
  readonly realized: number;
  readonly unrealized: number;
  readonly funding: number;
  readonly pnl: number;
  /** PnL over allocation. */
  readonly roi: number;
  readonly marginUsed: number;
  readonly positions: number;
  readonly trades: number;
}

export function copyPerformance(copy: Copy, account: PaperAccount, marks: Marks): CopyPerformance {
  let realized = 0;
  let funding = 0;
  let trades = 0;
  for (const f of account.fills) {
    if (f.copyId !== copy.id) continue;
    trades++;
    if (f.dir === 'close') {
      realized += f.pnl;
      funding += f.funding;
    }
  }
  let unrealized = 0;
  let marginUsed = 0;
  let positions = 0;
  for (const p of account.positions) {
    if (p.source.kind !== 'copy' || p.source.copyId !== copy.id) continue;
    positions++;
    marginUsed += p.margin;
    unrealized += unrealizedPnl(p, marks[p.coin]?.px ?? p.entryPx);
    funding += p.funding;
  }
  const pnl = realized + unrealized - funding;
  return { realized, unrealized, funding, pnl, roi: copy.settings.allocation > 0 ? pnl / copy.settings.allocation : 0, marginUsed, positions, trades };
}

/** The copy's own open positions. */
export function copyPositions(account: PaperAccount, copyId: string): PaperPosition[] {
  return account.positions.filter((p) => p.source.kind === 'copy' && p.source.copyId === copyId);
}

/** True when the copy's loss has reached its stop. */
export function hitStopLoss(copy: Copy, perf: CopyPerformance): boolean {
  return copy.settings.stopLoss !== null && perf.pnl <= -copy.settings.stopLoss * copy.settings.allocation;
}
