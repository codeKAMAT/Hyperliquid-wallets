import {
  type Marks,
  cancelOrder,
  closePosition,
  deposit,
  emptyAccount,
  fillForNotional,
  liquidationPx,
  maintenanceRate,
  placeLimit,
  quoteTicket,
  restoreAccount,
  setTpSl,
  statement,
  summarize,
  tick,
  trade,
  withdraw,
} from '../paper';

const T0 = Date.UTC(2026, 11, 1);
const marks = (px: number, funding = 0, maxLeverage = 40): Marks => ({ BTC: { px, funding, maxLeverage } });
const ok = <T extends { ok: boolean }>(r: T) => {
  if (!r.ok) throw new Error(`expected ok: ${JSON.stringify(r)}`);
  return r as Extract<T, { ok: true }>;
};

const openLong = (px = 100_000, margin = 1_000, leverage = 10) =>
  ok(trade(emptyAccount(T0), { coin: 'BTC', side: 'long', size: (margin * leverage) / px, px, leverage, maxLeverage: 40, reason: 'market', now: T0 })).account;

describe('margin maths', () => {
  it('maintenance is half the initial margin at max leverage', () => {
    expect(maintenanceRate(40)).toBeCloseTo(0.0125);
    expect(maintenanceRate(10)).toBeCloseTo(0.05);
  });

  it('isolated liquidation leaves exactly maintenance margin', () => {
    const entry = 100_000;
    const lev = 10;
    const mmr = maintenanceRate(40);
    const size = 0.1;
    const margin = (size * entry) / lev;
    const long = liquidationPx('long', entry, lev, mmr);
    expect(margin + size * (long - entry)).toBeCloseTo(mmr * size * long, 6);
    const short = liquidationPx('short', entry, lev, mmr);
    expect(margin + size * (entry - short)).toBeCloseTo(mmr * size * short, 6);
    expect(long).toBeLessThan(entry);
    expect(short).toBeGreaterThan(entry);
  });

  it('quotes margin × leverage, impact and funding before sending', () => {
    const q = quoteTicket({ side: 'long', margin: 500, leverage: 4, mark: 100, maxLeverage: 20, funding: 0.0001, fillPx: 100.1 })!;
    expect(q.notional).toBe(2_000);
    expect(q.size).toBeCloseTo(2_000 / 100.1);
    expect(q.impact).toBeCloseTo(0.001);
    expect(q.funding8h).toBeCloseTo(2_000 * 0.0001 * 8);
    expect(q.fee).toBe(0);
    expect(quoteTicket({ side: 'long', margin: 0, leverage: 4, mark: 100, maxLeverage: 20, funding: 0 })).toBeNull();
  });

  it('walks the book for a market fill and spills past the visible depth', () => {
    const asks = [
      { px: 100, sz: 1 },
      { px: 101, sz: 1 },
    ];
    const small = fillForNotional(asks, 50)!;
    expect(small.avgPx).toBe(100);
    const big = fillForNotional(asks, 100 + 101 + 102)!;
    // 1 @100, 1 @101, the rest at the last visible level
    expect(big.size).toBeCloseTo(2 + 102 / 101);
    expect(big.avgPx).toBeGreaterThan(100);
    expect(fillForNotional([], 10)).toBeNull();
  });
});

describe('trades', () => {
  it('opens an isolated position and locks its margin', () => {
    const a = openLong();
    const s = summarize(a, marks(100_000));
    expect(a.positions).toHaveLength(1);
    expect(s.marginUsed).toBeCloseTo(1_000);
    expect(s.available).toBeCloseTo(9_000);
    expect(s.equity).toBeCloseTo(10_000);
    expect(summarize(a, marks(101_000)).unrealized).toBeCloseTo(100);
  });

  it('refuses a trade it cannot margin, with the numbers', () => {
    const r = trade(emptyAccount(T0), { coin: 'BTC', side: 'long', size: 2, px: 100_000, leverage: 10, maxLeverage: 40, reason: 'market' });
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error).toMatch(/needs \$20000\.00 margin and \$10000\.00 is free/);
    expect(trade(emptyAccount(T0), { coin: 'BTC', side: 'long', size: 0.01, px: 100_000, leverage: 50, maxLeverage: 40, reason: 'market' }).ok).toBe(false);
  });

  it('adds to the same side at an averaged entry', () => {
    let a = openLong(100_000);
    a = ok(trade(a, { coin: 'BTC', side: 'long', size: 0.1, px: 110_000, leverage: 10, maxLeverage: 40, reason: 'market' })).account;
    expect(a.positions).toHaveLength(1);
    expect(a.positions[0].size).toBeCloseTo(0.2);
    expect(a.positions[0].entryPx).toBeCloseTo(105_000);
    expect(a.positions[0].margin).toBeCloseTo(2_100);
  });

  it('an opposite trade reduces first, then flips the remainder', () => {
    let a = openLong(100_000); // 0.1 BTC long
    const r = ok(trade(a, { coin: 'BTC', side: 'short', size: 0.15, px: 102_000, leverage: 5, maxLeverage: 40, reason: 'market', now: T0 + 1 }));
    a = r.account;
    expect(a.positions).toHaveLength(1);
    expect(a.positions[0].side).toBe('short');
    expect(a.positions[0].size).toBeCloseTo(0.05);
    expect(a.balance).toBeCloseTo(10_000 + 200);
    expect(a.fills.find((f) => f.dir === 'close')?.pnl).toBeCloseTo(200);
  });

  it('closes part or all of a position and books realized PnL', () => {
    let a = openLong(100_000);
    const id = a.positions[0].id;
    a = ok(closePosition(a, id, 105_000, 0.5)).account;
    expect(a.positions[0].size).toBeCloseTo(0.05);
    expect(a.positions[0].margin).toBeCloseTo(500);
    expect(a.balance).toBeCloseTo(10_250);
    a = ok(closePosition(a, id, 95_000)).account;
    expect(a.positions).toHaveLength(0);
    expect(a.balance).toBeCloseTo(10_000);
    expect(summarize(a, {}).realized).toBeCloseTo(0);
    expect(closePosition(a, id, 1).ok).toBe(false);
  });

  it('validates take-profit and stop-loss against the side', () => {
    const a = openLong(100_000);
    const id = a.positions[0].id;
    expect(setTpSl(a, id, 99_000, null, 100_000).ok).toBe(false);
    expect(setTpSl(a, id, null, 101_000, 100_000).ok).toBe(false);
    const r = ok(setTpSl(a, id, 110_000, 95_000, 100_000));
    expect(r.account.positions[0].takeProfit).toBe(110_000);
  });
});

describe('limit orders', () => {
  it('reserves margin, rejects marketable limits, and cancels', () => {
    const a0 = emptyAccount(T0);
    expect(placeLimit(a0, { coin: 'BTC', side: 'long', margin: 500, leverage: 5, limitPx: 101_000, maxLeverage: 40, mark: 100_000 }).ok).toBe(false);
    const a = ok(placeLimit(a0, { coin: 'BTC', side: 'long', margin: 500, leverage: 5, limitPx: 95_000, maxLeverage: 40, mark: 100_000 })).account;
    expect(summarize(a, {}).available).toBeCloseTo(9_500);
    expect(ok(cancelOrder(a, a.orders[0].id)).account.orders).toHaveLength(0);
  });

  it('fills when the mark crosses, at the limit price', () => {
    const a = ok(placeLimit(emptyAccount(T0), { coin: 'BTC', side: 'long', margin: 500, leverage: 5, limitPx: 95_000, maxLeverage: 40, mark: 100_000 })).account;
    expect(tick(a, marks(96_000), T0 + 1_000).account.orders).toHaveLength(1);
    const r = tick(a, marks(94_500), T0 + 2_000);
    expect(r.account.orders).toHaveLength(0);
    expect(r.account.positions[0].entryPx).toBe(95_000);
    expect(r.account.positions[0].margin).toBeCloseTo(500);
    expect(r.events).toEqual([{ kind: 'filled', coin: 'BTC', side: 'long', px: 95_000 }]);
  });
});

describe('the clock', () => {
  it('triggers stop-loss and take-profit at their prices', () => {
    let a = openLong(100_000);
    a = ok(setTpSl(a, a.positions[0].id, 110_000, 97_000, 100_000)).account;
    const sl = tick(a, marks(96_500), T0 + 1);
    expect(sl.events[0]).toMatchObject({ kind: 'stop-loss', px: 97_000 });
    expect(sl.account.balance).toBeCloseTo(10_000 - 300);
    const tp = tick(a, marks(111_000), T0 + 1);
    expect(tp.events[0]).toMatchObject({ kind: 'take-profit', px: 110_000 });
  });

  it('liquidates at the liquidation price, losing margin minus maintenance', () => {
    const a = openLong(100_000, 1_000, 10);
    const liq = liquidationPx('long', 100_000, 10, maintenanceRate(40));
    const r = tick(a, marks(liq - 1), T0 + 1);
    expect(r.events[0].kind).toBe('liquidation');
    expect(r.account.positions).toHaveLength(0);
    const loss = 10_000 - r.account.balance;
    expect(loss).toBeLessThan(1_000);
    expect(loss).toBeGreaterThan(850);
  });

  it('accrues funding while open, capped per tick, longs paying positive rates', () => {
    const a = openLong(100_000); // $10k notional
    const r = tick(a, marks(100_000, 0.0001), T0 + 60 * 60_000);
    // capped at 5 minutes: 10,000 × 0.0001 × (5/60)
    expect(r.account.positions[0].funding).toBeCloseTo(10_000 * 0.0001 * (5 / 60), 6);
    expect(r.account.balance).toBeCloseTo(10_000 - 10_000 * 0.0001 * (5 / 60), 6);
  });

  it('snapshots equity at most every five minutes', () => {
    const a = openLong();
    const r1 = tick(a, marks(100_000), T0 + 60_000);
    expect(r1.account.equity).toHaveLength(a.equity.length);
    const r2 = tick(r1.account, marks(101_000), T0 + 6 * 60_000);
    expect(r2.account.equity.at(-1)).toEqual({ t: T0 + 6 * 60_000, v: 10_100 });
  });
});

describe('funds and statements', () => {
  it('deposits, and withdraws only what is free', () => {
    let a = openLong();
    a = ok(deposit(a, 2_500, 'Bank transfer')).account;
    expect(a.balance).toBe(12_500);
    expect(withdraw(a, 12_000).ok).toBe(false);
    a = ok(withdraw(a, 11_000)).account;
    expect(a.balance).toBe(1_500);
    expect(deposit(a, -5).ok).toBe(false);
  });

  it('summarises realized results, win rate and per-coin breakdown', () => {
    let a = openLong(100_000);
    a = ok(closePosition(a, a.positions[0].id, 102_000, 1, 'close', T0 + 10)).account;
    a = ok(trade(a, { coin: 'BTC', side: 'short', size: 0.1, px: 102_000, leverage: 10, maxLeverage: 40, reason: 'market', now: T0 + 20 })).account;
    a = ok(closePosition(a, a.positions[0].id, 103_000, 1, 'close', T0 + 30)).account;
    const s = statement(a, T0, T0 + 100);
    expect(s.closes).toBe(2);
    expect(s.wins).toBe(1);
    expect(s.winRate).toBe(0.5);
    expect(s.realized).toBeCloseTo(200 - 100);
    expect(s.best?.pnl).toBeCloseTo(200);
    expect(s.worst?.pnl).toBeCloseTo(-100);
    expect(s.byCoin[0].coin).toBe('BTC');
    expect(s.fees).toBe(0);
  });

  it('restores only a well-formed version-1 account', () => {
    const a = openLong();
    expect(restoreAccount(JSON.parse(JSON.stringify(a)))?.positions).toHaveLength(1);
    expect(restoreAccount({ version: 2 })).toBeNull();
    expect(restoreAccount(null)).toBeNull();
    expect(restoreAccount({ version: 1, balance: 'x', positions: [], fills: [] })).toBeNull();
  });
});
