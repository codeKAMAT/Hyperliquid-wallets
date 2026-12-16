import { parseAccountState, parseCandles, parseFundingHistory, parseL2Book, parseMarkets, parsePortfolio } from '../info';

describe('parseAccountState', () => {
  const raw = {
    marginSummary: { accountValue: '1250000.5', totalNtlPos: '3400000', totalMarginUsed: '210000' },
    crossMaintenanceMarginUsed: '42000',
    withdrawable: '800000',
    time: 1765800000000,
    assetPositions: [
      { type: 'oneWay', position: { coin: 'ETH', szi: '-310.0', entryPx: '3300', positionValue: '1012420', unrealizedPnl: '-12884', returnOnEquity: '-0.06', liquidationPx: '4100.2', leverage: { type: 'cross', value: 5 }, marginUsed: '202484', cumFunding: { sinceOpen: '-310.4' } } },
      { type: 'oneWay', position: { coin: 'BTC', szi: '12.4', entryPx: '99700', positionValue: '1284903', unrealizedPnl: '48221', returnOnEquity: '0.19', liquidationPx: null, leverage: { type: 'isolated', value: 10 }, marginUsed: '128490' } },
      { type: 'oneWay', position: { coin: 'SOL', szi: '0', positionValue: '0' } },
      { garbage: true },
    ],
  };

  it('parses numbers sent as strings and sorts positions by value', () => {
    const s = parseAccountState(raw)!;
    expect(s.accountValue).toBe(1250000.5);
    expect(s.maintenanceMargin).toBe(42000);
    expect(s.positions.map((p) => p.coin)).toEqual(['BTC', 'ETH']);
  });

  it('derives side, leverage type and liquidation price', () => {
    const [btc, eth] = parseAccountState(raw)!.positions;
    expect(btc).toMatchObject({ side: 'long', leverage: 10, leverageType: 'isolated', liquidationPx: null, fundingSinceOpen: 0 });
    expect(eth).toMatchObject({ side: 'short', size: -310, leverageType: 'cross', liquidationPx: 4100.2, fundingSinceOpen: -310.4 });
  });

  it('rejects responses without the expected shape', () => {
    expect(parseAccountState(null)).toBeNull();
    expect(parseAccountState({ marginSummary: {} })).toBeNull();
    expect(parseAccountState([])).toBeNull();
  });
});

describe('parsePortfolio', () => {
  it('reads each window and sorts series by time', () => {
    const raw = [
      ['day', { accountValueHistory: [[2, '110'], [1, '100']], pnlHistory: [[1, '0'], [2, '10']], vlm: '5000' }],
      ['week', { accountValueHistory: [], pnlHistory: [], vlm: '1' }],
      ['perpDay', { accountValueHistory: [[1, '1']] }],
    ];
    const p = parsePortfolio(raw)!;
    expect(p.day.equity).toEqual([{ t: 1, v: 100 }, { t: 2, v: 110 }]);
    expect(p.day.volume).toBe(5000);
    expect(p.month).toEqual({ equity: [], pnl: [], volume: 0 });
  });

  it('returns null when no known window is present', () => {
    expect(parsePortfolio([['perpDay', {}]])).toBeNull();
    expect(parsePortfolio({})).toBeNull();
  });
});

describe('parseMarkets', () => {
  const raw = [
    { universe: [{ name: 'BTC', szDecimals: 5, maxLeverage: 40 }, { name: 'OLD', szDecimals: 0, maxLeverage: 3, isDelisted: true }, { name: 'ETH', szDecimals: 4, maxLeverage: 25 }] },
    [
      { markPx: '100000', prevDayPx: '95000', dayNtlVlm: '3000000000', openInterest: '20000', funding: '0.0000125', oraclePx: '99990', premium: '0.0001' },
      { markPx: '1', prevDayPx: '1' },
      { markPx: '0', prevDayPx: '3000' },
    ],
  ];

  it('joins universe with contexts, skipping delisted and unpriced markets', () => {
    const m = parseMarkets(raw)!;
    expect(m.map((x) => x.coin)).toEqual(['BTC']);
    expect(m[0].openInterest).toBe(2_000_000_000);
    expect(m[0].change24h).toBeCloseTo(100000 / 95000 - 1);
    expect(m[0].maxLeverage).toBe(40);
  });

  it('tags markets with their venue and isolated-only flag', () => {
    expect(parseMarkets(raw)![0]).toMatchObject({ dex: '', onlyIsolated: false });
    const stocks = parseMarkets([{ universe: [{ name: 'xyz:NVDA', szDecimals: 3, maxLeverage: 10, onlyIsolated: true }] }, [{ markPx: '121.5', prevDayPx: '123' }]], 'xyz')!;
    expect(stocks[0]).toMatchObject({ coin: 'xyz:NVDA', dex: 'xyz', onlyIsolated: true, maxLeverage: 10 });
  });

  it('rejects malformed payloads', () => {
    expect(parseMarkets([{}, []])).toBeNull();
    expect(parseMarkets('nope')).toBeNull();
  });
});

describe('parseCandles', () => {
  it('keeps complete candles in time order', () => {
    const c = parseCandles([
      { t: 2, o: '2', h: '3', l: '1', c: '2.5', v: '10', n: 4 },
      { t: 1, o: '1', h: '2', l: '0.5', c: '2' },
      { t: 3, o: 'x', h: '1', l: '1', c: '1' },
    ])!;
    expect(c.map((x) => x.t)).toEqual([1, 2]);
    expect(c[0]).toMatchObject({ v: 0, n: 0 });
  });
});

describe('parseL2Book', () => {
  it('parses bids/asks, cumulative notional, mid price and spread', () => {
    const book = parseL2Book({
      coin: 'BTC',
      time: 1765800000000,
      levels: [
        [{ px: '100', sz: '2', n: 1 }, { px: '99', sz: '3', n: 2 }],
        [{ px: '102', sz: '1.5', n: 1 }, { px: '104', sz: '2', n: 1 }],
      ],
    })!;
    expect(book.coin).toBe('BTC');
    expect(book.mid).toBe(101);
    expect(book.spread).toBe(2);
    expect(book.spreadPct).toBeCloseTo(2 / 101);
    expect(book.bids[1].totalNotional).toBe(200 + 297);
    expect(book.asks[1].totalNotional).toBe(153 + 208);
  });

  it('rejects invalid book payloads', () => {
    expect(parseL2Book(null)).toBeNull();
    expect(parseL2Book({ levels: [[]] })).toBeNull();
  });
});

describe('parseFundingHistory', () => {
  it('parses and sorts funding points chronologically', () => {
    const f = parseFundingHistory([
      { time: 200, fundingRate: '-0.0001', premium: '-0.0002' },
      { time: 100, fundingRate: '0.0002', premium: '0.0003' },
      { time: 'bad', fundingRate: '0.0001' },
    ])!;
    expect(f).toEqual([
      { t: 100, rate: 0.0002, premium: 0.0003 },
      { t: 200, rate: -0.0001, premium: -0.0002 },
    ]);
  });
});
