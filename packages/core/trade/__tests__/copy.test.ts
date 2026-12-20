import type { Position } from '../../saas/info';
import { type Copy, copyPerformance, hitStopLoss, planCopy, ratchetBaseline, validateCopySettings } from '../copy';
import { type Marks, emptyAccount, trade } from '../paper';

const marks: Marks = {
  BTC: { px: 100_000, funding: 0, maxLeverage: 40 },
  ETH: { px: 4_000, funding: 0, maxLeverage: 25 },
  SOL: { px: 200, funding: 0, maxLeverage: 20 },
};

const pos = (coin: string, size: number, leverage = 5): Position => ({
  coin,
  size,
  side: size > 0 ? 'long' : 'short',
  entryPx: marks[coin]?.px ?? 1,
  positionValue: Math.abs(size) * (marks[coin]?.px ?? 1),
  unrealizedPnl: 0,
  roe: 0,
  liquidationPx: null,
  leverage,
  leverageType: 'cross',
  marginUsed: 0,
  fundingSinceOpen: 0,
});

const copy = (over: Partial<Copy['settings']> = {}, baseline: Copy['baseline'] = {}): Copy => ({
  id: 'c1',
  leader: '0xabc',
  label: 'Leader',
  settings: { allocation: 1_000, maxLeverage: 10, stopLoss: 0.2, copyExisting: true, ...over },
  status: 'active',
  startedAt: 0,
  stoppedAt: null,
  lastSyncAt: null,
  baseline,
  log: [],
});

describe('planCopy', () => {
  it('scales the leader by allocation over account value', () => {
    // Leader: $100k account, 1 BTC long at 5× → we hold 0.01 BTC at 5× ($200 margin)
    const plan = planCopy(copy(), { accountValue: 100_000, positions: [pos('BTC', 1, 5)] }, [], marks);
    expect(plan.actions).toEqual([{ coin: 'BTC', side: 'long', size: 0.01, leverage: 5, kind: 'open' }]);
    expect(plan.fit).toBe(1);
  });

  it('caps leverage at the lower of leader, limit and market', () => {
    const plan = planCopy(copy({ maxLeverage: 3 }), { accountValue: 100_000, positions: [pos('ETH', -10, 20)] }, [], marks);
    expect(plan.actions[0]).toMatchObject({ coin: 'ETH', side: 'short', leverage: 3 });
  });

  it('shrinks every target together when margin would exceed the allocation', () => {
    // 10 BTC at 1× is $1M notional, scaled ×0.01 → $10k margin against a $1k allocation
    const plan = planCopy(copy(), { accountValue: 100_000, positions: [pos('BTC', 10, 1)] }, [], marks);
    expect(plan.fit).toBeCloseTo(0.1);
    expect(plan.actions[0].size).toBeCloseTo(0.01);
  });

  it('closes coins the leader left and ignores dust adjustments', () => {
    const a = trade(emptyAccount(0), { coin: 'SOL', side: 'long', size: 1, px: 200, leverage: 2, maxLeverage: 20, reason: 'copy', source: { kind: 'copy', copyId: 'c1', leader: '0xabc' } });
    if (!a.ok) throw new Error(a.error);
    const held = a.account.positions;
    const left = planCopy(copy(), { accountValue: 100_000, positions: [] }, held, marks);
    expect(left.actions).toEqual([{ coin: 'SOL', side: 'short', size: 1, leverage: 2, kind: 'close' }]);
    // Leader target 1.02 SOL vs held 1: a $4 difference is below the $20 trade threshold
    const dust = planCopy(copy(), { accountValue: 100_000, positions: [pos('SOL', 102, 2)] }, held, marks);
    expect(dust.actions).toEqual([]);
  });

  it('orders reductions before opens so freed margin is usable', () => {
    const a = trade(emptyAccount(0), { coin: 'SOL', side: 'long', size: 1, px: 200, leverage: 2, maxLeverage: 20, reason: 'copy', source: { kind: 'copy', copyId: 'c1', leader: '0xabc' } });
    if (!a.ok) throw new Error(a.error);
    const plan = planCopy(copy(), { accountValue: 100_000, positions: [pos('BTC', 1, 5)] }, a.account.positions, marks);
    expect(plan.actions.map((x) => x.kind)).toEqual(['close', 'open']);
  });

  it('copies only new exposure when told to, with a ratcheting baseline', () => {
    const c = copy({ copyExisting: false }, { BTC: 2 });
    // Leader still at 2 BTC: nothing new to copy
    expect(planCopy(c, { accountValue: 100_000, positions: [pos('BTC', 2)] }, [], marks).actions).toEqual([]);
    // Leader added 1 BTC: copy that 1
    const add = planCopy(c, { accountValue: 100_000, positions: [pos('BTC', 3)] }, [], marks);
    expect(add.actions[0].size).toBeCloseTo(0.01);
    // Leader trimmed to 1: the baseline follows down, so re-adding later counts as new
    expect(ratchetBaseline({ BTC: 2 }, { BTC: { size: 1 } })).toEqual({ BTC: 1 });
    expect(ratchetBaseline({ BTC: 2 }, { BTC: { size: -1 } })).toEqual({});
  });

  it('does not hold scaled-down dust', () => {
    // 0.3 ETH × 0.01 = 0.003 ETH = $12, under the $50 minimum position
    expect(planCopy(copy(), { accountValue: 100_000, positions: [pos('ETH', 0.3)] }, [], marks).actions).toEqual([]);
  });

  it('skips leader coins without a live price', () => {
    const plan = planCopy(copy(), { accountValue: 100_000, positions: [pos('PURR', 1000)] }, [], marks);
    expect(plan.skipped).toEqual(['PURR']);
    expect(plan.actions).toEqual([]);
  });
});

describe('copy performance and guards', () => {
  it('measures PnL over the allocation and trips the stop loss', () => {
    const r = trade(emptyAccount(0), { coin: 'BTC', side: 'long', size: 0.02, px: 100_000, leverage: 5, maxLeverage: 40, reason: 'copy', source: { kind: 'copy', copyId: 'c1', leader: '0xabc' } });
    if (!r.ok) throw new Error(r.error);
    const c = copy();
    const down = copyPerformance(c, r.account, { ...marks, BTC: { ...marks.BTC, px: 89_000 } });
    expect(down.unrealized).toBeCloseTo(-220);
    expect(down.roi).toBeCloseTo(-0.22);
    expect(hitStopLoss(c, down)).toBe(true);
    expect(hitStopLoss(c, copyPerformance(c, r.account, marks))).toBe(false);
  });

  it('validates settings with actionable messages', () => {
    const s = { allocation: 1_000, maxLeverage: 5, stopLoss: 0.2, copyExisting: true };
    expect(validateCopySettings(s, 5_000)).toBeNull();
    expect(validateCopySettings({ ...s, allocation: 50 }, 5_000)).toMatch(/at least \$100/);
    expect(validateCopySettings(s, 500)).toMatch(/\$500\.00 available/);
    expect(validateCopySettings({ ...s, stopLoss: 1.5 }, 5_000)).toMatch(/between 1% and 99%/);
  });
});
