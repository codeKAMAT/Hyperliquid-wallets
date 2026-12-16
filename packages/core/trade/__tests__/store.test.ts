import { memoryKV } from '../../data/local/storage';
import type { AccountState } from '../../saas/info';
import { assetInfo, displaySymbol, splitCoin, usSession } from '../assets';
import { type Marks, statement, summarize } from '../paper';
import { seedDemo } from '../seed';
import { PAPER_STORAGE_KEY, PaperStore, freshPaperState, restorePaperState } from '../store';

const marks: Marks = {
  BTC: { px: 100_000, funding: 0.0000125, maxLeverage: 40 },
  ETH: { px: 4_000, funding: 0.00001, maxLeverage: 25 },
  SOL: { px: 200, funding: 0.00001, maxLeverage: 20 },
  HYPE: { px: 40, funding: 0.00001, maxLeverage: 10 },
  'xyz:NVDA': { px: 120, funding: 0.00001, maxLeverage: 10 },
  'xyz:GOLD': { px: 3_600, funding: 0.000006, maxLeverage: 25 },
  'xyz:TSLA': { px: 370, funding: 0.000006, maxLeverage: 20 },
  'xyz:SP500': { px: 6_900, funding: 0.000006, maxLeverage: 50 },
  'xyz:AAPL': { px: 330, funding: 0.000006, maxLeverage: 20 },
};

describe('asset catalog', () => {
  it('splits venue-qualified tickers and names them', () => {
    expect(splitCoin('xyz:NVDA')).toEqual({ dex: 'xyz', symbol: 'NVDA' });
    expect(displaySymbol('BTC')).toBe('BTC');
    expect(assetInfo('xyz:NVDA')).toMatchObject({ name: 'NVIDIA', cls: 'stock', symbol: 'NVDA' });
    expect(assetInfo('xyz:GOLD').cls).toBe('commodity');
    expect(assetInfo('xyz:SP500')).toMatchObject({ cls: 'index', kind: 'Index' });
    expect(assetInfo('xyz:SOXL')).toMatchObject({ cls: 'index', kind: 'ETF' });
    expect(assetInfo('xyz:EUR').cls).toBe('fx');
    expect(assetInfo('BTC')).toMatchObject({ name: 'Bitcoin', cls: 'crypto' });
    // Unknown new listings still render, as stocks under their ticker
    expect(assetInfo('xyz:NEWCO')).toMatchObject({ name: 'NEWCO', cls: 'stock' });
  });

  it('knows the US session in New York time, across daylight saving', () => {
    // Tue 15 Dec 2026, 15:00 UTC = 10:00 EST → open
    expect(usSession(Date.UTC(2026, 11, 15, 15, 0)).phase).toBe('regular');
    // 13:00 UTC = 08:00 EST → pre-market
    expect(usSession(Date.UTC(2026, 11, 15, 13, 0)).phase).toBe('pre');
    // Wed 15 Jul 2026, 13:45 UTC = 09:45 EDT → open (would be pre-market under EST)
    expect(usSession(Date.UTC(2026, 6, 15, 13, 45)).phase).toBe('regular');
    // Saturday → closed
    expect(usSession(Date.UTC(2026, 11, 19, 16, 0)).phase).toBe('closed');
  });
});

describe('demo seed', () => {
  it('replays a month of history that reconciles to the balance', () => {
    const now = Date.UTC(2026, 11, 16, 12);
    const { account, copies } = seedDemo(marks, now, { address: '0xLIVE', label: 'Live desk' });
    const s = summarize(account, marks);
    const ledgerSum = account.ledger.reduce((sum, l) => sum + l.amount, 0);
    // Funding on open positions is out of balance but not yet in the ledger.
    const openFunding = account.positions.reduce((sum, p) => sum + p.funding, 0);
    expect(ledgerSum - openFunding).toBeCloseTo(account.balance, 1);
    expect(s.deposited).toBe(15_000);
    expect(account.positions.length).toBeGreaterThanOrEqual(3);
    expect(account.orders).toHaveLength(1);
    const st = statement(account, now - 31 * 86_400_000, now);
    expect(st.closes).toBeGreaterThan(10);
    expect(account.equity.length).toBeGreaterThan(30);
    expect(account.equity.every((p, i, arr) => i === 0 || p.t >= arr[i - 1].t)).toBe(true);
    expect(copies.map((c) => c.status)).toEqual(['active', 'stopped']);
    expect(account.fills.some((f) => f.copyId === copies[1].id)).toBe(true);
  });

  it('is deterministic', () => {
    const now = Date.UTC(2026, 11, 16, 12);
    const a = seedDemo(marks, now).account;
    const b = seedDemo(marks, now).account;
    expect(a.balance).toBeCloseTo(b.balance, 6);
    expect(a.fills.length).toBe(b.fills.length);
  });
});

const leader = (positions: AccountState['positions'], accountValue = 100_000): AccountState => ({
  accountValue,
  totalNotional: 0,
  marginUsed: 0,
  maintenanceMargin: 0,
  withdrawable: 0,
  time: 0,
  positions,
});
const btcLong = (size: number) => ({ coin: 'BTC', size, side: 'long' as const, entryPx: 100_000, positionValue: size * 100_000, unrealizedPnl: 0, roe: 0, liquidationPx: null, leverage: 5, leverageType: 'cross' as const, marginUsed: 0, fundingSinceOpen: 0 });

describe('PaperStore', () => {
  it('persists actions and restores them', async () => {
    const kv = memoryKV();
    const store = new PaperStore(freshPaperState(), kv);
    const r = store.marketOrder({ coin: 'BTC', side: 'long', margin: 1_000, leverage: 5, fillPx: 100_000, maxLeverage: 40 });
    expect(r.ok).toBe(true);
    await store.flush();
    const restored = restorePaperState(kv.data.get(PAPER_STORAGE_KEY) ?? null)!;
    expect(restored.account.positions).toHaveLength(1);
    expect(restorePaperState('{"version":9}')).toBeNull();
  });

  it('seeds once, and never over someone’s own trades', () => {
    const a = new PaperStore(freshPaperState(), memoryKV());
    expect(a.seedIfNeeded(marks)).toBe(true);
    expect(a.seedIfNeeded(marks)).toBe(false);
    const b = new PaperStore(freshPaperState(), memoryKV());
    b.marketOrder({ coin: 'BTC', side: 'long', margin: 100, leverage: 2, fillPx: 100_000, maxLeverage: 40 });
    expect(b.seedIfNeeded(marks)).toBe(false);
    expect(b.state.get().account.fills).toHaveLength(1);
  });

  it('starts a copy, mirrors the leader, follows changes and stops cleanly', () => {
    const store = new PaperStore(freshPaperState(), memoryKV());
    const start = store.startCopy({ address: '0xABC', label: 'Whale' }, { allocation: 1_000, maxLeverage: 5, stopLoss: null, copyExisting: true }, leader([btcLong(1)]), marks);
    expect(start.ok).toBe(true);
    let s = store.state.get();
    expect(s.copies[0].leader).toBe('0xabc');
    expect(s.account.positions[0]).toMatchObject({ coin: 'BTC', side: 'long', source: { kind: 'copy' } });
    expect(s.account.positions[0].size).toBeCloseTo(0.01);
    // Leader doubles up
    store.syncCopies({ '0xabc': leader([btcLong(2)]) }, marks);
    s = store.state.get();
    expect(s.account.positions[0].size).toBeCloseTo(0.02);
    // Duplicate copy refused
    expect(store.startCopy({ address: '0xabc', label: 'Whale' }, s.copies[0].settings, null, marks).ok).toBe(false);
    // Stop and close
    expect(store.stopCopy(s.copies[0].id, marks).ok).toBe(true);
    s = store.state.get();
    expect(s.account.positions).toHaveLength(0);
    expect(s.copies[0].status).toBe('stopped');
    expect(s.copies[0].log[0].text).toMatch(/1 position closed/);
  });

  it('stops a copy when its stop loss is hit', () => {
    const store = new PaperStore(freshPaperState(), memoryKV());
    store.startCopy({ address: '0xabc', label: 'Whale' }, { allocation: 1_000, maxLeverage: 5, stopLoss: 0.1, copyExisting: true }, leader([btcLong(1)]), marks);
    store.syncCopies({ '0xabc': leader([btcLong(1)]) }, { ...marks, BTC: { ...marks.BTC, px: 85_000 } });
    const s = store.state.get();
    expect(s.copies[0].status).toBe('stopped');
    expect(s.account.positions).toHaveLength(0);
    expect(s.copies[0].log[0].tone).toBe('down');
  });
});
