import { rng } from '../saas/demo';
import { LEADERBOARD, leaderName } from '../saas/leaderboard';
import type { Copy } from './copy';
import { type EquityPoint, type Marks, type PaperAccount, type Side, closePosition, deposit, emptyAccount, paperId, placeLimit, summarize, trade, unrealizedPnl } from './paper';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** Markets the demo history trades, crypto and equities, in rough order of how often. */
const DEMO_COINS = ['BTC', 'ETH', 'xyz:NVDA', 'SOL', 'HYPE', 'xyz:GOLD', 'xyz:TSLA', 'xyz:SP500', 'xyz:AAPL'] as const;


function gauss(r: () => number): number {
  // Box–Muller; r() is never exactly 0 for mulberry32 in practice, but guard anyway.
  const u = Math.max(r(), 1e-9);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r());
}

export interface DemoSeed {
  readonly account: PaperAccount;
  readonly copies: readonly Copy[];
}

/**
 * A month of believable paper-trading history, built by replaying trades through the same
 * pure functions the live account uses, so balances, the ledger, fills and statements all
 * reconcile. Prices are anchored to today's live marks so nothing looks stale.
 *
 * `liveLeader` is followed by an active copy from the start; its positions arrive on the first
 * live sync rather than being invented here.
 */
export function seedDemo(marks: Marks, now: number, liveLeader?: { address: string; label: string }): DemoSeed {
  const r = rng(20261216);
  const start = now - 30 * DAY;
  let a = emptyAccount(start, 10_000);
  a = { ...a, ledger: a.ledger.map((l) => ({ ...l, note: 'Opening paper balance' })) };
  const equity: EquityPoint[] = [{ t: start, v: 10_000 }];
  const available = DEMO_COINS.filter((c) => marks[c]);
  if (available.length === 0) return { account: { ...a, lastTick: now }, copies: [] };

  // The stopped copy followed a real account from the bundled leaderboard snapshot.
  const past = LEADERBOARD.rows[3] ?? LEADERBOARD.rows[0];
  const pastCopy: Copy = {
    id: paperId('c'),
    leader: past?.address ?? '0x0000000000000000000000000000000000000000',
    label: past ? leaderName(past) : 'Past leader',
    settings: { allocation: 2_000, maxLeverage: 5, stopLoss: 0.25, copyExisting: true },
    status: 'stopped',
    startedAt: start + 9 * DAY,
    stoppedAt: start + 15 * DAY,
    lastSyncAt: start + 15 * DAY,
    baseline: {},
    log: [],
  };

  let t = start + 6 * HOUR;
  let toppedUp = false;
  const copyLog: Copy['log'][number][] = [];
  const trades = 26;
  for (let i = 0; i < trades && t < now - 4 * DAY; i++) {
    if (!toppedUp && t > now - 13 * DAY) {
      const d = deposit(a, 5_000, 'Top-up', t);
      if (d.ok) a = d.account;
      equity.push({ t, v: summarize(a, {}).equity });
      toppedUp = true;
    }
    const coin = available[Math.floor(r() * r() * available.length)];
    const m = marks[coin];
    const side: Side = r() < 0.62 ? 'long' : 'short';
    const leverage = Math.min(m.maxLeverage, [2, 3, 5, 5, 10][Math.floor(r() * 5)]);
    const margin = Math.round(250 + r() * 1_150);
    // Prices drift back in time around today's mark: a few percent, more for longer ago.
    const age = (now - t) / (30 * DAY);
    const entry = m.px * (1 + gauss(r) * 0.045 * (0.4 + age));
    const edge = r() < 0.6 ? 1 : -1; // ~60% winners
    const move = edge * (0.004 + Math.abs(gauss(r)) * 0.022);
    const exit = side === 'long' ? entry * (1 + move) : entry * (1 - move);
    const held = (2 + r() * 30) * HOUR;
    const isCopy = t >= pastCopy.startedAt && t < (pastCopy.stoppedAt ?? 0);
    const source = isCopy ? ({ kind: 'copy', copyId: pastCopy.id, leader: pastCopy.leader } as const) : undefined;

    const opened = trade(a, { coin, side, size: (margin * leverage) / entry, px: entry, leverage, maxLeverage: m.maxLeverage, reason: isCopy ? 'copy' : 'market', source, now: t });
    if (!opened.ok) continue;
    a = opened.account;
    const pos = a.positions[0];
    // Funding over the hold at a typical +0.00125%/h, paid by longs.
    const fundingPaid = (side === 'long' ? 1 : -1) * pos.size * entry * 0.0000125 * (held / HOUR);
    a = { ...a, balance: a.balance - fundingPaid, positions: a.positions.map((p) => (p.id === pos.id ? { ...p, funding: fundingPaid } : p)) };
    if (isCopy) copyLog.unshift({ at: t, text: `Opened ${side} ${coin.replace('xyz:', '')} ${leverage}× to mirror the leader`, tone: 'info' });

    // Two intermediate equity marks while the trade is open, so the curve breathes.
    for (const f of [0.33, 0.66]) {
      const px = entry + (exit - entry) * f + entry * gauss(r) * 0.006;
      equity.push({ t: t + held * f, v: Math.round((a.balance + unrealizedPnl(pos, px)) * 100) / 100 });
    }
    const closed = closePosition(a, pos.id, exit, 1, isCopy ? 'copy' : 'close', t + held);
    if (!closed.ok) continue;
    a = closed.account;
    equity.push({ t: t + held, v: Math.round(a.balance * 100) / 100 });
    if (isCopy && closed.fill) copyLog.unshift({ at: t + held, text: `Closed ${side} ${coin.replace('xyz:', '')}: ${closed.fill.pnl >= 0 ? '+' : '−'}$${Math.abs(closed.fill.pnl).toFixed(2)}`, tone: closed.fill.pnl >= 0 ? 'up' : 'down' });
    t += held + (4 + r() * 18) * HOUR;
  }

  // Open positions, entered over the last few days near today's prices.
  const open: { coin: string; side: Side; margin: number; leverage: number; drift: number; ago: number; tp?: number; sl?: number }[] = [
    { coin: 'BTC', side: 'long', margin: 1_400, leverage: 5, drift: -0.021, ago: 2.2 * DAY, tp: 1.06, sl: 0.94 },
    { coin: 'xyz:NVDA', side: 'long', margin: 900, leverage: 3, drift: 0.012, ago: 20 * HOUR },
    { coin: 'xyz:GOLD', side: 'short', margin: 650, leverage: 4, drift: 0.016, ago: 3.1 * DAY, sl: 1.05 },
    { coin: 'HYPE', side: 'long', margin: 500, leverage: 3, drift: -0.035, ago: 5 * DAY },
  ];
  for (const o of open) {
    const m = marks[o.coin];
    if (!m) continue;
    const leverage = Math.min(o.leverage, m.maxLeverage);
    const entry = m.px * (1 + o.drift);
    const res = trade(a, {
      coin: o.coin,
      side: o.side,
      size: (o.margin * leverage) / entry,
      px: entry,
      leverage,
      maxLeverage: m.maxLeverage,
      reason: 'market',
      takeProfit: o.tp ? entry * o.tp : null,
      stopLoss: o.sl ? entry * o.sl : null,
      now: now - o.ago,
    });
    if (res.ok) a = res.account;
  }
  a = { ...a, fills: [...a.fills].sort((x, y) => y.at - x.at) };

  // One resting order a little below market, to show the open-orders tab.
  const sol = marks.SOL;
  if (sol) {
    const lim = placeLimit(a, { coin: 'SOL', side: 'long', margin: 400, leverage: Math.min(5, sol.maxLeverage), limitPx: Math.round(sol.px * 0.95 * 100) / 100, maxLeverage: sol.maxLeverage, mark: sol.px, now: now - 6 * HOUR });
    if (lim.ok) a = lim.account;
  }

  equity.sort((x, y) => x.t - y.t);
  const final = summarize(a, marks).equity;
  // Last stretch: walk from the last closed balance to today's equity as positions moved.
  const lastT = equity[equity.length - 1].t;
  const lastV = equity[equity.length - 1].v;
  for (let k = 1; k <= 12; k++) {
    const f = k / 12;
    const tt = lastT + (now - lastT) * f;
    equity.push({ t: tt, v: Math.round((lastV + (final - lastV) * f + (k < 12 ? gauss(r) * final * 0.003 : 0)) * 100) / 100 });
  }

  const copies: Copy[] = [
    {
      ...pastCopy,
      log: [
        { at: pastCopy.stoppedAt ?? now, text: 'Stopped by you. Open positions were closed at market.', tone: 'warn' },
        ...copyLog,
        { at: pastCopy.startedAt, text: `Started copying with $${pastCopy.settings.allocation.toLocaleString('en-US')} at up to ${pastCopy.settings.maxLeverage}×`, tone: 'info' },
      ],
    },
  ];
  if (liveLeader) {
    const startedAt = now - 5 * DAY;
    copies.unshift({
      id: paperId('c'),
      leader: liveLeader.address.toLowerCase(),
      label: liveLeader.label,
      settings: { allocation: 4_000, maxLeverage: 5, stopLoss: 0.3, copyExisting: true },
      status: 'active',
      startedAt,
      stoppedAt: null,
      lastSyncAt: null,
      baseline: {},
      log: [{ at: startedAt, text: 'Started copying with $4,000 at up to 5×', tone: 'info' }],
    });
  }
  return { account: { ...a, equity, lastTick: now }, copies };
}
