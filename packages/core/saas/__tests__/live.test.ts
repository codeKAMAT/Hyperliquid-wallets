import { parseFill } from '../../domain/fills';
import { rawFill } from '../../testUtils/fixtures';
import type { AccountState, Portfolio, Position } from '../info';
import { activityGrid, aggregateExposure, aggregatePortfolioSeries, dailyDeltas, maxDrawdown, returnSeries, walletTradeStats } from '../live';

const pos = (coin: string, size: number, value: number, upnl = 0): Position => ({
  coin, size, side: size > 0 ? 'long' : 'short', entryPx: 1, positionValue: value, unrealizedPnl: upnl, roe: 0,
  liquidationPx: null, leverage: 1, leverageType: 'cross', marginUsed: 0, fundingSinceOpen: 0,
});
const acct = (positions: Position[]): AccountState => ({ accountValue: 0, totalNotional: 0, marginUsed: 0, maintenanceMargin: 0, withdrawable: 0, time: 0, positions });

describe('aggregateExposure', () => {
  it('nets longs against shorts per market, largest gross first', () => {
    const e = aggregateExposure([acct([pos('BTC', 1, 100, 5), pos('ETH', -2, 300)]), acct([pos('BTC', -1, 40, -1)]), null]);
    expect(e.map((x) => x.coin)).toEqual(['ETH', 'BTC']);
    expect(e[1]).toMatchObject({ long: 100, short: 40, net: 60, gross: 140, upnl: 4, holders: 2 });
    expect(e[0].net).toBe(-300);
  });
});

describe('activityGrid', () => {
  it('buckets fills by local weekday (Monday first) and hour', () => {
    const monday9 = new Date(2026, 11, 14, 9, 30).getTime();
    const sunday23 = new Date(2026, 11, 20, 23, 5).getTime();
    const g = activityGrid([{ time: monday9 }, { time: monday9 + 60_000 }, { time: sunday23 }]);
    expect(g[0][9]).toBe(2);
    expect(g[6][23]).toBe(1);
    expect(g.flat().reduce((a, b) => a + b, 0)).toBe(3);
  });
});

describe('dailyDeltas', () => {
  it('turns cumulative PnL into per-day changes', () => {
    const d0 = new Date(2026, 11, 1, 1).getTime();
    const day = 86_400_000;
    const out = dailyDeltas([
      { t: d0, v: 0 },
      { t: d0 + 3_600_000, v: 50 },
      { t: d0 + day, v: 20 },
      { t: d0 + 2 * day, v: 120 },
    ]);
    expect(out.map((p) => p.v)).toEqual([50, -30, 100]);
  });
});

describe('maxDrawdown and returnSeries', () => {
  it('finds the deepest peak-to-trough fall', () => {
    expect(maxDrawdown([{ v: 100 }, { v: 120 }, { v: 90 }, { v: 130 }, { v: 117 }])).toBeCloseTo(0.25);
    expect(maxDrawdown([])).toBe(0);
  });

  it('expresses PnL as a percent of starting equity, ignoring deposits', () => {
    const r = returnSeries([{ t: 1, v: 0 }, { t: 2, v: 200 }], [{ t: 1, v: 0 }, { t: 2, v: 50 }]);
    expect(r).toEqual([{ t: 1, v: 0 }, { t: 2, v: 25 }]);
    expect(returnSeries([], [{ t: 1, v: 1 }])).toEqual([]);
  });
});

describe('aggregatePortfolioSeries', () => {
  it('sums aligned and interpolated series across wallets', () => {
    const empty = { equity: [], pnl: [], volume: 0 };
    const portfolios: Record<string, Portfolio> = {
      '0xa': {
        day: empty,
        month: empty,
        allTime: empty,
        week: { equity: [], pnl: [{ t: 0, v: 0 }, { t: 100, v: 100 }, { t: 200, v: 200 }], volume: 0 },
      },
      '0xb': {
        day: empty,
        month: empty,
        allTime: empty,
        week: { equity: [], pnl: [{ t: 0, v: 50 }, { t: 200, v: 250 }], volume: 0 },
      },
    };
    const combined = aggregatePortfolioSeries(portfolios, ['0xa', '0xb'], 'week', 'pnl');
    expect(combined).toEqual([
      { t: 0, v: 50 },
      { t: 100, v: 250 },
      { t: 200, v: 450 },
    ]);
  });
});

describe('walletTradeStats', () => {
  it('computes win rate, realized PnL, fees and directional volume', () => {
    const make = (over: Partial<Record<string, unknown>>) => {
      const r = parseFill(rawFill(over));
      if (r.kind !== 'fill') throw new Error('bad fixture');
      return r.fill;
    };
    const stats = walletTradeStats([
      make({ px: '100', sz: '2', side: 'B', closedPnl: '50', fee: '1.5' }),
      make({ px: '100', sz: '1', side: 'A', closedPnl: '-20', fee: '0.5' }),
      make({ px: '50', sz: '4', side: 'B', closedPnl: '0', fee: '1.0' }),
    ]);
    expect(stats.totalFills).toBe(3);
    expect(stats.volumeUsd).toBe(500);
    expect(stats.buyVolumeUsd).toBe(400);
    expect(stats.sellVolumeUsd).toBe(100);
    expect(stats.realizedPnl).toBe(30);
    expect(stats.feesPaid).toBe(3);
    expect(stats.wins).toBe(1);
    expect(stats.losses).toBe(1);
    expect(stats.winRate).toBe(0.5);
  });
});
