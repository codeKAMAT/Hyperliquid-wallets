/**
 * The paper account: a simulated trading account that prices against live Hyperliquid data.
 *
 * Pure functions over an immutable account, so every rule is unit-tested and the UI cannot
 * drift from the maths. Margin is isolated per position, the same model Hyperliquid uses for
 * builder-venue markets: a position can lose at most the margin locked behind it.
 *
 *   balance    deposits − withdrawals + realized PnL − funding paid
 *   equity     balance + unrealized PnL
 *   available  balance − margin locked in positions − margin reserved by resting orders
 *
 * Liquidation follows Hyperliquid's isolated formula: the maintenance margin rate is half the
 * initial margin at the market's maximum leverage, and a position is closed when its equity
 * falls to maintenance.
 */
export type Side = 'long' | 'short';

export type PositionSource = { readonly kind: 'manual' } | { readonly kind: 'copy'; readonly copyId: string; readonly leader: string };

export interface PaperPosition {
  readonly id: string;
  readonly coin: string;
  readonly side: Side;
  /** Base units, always positive. */
  readonly size: number;
  readonly entryPx: number;
  readonly leverage: number;
  /** Isolated margin locked behind the position, USDC. */
  readonly margin: number;
  /** Maintenance margin rate (fraction of notional). */
  readonly mmr: number;
  readonly openedAt: number;
  readonly takeProfit: number | null;
  readonly stopLoss: number | null;
  /** Funding paid since open (negative when received), USDC. Already reflected in balance. */
  readonly funding: number;
  readonly source: PositionSource;
}

export interface PaperOrder {
  readonly id: string;
  readonly coin: string;
  readonly side: Side;
  readonly size: number;
  readonly limitPx: number;
  readonly leverage: number;
  readonly mmr: number;
  /** Margin reserved until the order fills or is cancelled. */
  readonly margin: number;
  readonly createdAt: number;
  readonly takeProfit: number | null;
  readonly stopLoss: number | null;
}

export type FillReason = 'market' | 'limit' | 'close' | 'take-profit' | 'stop-loss' | 'liquidation' | 'copy';

export interface PaperFill {
  readonly id: string;
  readonly at: number;
  readonly coin: string;
  /** The position side this fill opened or reduced. */
  readonly side: Side;
  readonly dir: 'open' | 'close';
  readonly size: number;
  readonly px: number;
  readonly notional: number;
  /** Realized PnL on a close, before funding. 0 on opens. */
  readonly pnl: number;
  /** Paper trading is fee-free; kept so statements and exports have the column. */
  readonly fee: number;
  /** Funding settled with this close (the closed share of the position's funding). */
  readonly funding: number;
  readonly reason: FillReason;
  readonly copyId?: string;
}

export type LedgerKind = 'deposit' | 'withdrawal' | 'realized' | 'funding';

export interface LedgerEntry {
  readonly id: string;
  readonly at: number;
  readonly kind: LedgerKind;
  /** Signed effect on balance, USDC. */
  readonly amount: number;
  readonly note: string;
}

export interface EquityPoint {
  readonly t: number;
  readonly v: number;
}

export interface PaperAccount {
  readonly version: 1;
  readonly createdAt: number;
  readonly balance: number;
  readonly positions: readonly PaperPosition[];
  readonly orders: readonly PaperOrder[];
  readonly fills: readonly PaperFill[];
  readonly ledger: readonly LedgerEntry[];
  readonly equity: readonly EquityPoint[];
  readonly lastTick: number;
}

export type Result = { readonly ok: true; readonly account: PaperAccount; readonly fill?: PaperFill } | { readonly ok: false; readonly error: string };

/** Live price and funding for one market, as the engine needs them. */
export interface MarkQuote {
  readonly px: number;
  /** Hourly funding rate (fraction). Longs pay when positive. */
  readonly funding: number;
  readonly maxLeverage: number;
}
export type Marks = Readonly<Record<string, MarkQuote>>;

export const STARTING_BALANCE = 10_000;
export const MIN_MARGIN = 1;
const EPS = 1e-9;
const MAX_FILLS = 500;
const MAX_LEDGER = 300;
const MAX_EQUITY_POINTS = 3_000;
const SNAPSHOT_EVERY_MS = 5 * 60_000;
/** Funding accrues only while Wake is open; a long absence counts as one tick, not days. */
const MAX_FUNDING_STEP_MS = 5 * 60_000;

let seq = 0;
export const paperId = (p: string) => `${p}_${Date.now().toString(36)}${(seq++).toString(36)}`;

export function emptyAccount(now = Date.now(), deposit = STARTING_BALANCE): PaperAccount {
  return {
    version: 1,
    createdAt: now,
    balance: deposit,
    positions: [],
    orders: [],
    fills: [],
    ledger: deposit > 0 ? [{ id: paperId('l'), at: now, kind: 'deposit', amount: deposit, note: 'Paper funds' }] : [],
    equity: [{ t: now, v: deposit }],
    lastTick: now,
  };
}

// ------------------------------------------------------------------ maths

/** Hyperliquid: maintenance margin is half the initial margin at max leverage. */
export function maintenanceRate(maxLeverage: number): number {
  return 1 / (2 * Math.max(1, maxLeverage));
}

/**
 * Isolated liquidation price. Equity at price p is margin + size·(p − entry) for a long; the
 * position is liquidated when that equals mmr·size·p. Solving gives the two closed forms below.
 */
export function liquidationPx(side: Side, entryPx: number, leverage: number, mmr: number): number {
  return side === 'long' ? (entryPx * (1 - 1 / leverage)) / (1 - mmr) : (entryPx * (1 + 1 / leverage)) / (1 + mmr);
}

export function unrealizedPnl(p: Pick<PaperPosition, 'side' | 'size' | 'entryPx'>, mark: number): number {
  return p.side === 'long' ? p.size * (mark - p.entryPx) : p.size * (p.entryPx - mark);
}

/** Return on the margin behind the position, as a fraction. */
export function roe(p: PaperPosition, mark: number): number {
  return p.margin > 0 ? unrealizedPnl(p, mark) / p.margin : 0;
}

export interface AccountSummary {
  readonly balance: number;
  readonly equity: number;
  readonly unrealized: number;
  readonly marginUsed: number;
  readonly reserved: number;
  readonly available: number;
  readonly notional: number;
  /** Total notional over equity. */
  readonly leverage: number;
  /** Realized PnL over the account's lifetime (all closes, before funding). */
  readonly realized: number;
  readonly fundingPaid: number;
  readonly deposited: number;
}

export function summarize(a: PaperAccount, marks: Marks): AccountSummary {
  let unrealized = 0;
  let marginUsed = 0;
  let notional = 0;
  for (const p of a.positions) {
    const px = marks[p.coin]?.px ?? p.entryPx;
    unrealized += unrealizedPnl(p, px);
    marginUsed += p.margin;
    notional += p.size * px;
  }
  const reserved = a.orders.reduce((s, o) => s + o.margin, 0);
  const equity = a.balance + unrealized;
  let realized = 0;
  let fundingPaid = 0;
  let deposited = 0;
  for (const l of a.ledger) {
    if (l.kind === 'realized') realized += l.amount;
    else if (l.kind === 'funding') fundingPaid -= l.amount;
    else deposited += l.amount;
  }
  // Funding on open positions is already out of balance but not yet in the ledger.
  fundingPaid += a.positions.reduce((s, p) => s + p.funding, 0);
  return {
    balance: a.balance,
    equity,
    unrealized,
    marginUsed,
    reserved,
    available: Math.max(0, a.balance - marginUsed - reserved),
    notional,
    leverage: equity > 0 ? notional / equity : 0,
    realized,
    fundingPaid,
    deposited,
  };
}

export interface BookLevel {
  readonly px: number;
  readonly sz: number;
}

/**
 * Average fill price for a market order of `notional` USDC, walking the live book level by
 * level. If the visible book is too thin, the rest fills at the last visible level.
 */
export function fillForNotional(levels: readonly BookLevel[], notional: number): { avgPx: number; size: number; levelsUsed: number } | null {
  if (!(notional > 0) || levels.length === 0) return null;
  let left = notional;
  let size = 0;
  let used = 0;
  for (const l of levels) {
    if (left <= EPS) break;
    const take = Math.min(left, l.px * l.sz);
    size += take / l.px;
    left -= take;
    used++;
  }
  if (left > EPS) size += left / levels[levels.length - 1].px;
  return { avgPx: notional / size, size, levelsUsed: used };
}

export interface TicketQuote {
  readonly margin: number;
  readonly notional: number;
  readonly size: number;
  readonly entryPx: number;
  readonly liquidationPx: number;
  /** Price impact versus the mark, as a fraction (positive = worse). */
  readonly impact: number;
  readonly fee: number;
  /** Estimated funding over the next 8 hours at the current rate (positive = you pay). */
  readonly funding8h: number;
}

/** What a ticket will do before it is sent: the numbers shown above the confirm button. */
export function quoteTicket(input: { side: Side; margin: number; leverage: number; mark: number; maxLeverage: number; funding: number; fillPx?: number }): TicketQuote | null {
  const { side, margin, leverage, mark } = input;
  if (!(margin > 0) || !(leverage >= 1) || !(mark > 0)) return null;
  const entryPx = input.fillPx && input.fillPx > 0 ? input.fillPx : mark;
  const notional = margin * leverage;
  const size = notional / entryPx;
  const impact = side === 'long' ? entryPx / mark - 1 : 1 - entryPx / mark;
  const sign = side === 'long' ? 1 : -1;
  return {
    margin,
    notional,
    size,
    entryPx,
    liquidationPx: liquidationPx(side, entryPx, leverage, maintenanceRate(input.maxLeverage)),
    impact,
    fee: 0,
    funding8h: sign * notional * input.funding * 8,
  };
}

// ------------------------------------------------------------------ trades

const sourceKey = (s: PositionSource) => (s.kind === 'copy' ? `copy:${s.copyId}` : 'manual');
const round = (n: number, dp = 8) => Math.round(n * 10 ** dp) / 10 ** dp;

function pushFill(a: PaperAccount, f: PaperFill): PaperAccount {
  return { ...a, fills: [f, ...a.fills].slice(0, MAX_FILLS) };
}

function pushLedger(a: PaperAccount, e: Omit<LedgerEntry, 'id'>): PaperAccount {
  if (Math.abs(e.amount) < 0.005) return a;
  return { ...a, ledger: [{ ...e, id: paperId('l') }, ...a.ledger].slice(0, MAX_LEDGER) };
}

function closeQty(a: PaperAccount, pos: PaperPosition, qty: number, px: number, reason: FillReason, now: number): { account: PaperAccount; fill: PaperFill } {
  const q = Math.min(qty, pos.size);
  const share = q / pos.size;
  const pnl = round(unrealizedPnl({ ...pos, size: q }, px), 6);
  const funding = round(pos.funding * share, 6);
  const fill: PaperFill = {
    id: paperId('f'),
    at: now,
    coin: pos.coin,
    side: pos.side,
    dir: 'close',
    size: q,
    px,
    notional: q * px,
    pnl,
    fee: 0,
    funding,
    reason,
    ...(pos.source.kind === 'copy' ? { copyId: pos.source.copyId } : {}),
  };
  const rest = pos.size - q;
  const positions =
    rest <= EPS * Math.max(1, pos.size)
      ? a.positions.filter((p) => p.id !== pos.id)
      : a.positions.map((p) => (p.id === pos.id ? { ...p, size: rest, margin: p.margin * (1 - share), funding: p.funding - funding } : p));
  let next: PaperAccount = { ...a, balance: a.balance + pnl, positions };
  next = pushLedger(next, { at: now, kind: 'realized', amount: pnl, note: `${reason === 'liquidation' ? 'Liquidated' : 'Closed'} ${pos.side} ${pos.coin}` });
  next = pushLedger(next, { at: now, kind: 'funding', amount: -funding, note: `Funding on ${pos.coin}` });
  return { account: pushFill(next, fill), fill };
}

export interface TradeInput {
  readonly coin: string;
  readonly side: Side;
  /** Base units to trade. */
  readonly size: number;
  readonly px: number;
  readonly leverage: number;
  readonly maxLeverage: number;
  readonly reason: FillReason;
  readonly source?: PositionSource;
  readonly takeProfit?: number | null;
  readonly stopLoss?: number | null;
  readonly now?: number;
  /**
   * A resting limit order is filling. Its reservation is released by removing the order first,
   * so the balance check still applies; only the minimum-size check is skipped.
   */
  readonly fromOrder?: boolean;
}

/**
 * Apply a fill to the account. Against an opposite position it reduces first and opens the
 * remainder the other way; with the same side it adds, averaging the entry.
 */
export function trade(a: PaperAccount, input: TradeInput): Result {
  const now = input.now ?? Date.now();
  const source = input.source ?? { kind: 'manual' };
  if (!(input.size > 0) || !(input.px > 0)) return { ok: false, error: 'Enter a size above zero.' };
  if (input.leverage < 1 || input.leverage > input.maxLeverage + EPS) return { ok: false, error: `Leverage must be between 1× and ${input.maxLeverage}×.` };
  const key = sourceKey(source);
  const existing = a.positions.find((p) => p.coin === input.coin && sourceKey(p.source) === key);
  let account = a;
  let size = input.size;
  let lastFill: PaperFill | undefined;

  if (existing && existing.side !== input.side) {
    const r = closeQty(account, existing, size, input.px, input.reason === 'market' ? 'close' : input.reason, now);
    account = r.account;
    lastFill = r.fill;
    size -= r.fill.size;
    if (size <= EPS * Math.max(1, input.size)) return { ok: true, account, fill: lastFill };
  }

  const margin = (size * input.px) / input.leverage;
  const available = summarize(account, {}).available;
  if (margin < MIN_MARGIN - EPS && !input.fromOrder) return { ok: false, error: `Minimum margin is $${MIN_MARGIN}.` };
  if (margin > available + 1e-6) return { ok: false, error: `Not enough available balance: this needs $${margin.toFixed(2)} margin and $${available.toFixed(2)} is free.` };

  const mmr = maintenanceRate(input.maxLeverage);
  const same = account.positions.find((p) => p.coin === input.coin && sourceKey(p.source) === key);
  let positions: PaperPosition[];
  if (same) {
    const total = same.size + size;
    const entryPx = (same.entryPx * same.size + input.px * size) / total;
    const totalMargin = same.margin + margin;
    positions = account.positions.map((p) =>
      p.id === same.id
        ? {
            ...p,
            size: total,
            entryPx,
            margin: totalMargin,
            leverage: (total * entryPx) / totalMargin,
            takeProfit: input.takeProfit !== undefined ? input.takeProfit : p.takeProfit,
            stopLoss: input.stopLoss !== undefined ? input.stopLoss : p.stopLoss,
          }
        : p,
    );
  } else {
    positions = [
      {
        id: paperId('p'),
        coin: input.coin,
        side: input.side,
        size,
        entryPx: input.px,
        leverage: input.leverage,
        margin,
        mmr,
        openedAt: now,
        takeProfit: input.takeProfit ?? null,
        stopLoss: input.stopLoss ?? null,
        funding: 0,
        source,
      },
      ...account.positions,
    ];
  }
  const fill: PaperFill = {
    id: paperId('f'),
    at: now,
    coin: input.coin,
    side: input.side,
    dir: 'open',
    size,
    px: input.px,
    notional: size * input.px,
    pnl: 0,
    fee: 0,
    funding: 0,
    reason: input.reason,
    ...(source.kind === 'copy' ? { copyId: source.copyId } : {}),
  };
  return { ok: true, account: pushFill({ ...account, positions }, fill), fill };
}

/** Close all or part (`fraction` 0–1) of a position at `px`. */
export function closePosition(a: PaperAccount, positionId: string, px: number, fraction = 1, reason: FillReason = 'close', now = Date.now()): Result {
  const pos = a.positions.find((p) => p.id === positionId);
  if (!pos) return { ok: false, error: 'That position is already closed.' };
  if (!(px > 0)) return { ok: false, error: 'No live price for this market yet.' };
  const f = Math.min(1, Math.max(0, fraction));
  if (f <= 0) return { ok: false, error: 'Choose how much to close.' };
  const r = closeQty(a, pos, f >= 1 ? pos.size : pos.size * f, px, reason, now);
  return { ok: true, account: r.account, fill: r.fill };
}

export function setTpSl(a: PaperAccount, positionId: string, takeProfit: number | null, stopLoss: number | null, mark: number): Result {
  const pos = a.positions.find((p) => p.id === positionId);
  if (!pos) return { ok: false, error: 'That position is already closed.' };
  const long = pos.side === 'long';
  if (takeProfit !== null && (long ? takeProfit <= mark : takeProfit >= mark)) return { ok: false, error: `Take profit must be ${long ? 'above' : 'below'} the current price.` };
  if (stopLoss !== null && (long ? stopLoss >= mark : stopLoss <= mark)) return { ok: false, error: `Stop loss must be ${long ? 'below' : 'above'} the current price.` };
  return { ok: true, account: { ...a, positions: a.positions.map((p) => (p.id === positionId ? { ...p, takeProfit, stopLoss } : p)) } };
}

export function placeLimit(
  a: PaperAccount,
  input: { coin: string; side: Side; margin: number; leverage: number; limitPx: number; maxLeverage: number; mark: number; takeProfit?: number | null; stopLoss?: number | null; now?: number },
): Result {
  const now = input.now ?? Date.now();
  if (!(input.limitPx > 0)) return { ok: false, error: 'Enter a limit price.' };
  if (!(input.margin >= MIN_MARGIN)) return { ok: false, error: `Minimum margin is $${MIN_MARGIN}.` };
  if (input.leverage < 1 || input.leverage > input.maxLeverage) return { ok: false, error: `Leverage must be between 1× and ${input.maxLeverage}×.` };
  // A limit that would fill immediately is a market order in disguise; say so instead.
  if (input.side === 'long' ? input.limitPx >= input.mark : input.limitPx <= input.mark) {
    return { ok: false, error: `A ${input.side === 'long' ? 'buy' : 'sell'} limit must be ${input.side === 'long' ? 'below' : 'above'} the current price, or use a market order.` };
  }
  const available = summarize(a, {}).available;
  if (input.margin > available + 1e-6) return { ok: false, error: `Not enough available balance: $${available.toFixed(2)} is free.` };
  const order: PaperOrder = {
    id: paperId('o'),
    coin: input.coin,
    side: input.side,
    size: (input.margin * input.leverage) / input.limitPx,
    limitPx: input.limitPx,
    leverage: input.leverage,
    mmr: maintenanceRate(input.maxLeverage),
    margin: input.margin,
    createdAt: now,
    takeProfit: input.takeProfit ?? null,
    stopLoss: input.stopLoss ?? null,
  };
  return { ok: true, account: { ...a, orders: [order, ...a.orders] } };
}

export function cancelOrder(a: PaperAccount, orderId: string): Result {
  if (!a.orders.some((o) => o.id === orderId)) return { ok: false, error: 'That order is no longer open.' };
  return { ok: true, account: { ...a, orders: a.orders.filter((o) => o.id !== orderId) } };
}

export function deposit(a: PaperAccount, amount: number, note = 'Paper funds', now = Date.now()): Result {
  if (!(amount > 0)) return { ok: false, error: 'Enter an amount above zero.' };
  if (amount > 1_000_000) return { ok: false, error: 'Paper deposits are capped at $1,000,000 at a time.' };
  return { ok: true, account: pushLedger({ ...a, balance: a.balance + amount }, { at: now, kind: 'deposit', amount, note }) };
}

export function withdraw(a: PaperAccount, amount: number, now = Date.now()): Result {
  if (!(amount > 0)) return { ok: false, error: 'Enter an amount above zero.' };
  const free = summarize(a, {}).available;
  if (amount > free + 1e-6) return { ok: false, error: `Only $${free.toFixed(2)} is free to withdraw; the rest backs open positions and orders.` };
  return { ok: true, account: pushLedger({ ...a, balance: a.balance - amount }, { at: now, kind: 'withdrawal', amount: -amount, note: 'Withdrawal' }) };
}

// ------------------------------------------------------------------ the clock

export type TickEvent =
  | { readonly kind: 'filled'; readonly coin: string; readonly side: Side; readonly px: number }
  | { readonly kind: 'take-profit' | 'stop-loss' | 'liquidation'; readonly coin: string; readonly side: Side; readonly px: number; readonly pnl: number };

/**
 * Advance the account to `now` against live marks: fill resting limits the price has crossed,
 * trigger take-profits, stop-losses and liquidations, accrue funding, and snapshot equity.
 * Markets without a mark are left alone.
 */
export function tick(a: PaperAccount, marks: Marks, now = Date.now()): { account: PaperAccount; events: TickEvent[] } {
  const events: TickEvent[] = [];
  let account = a;

  for (const o of a.orders) {
    const m = marks[o.coin];
    if (!m) continue;
    const crossed = o.side === 'long' ? m.px <= o.limitPx : m.px >= o.limitPx;
    if (!crossed) continue;
    const without = { ...account, orders: account.orders.filter((x) => x.id !== o.id) };
    const r = trade(without, { coin: o.coin, side: o.side, size: o.size, px: o.limitPx, leverage: o.leverage, maxLeverage: m.maxLeverage, reason: 'limit', takeProfit: o.takeProfit, stopLoss: o.stopLoss, now, fromOrder: true });
    if (r.ok) {
      account = r.account;
      events.push({ kind: 'filled', coin: o.coin, side: o.side, px: o.limitPx });
    }
  }

  for (const p of account.positions) {
    const m = marks[p.coin];
    if (!m) continue;
    const long = p.side === 'long';
    const liq = liquidationPx(p.side, p.entryPx, p.leverage, p.mmr);
    let trigger: { reason: 'liquidation' | 'take-profit' | 'stop-loss'; px: number } | null = null;
    if (long ? m.px <= liq : m.px >= liq) trigger = { reason: 'liquidation', px: liq };
    else if (p.stopLoss !== null && (long ? m.px <= p.stopLoss : m.px >= p.stopLoss)) trigger = { reason: 'stop-loss', px: p.stopLoss };
    else if (p.takeProfit !== null && (long ? m.px >= p.takeProfit : m.px <= p.takeProfit)) trigger = { reason: 'take-profit', px: p.takeProfit };
    if (!trigger) continue;
    const r = closeQty(account, p, p.size, trigger.px, trigger.reason, now);
    account = r.account;
    events.push({ kind: trigger.reason, coin: p.coin, side: p.side, px: trigger.px, pnl: r.fill.pnl });
  }

  const step = Math.min(Math.max(0, now - account.lastTick), MAX_FUNDING_STEP_MS);
  if (step > 0 && account.positions.length) {
    let paid = 0;
    const positions = account.positions.map((p) => {
      const m = marks[p.coin];
      if (!m) return p;
      const payment = (p.side === 'long' ? 1 : -1) * p.size * m.px * m.funding * (step / 3_600_000);
      paid += payment;
      return { ...p, funding: p.funding + payment };
    });
    account = { ...account, positions, balance: account.balance - paid };
  }

  const last = account.equity[account.equity.length - 1];
  if (!last || now - last.t >= SNAPSHOT_EVERY_MS) {
    const eq = summarize(account, marks).equity;
    account = { ...account, equity: [...account.equity, { t: now, v: round(eq, 2) }].slice(-MAX_EQUITY_POINTS) };
  }
  return { account: { ...account, lastTick: now }, events };
}

// ------------------------------------------------------------------ statements

export interface CoinStatement {
  readonly coin: string;
  readonly pnl: number;
  readonly funding: number;
  readonly trades: number;
  readonly volume: number;
}

export interface Statement {
  readonly from: number;
  readonly to: number;
  readonly realized: number;
  readonly funding: number;
  readonly fees: number;
  readonly net: number;
  readonly closes: number;
  readonly wins: number;
  readonly winRate: number;
  readonly volume: number;
  readonly best: PaperFill | null;
  readonly worst: PaperFill | null;
  readonly byCoin: readonly CoinStatement[];
}

/** Realized results between two instants: what a tax or performance report is built from. */
export function statement(a: PaperAccount, from: number, to: number): Statement {
  const fills = a.fills.filter((f) => f.at >= from && f.at < to);
  const closes = fills.filter((f) => f.dir === 'close');
  const byCoin = new Map<string, { pnl: number; funding: number; trades: number; volume: number }>();
  for (const f of fills) {
    const c = byCoin.get(f.coin) ?? { pnl: 0, funding: 0, trades: 0, volume: 0 };
    c.volume += f.notional;
    if (f.dir === 'close') {
      c.pnl += f.pnl;
      c.funding += f.funding;
      c.trades += 1;
    }
    byCoin.set(f.coin, c);
  }
  const realized = closes.reduce((s, f) => s + f.pnl, 0);
  const funding = closes.reduce((s, f) => s + f.funding, 0);
  const wins = closes.filter((f) => f.pnl > 0).length;
  const sorted = [...closes].sort((x, y) => y.pnl - x.pnl);
  return {
    from,
    to,
    realized,
    funding,
    fees: 0,
    net: realized - funding,
    closes: closes.length,
    wins,
    winRate: closes.length ? wins / closes.length : 0,
    volume: fills.reduce((s, f) => s + f.notional, 0),
    best: sorted[0] ?? null,
    worst: sorted.length ? sorted[sorted.length - 1] : null,
    byCoin: [...byCoin.entries()].map(([coin, c]) => ({ coin, ...c })).sort((x, y) => Math.abs(y.pnl) - Math.abs(x.pnl)),
  };
}

/** Restore a persisted account; null when absent, corrupt or from another schema version. */
export function restoreAccount(raw: unknown): PaperAccount | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const a = raw as Partial<PaperAccount>;
  if (a.version !== 1 || typeof a.balance !== 'number' || !Number.isFinite(a.balance) || !Array.isArray(a.positions) || !Array.isArray(a.fills)) return null;
  return {
    version: 1,
    createdAt: typeof a.createdAt === 'number' ? a.createdAt : Date.now(),
    balance: a.balance,
    positions: a.positions,
    orders: Array.isArray(a.orders) ? a.orders : [],
    fills: a.fills,
    ledger: Array.isArray(a.ledger) ? a.ledger : [],
    equity: Array.isArray(a.equity) ? a.equity : [],
    lastTick: typeof a.lastTick === 'number' ? a.lastTick : Date.now(),
  };
}
