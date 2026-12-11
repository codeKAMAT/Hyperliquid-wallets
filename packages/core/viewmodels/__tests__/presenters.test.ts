import { parseFillBatch } from '../../domain/fills';
import type { AlertItem, AlertRule } from '../../data/repositories/alertRepository';
import type { SocketStatus } from '../../data/remote/wsClient';
import { rawFill, rawFills } from '../../testUtils/fixtures';
import { connectionBanner, dataFreshness, walletStatus } from '../connectionStatus';
import { parseThreshold } from '../../domain/threshold';
import {
  FLOW_BARS,
  addressChunks,
  mergePreviewFills,
  presentOverviewSummary,
  presentPreviewRow,
  previewStatus,
  thresholdPreview,
  topSymbols,
  loadedCountText,
  monogram,
  presentFlow,
  ruleChip,
  presentAlertRow,
  presentCardTrade,
  presentFeedEmpty,
  presentFeedFooter,
  ruleSummary,
  thresholdInputFromRule,
  tradeDetail,
} from '../presenters';

const NOW = new Date(2026, 11, 10, 15, 0, 0).getTime();
const at = (h: number, m: number) => new Date(2026, 11, 10, h, m, 0).getTime();
const fills = (raw: unknown[]) => parseFillBatch(raw)!.fills;
const ONLINE = { online: true, paused: false, offlineSince: null };
const OFFLINE = { online: false, paused: false, offlineSince: at(14, 5) };
const sock = (over: Partial<SocketStatus> = {}): SocketStatus =>
  ({ state: 'open', attempt: 0, nextRetryAt: null, lastError: null, subs: {}, connectedAt: null, ...over }) as SocketStatus;
const rule = (over: Partial<AlertRule> = {}): AlertRule => ({ threshold: '50000', enabled: true, enabledAt: 1, updatedAt: 1, ...over });

describe('connection presenters', () => {
  const synced = { sync: 'synced' as const, gaps: [] };

  it('wallet status: paused and offline win over socket details', () => {
    expect(walletStatus(sock(), 'live', { online: true, paused: true }, synced).label).toBe('Paused');
    expect(walletStatus(sock(), 'live', { online: false, paused: false }, synced)).toEqual({ tone: 'bad', label: 'Offline' });
    expect(walletStatus(sock({ state: 'offline' }), 'live', ONLINE, synced).label).toBe('Offline');
  });

  it('wallet status: live, backfilling, gaps', () => {
    expect(walletStatus(sock(), 'live', ONLINE, synced)).toEqual({ tone: 'ok', label: 'Live' });
    expect(walletStatus(sock(), 'live', ONLINE, { sync: 'recovering', gaps: [] }).label).toBe('Live · backfilling');
    expect(walletStatus(sock(), 'pending', ONLINE, synced).label).toBe('Subscribing');
    expect(walletStatus(sock({ state: 'waiting' }), 'live', ONLINE, synced).label).toBe('Reconnecting');
  });

  it('banner: offline says when and that saved data is shown', () => {
    const b = connectionBanner(sock({ state: 'offline' }), OFFLINE, NOW)!;
    expect(b.tone).toBe('bad');
    expect(b.text).toMatch(/^You're offline since .*14:05.*\. Showing trades saved on this device\./);
    expect(b.canRetry).toBe(false);
  });

  it('banner: reconnect countdown offers retry; healthy socket shows nothing', () => {
    const b = connectionBanner(sock({ state: 'waiting', attempt: 2, nextRetryAt: NOW + 4200, lastError: 'closed' }), ONLINE, NOW)!;
    expect(b).toEqual({ tone: 'warn', text: 'Disconnected (closed). Reconnecting in 5s · attempt 2.', canRetry: true });
    expect(connectionBanner(sock(), ONLINE, NOW)).toBeNull();
    expect(connectionBanner(sock(), { ...ONLINE, paused: true }, NOW)!.text).toMatch(/^Paused/);
  });

  it('freshness: saved data (updating when online), offline as-of, nothing when live', () => {
    expect(dataFreshness(at(9, 30), ONLINE, NOW)).toMatch(/^Saved trades from .*9:30.*\. Updating…$/);
    expect(dataFreshness(at(9, 30), OFFLINE, NOW)).not.toMatch(/updating/);
    expect(dataFreshness(null, OFFLINE, NOW)).toMatch(/^Up to date as of .*14:05/);
    expect(dataFreshness(null, ONLINE, NOW)).toBeNull();
  });
});

describe('rule and trade presenters', () => {
  it('summarises a rule', () => {
    expect(ruleSummary(undefined)).toEqual({ kind: 'none', text: 'No alert set' });
    expect(ruleSummary(undefined, 'Get notified')).toEqual({ kind: 'none', text: 'Get notified' });
    expect(ruleSummary(rule())).toEqual({ kind: 'on', text: 'Alert on trades ≥ $50,000' });
    expect(ruleSummary(rule({ enabled: false }))).toEqual({ kind: 'paused', text: 'Alert paused (≥ $50,000)' });
  });

  it('formats the saved threshold for editing', () => {
    expect(thresholdInputFromRule(rule({ threshold: '1234567.5' }))).toBe('1,234,567.5');
    expect(thresholdInputFromRule(undefined)).toBe('');
  });

  it('trade detail', () => {
    expect(tradeDetail({ sz: '0.5', px: '64000.0', dir: 'Open Long' })).toBe('0.5 @ $64,000.0, Open Long');
    expect(tradeDetail({ sz: '2', px: '3.5', dir: '' })).toBe('2 @ $3.5');
  });

  it('alert inbox row', () => {
    const a: AlertItem = {
      id: 'x', address: '0xabc', label: 'Trader 1', coin: 'BTC', side: 'B', px: '100000.0', sz: '1', dir: 'Open Long',
      notionalText: '$100,000.00', thresholdText: '$50,000.00', fillTime: NOW - 120_000, createdAt: NOW, read: false,
    };
    const row = presentAlertRow(a, NOW);
    expect(row.title).toBe('Trader 1 bought BTC');
    expect(row.ago).toBe('2m ago');
    expect(row.matched).toBe('Matched your alert ≥ $50,000');
    expect(row.accessibilityLabel).toBe('Unread. Trader 1 bought $100,000.00 of BTC, 2m ago');
  });
});

describe('watchlist card', () => {
  const base = { fills: [], emptyReason: null, history: 'none' as const, snapshotSeen: false };

  it('shows the latest trade', () => {
    const v = presentCardTrade({ ...base, fills: fills([rawFill({ time: NOW - 60_000, coin: 'ETH', side: 'A' })]) }, true, NOW);
    expect(v).toMatchObject({ kind: 'trade', coin: 'ETH', side: 'A', sideWord: 'Sell', ago: '1m ago' });
  });

  it('explains empty states, including offline with nothing saved', () => {
    expect(presentCardTrade({ ...base, emptyReason: 'no-fills' }, true, NOW)).toEqual({ kind: 'message', text: 'No trades found for this wallet yet.' });
    expect(presentCardTrade(base, true, NOW)).toEqual({ kind: 'message', text: 'Loading latest trade…' });
    expect(presentCardTrade(base, false, NOW)).toEqual({ kind: 'message', text: 'No saved trades yet. They load when you reconnect.' });
  });
});

describe('wallet feed', () => {
  const state = {
    fills: fills(rawFills(3, NOW)),
    history: 'loaded' as const,
    historyError: null,
    emptyReason: null,
    older: 'idle' as const,
    olderError: null,
  };

  it('empty states: error, no fills, filters, offline, loading', () => {
    expect(presentFeedEmpty({ ...state, fills: [], history: 'error', historyError: 'HTTP 500' }, false, true)).toMatchObject({ kind: 'error', body: 'HTTP 500' });
    expect(presentFeedEmpty({ ...state, fills: [], emptyReason: 'no-fills' }, false, true)).toMatchObject({ title: 'No trades yet' });
    expect(presentFeedEmpty(state, true, true)).toMatchObject({ title: 'No trades match these filters' });
    expect(presentFeedEmpty({ ...state, fills: [], history: 'none' }, false, false)).toMatchObject({ title: "You're offline" });
    expect(presentFeedEmpty({ ...state, fills: [], history: 'none' }, false, true)).toEqual({ kind: 'loading', title: 'Loading trades…' });
  });

  it('footer: load older online, disabled offline, retry after error, end of history', () => {
    expect(presentFeedFooter(state, true)).toEqual({ kind: 'loadOlder', title: 'Load older trades', error: null, disabled: false });
    expect(presentFeedFooter(state, false)).toMatchObject({ kind: 'loadOlder', disabled: true });
    expect(presentFeedFooter({ ...state, older: 'error', olderError: 'HTTP 429' }, true)).toMatchObject({ title: 'Retry loading older trades', error: 'HTTP 429' });
    expect(presentFeedFooter({ ...state, older: 'exhausted' }, true)).toMatchObject({ kind: 'note', text: expect.stringMatching(/^Start of available history/) });
    expect(presentFeedFooter({ ...state, history: 'none' }, false)).toMatchObject({ kind: 'note', text: expect.stringMatching(/saved trades only/) });
    expect(presentFeedFooter({ ...state, history: 'none' }, true)).toBeNull();
    expect(presentFeedFooter({ ...state, fills: [] }, true)).toBeNull();
  });

  it('count line', () => {
    expect(loadedCountText({ fills: state.fills, outOfScope: 0, malformed: 0 }, 3, false)).toBe('3 trades loaded');
    expect(loadedCountText({ fills: state.fills, outOfScope: 2, malformed: 1 }, 1, true)).toBe(
      'Showing 1 of 3 trades loaded, 2 spot/other-venue hidden, 1 malformed ignored',
    );
  });
});

describe('identity and flow', () => {
  it('monogram', () => {
    expect(monogram('Trader 1')).toBe('T1');
    expect(monogram('Whale Alpha')).toBe('WA');
    expect(monogram('desk')).toBe('DE');
    expect(monogram('Avery (demo)')).toBe('AV');
    expect(monogram('Desk #2')).toBe('D2');
    expect(monogram('  ')).toBe('?');
  });

  it('flow strip: oldest to newest, sized by value on a log scale, counted by side', () => {
    const f = fills([
      rawFill({ time: 3000, side: 'A', px: '100', sz: '100' }), // $10,000 (newest)
      rawFill({ time: 2000, side: 'B', px: '100', sz: '1' }), // $100
      rawFill({ time: 1000, side: 'B', px: '100', sz: '10' }), // $1,000 (oldest)
    ]);
    const v = presentFlow(f);
    expect(v.bars.map((b) => b.side)).toEqual(['B', 'B', 'A']);
    expect(v.bars.map((b) => b.level)).toEqual([0.5, 0, 1]);
    expect(v).toMatchObject({ buys: 2, sells: 1, accessibilityLabel: 'Last 3 trades: 2 buys, 1 sells' });
  });

  it('flow strip keeps the newest FLOW_BARS prints; empty and single-size cases', () => {
    expect(presentFlow(fills(rawFills(40, NOW))).bars).toHaveLength(FLOW_BARS);
    expect(presentFlow([]).accessibilityLabel).toBe('No recent trades');
    expect(presentFlow(fills(rawFills(2, NOW))).bars.map((b) => b.level)).toEqual([0.5, 0.5]);
  });

  it('rule chip', () => {
    expect(ruleChip(undefined)).toBeNull();
    expect(ruleChip(rule({ threshold: '100000000' }))).toEqual({ text: 'Alert ≥ $100M', on: true });
    expect(ruleChip(rule({ enabled: false }))).toEqual({ text: 'Alert paused', on: false });
  });
});

describe('chunking and recognition helpers', () => {
  it('splits an address into 0x plus ten groups of four', () => {
    const chunks = addressChunks('0xf5d81a135f756ca16544e53c20fc20643ec3ad53');
    expect(chunks).toEqual(['0x', 'f5d8', '1a13', '5f75', '6ca1', '6544', 'e53c', '20fc', '2064', '3ec3', 'ad53']);
    expect(chunks.join('')).toBe('0xf5d81a135f756ca16544e53c20fc20643ec3ad53');
  });

  it('ranks symbols by frequency, then by recency, within the newest window', () => {
    const f = (coin: string) => ({ coin });
    expect(topSymbols([f('ETH'), f('BTC'), f('BTC'), f('SOL'), f('ETH'), f('BTC')])).toEqual(['BTC', 'ETH', 'SOL']);
    expect(topSymbols([f('SOL'), f('ETH')], 6)).toEqual(['SOL', 'ETH']); // tie: newest first
    expect(topSymbols([f('A'), f('B'), f('C')], 2)).toEqual(['A', 'B']);
    expect(topSymbols([f('A'), f('B'), f('B')], 6, 1)).toEqual(['A']); // only the newest `window` fills count
    expect(topSymbols([])).toEqual([]);
  });

  it('previews a valid threshold in full and says nothing for an invalid one', () => {
    expect(thresholdPreview(parseThreshold('50000'))).toBe("You'll be alerted for any single trade worth $50,000 or more.");
    expect(thresholdPreview(parseThreshold('2500.5'))).toBe("You'll be alerted for any single trade worth $2,500.50 or more.");
    expect(thresholdPreview(parseThreshold('abc'))).toBeNull();
  });
});

describe('signed-out live preview', () => {
  const wallet = { address: '0xf5d81a135f756ca16544e53c20fc20643ec3ad53', label: 'Trader 1' };

  it('waits for the snapshot, then explains an empty one', () => {
    expect(presentPreviewRow(wallet, undefined, NOW)).toMatchObject({ shortAddress: '0xf5d8…ad53', flow: null, trade: { kind: 'message', text: 'Waiting for trades…' } });
    expect(presentPreviewRow(wallet, [], NOW).trade).toEqual({ kind: 'message', text: 'No recent perp trades' });
  });

  it('shows the latest trade with its strip and a spoken summary', () => {
    const row = presentPreviewRow(wallet, fills([rawFill({ time: NOW - 120_000, coin: 'ETH', side: 'A', px: '2000', sz: '2' })]), NOW);
    expect(row.trade).toMatchObject({ kind: 'trade', coin: 'ETH', sideWord: 'Sell', ago: '2m ago' });
    expect(row.flow?.bars).toHaveLength(1);
    expect(row.accessibilityLabel).toBe('Trader 1: latest trade Sell ETH, $4,000.00, 2m ago');
  });

  it('merges live fills newest first without duplicates, capped', () => {
    const older = fills(rawFills(3, NOW - 10_000));
    const newer = fills([rawFill({ time: NOW }), rawFill({ time: NOW - 10_000, tid: older[0].tid })]); // second one is a duplicate
    const merged = mergePreviewFills(older, newer);
    expect(merged.map((f) => f.time)).toEqual([NOW, NOW - 10_000, NOW - 11_000, NOW - 12_000]);
    expect(mergePreviewFills([], fills(rawFills(40, NOW)))).toHaveLength(FLOW_BARS);
  });

  it('names the socket state in one word', () => {
    expect(previewStatus('open')).toEqual({ tone: 'ok', label: 'Live' });
    expect(previewStatus('connecting').label).toBe('Connecting');
    expect(previewStatus('waiting').tone).toBe('warn');
    expect(previewStatus('offline').tone).toBe('bad');
  });
});

describe('desktop overview summary', () => {
  const w1 = { address: '0xf5d81a135f756ca16544e53c20fc20643ec3ad53', label: 'Trader 1' };
  const w2 = { address: '0xc926ddba8b7617dbc65712f20cf8e1b58b8598d3', label: 'Trader 2' };

  it('aggregates live streams, armed rules, flow share and newest fill across wallets', () => {
    const f1 = fills([
      rawFill({ time: NOW - 60_000, coin: 'ETH', side: 'B', px: '2500', sz: '2' }),
      rawFill({ time: NOW - 120_000, coin: 'BTC', side: 'A', px: '50000', sz: '0.1', tid: 99 }),
    ]);
    const f2 = fills([rawFill({ time: NOW - 5_000, coin: 'SOL', side: 'B', px: '150', sz: '10', tid: 100 })]);

    const summary = presentOverviewSummary(
      [
        { wallet: w1, latestFills: f1, live: true, rule: { threshold: '10000', enabled: true, enabledAt: NOW, updatedAt: NOW } },
        { wallet: w2, latestFills: f2, live: false, rule: { threshold: '5000', enabled: false, enabledAt: null, updatedAt: NOW } },
      ],
      NOW,
    );

    expect(summary).toEqual({
      totalWallets: 2,
      liveWallets: 1,
      armedRules: 1,
      pausedRules: 1,
      totalPrints: 3,
      buys: 2,
      sells: 1,
      buyPct: 67,
      latestPrint: {
        address: w2.address,
        walletLabel: 'Trader 2',
        coin: 'SOL',
        side: 'B',
        sideWord: 'Buy',
        notional: '$1,500.00',
        ago: '5s ago',
      },
    });
  });

  it('handles empty wallets without prints gracefully', () => {
    expect(presentOverviewSummary([{ wallet: w1, latestFills: [], live: false, rule: undefined }], NOW)).toEqual({
      totalWallets: 1,
      liveWallets: 0,
      armedRules: 0,
      pausedRules: 0,
      totalPrints: 0,
      buys: 0,
      sells: 0,
      buyPct: null,
      latestPrint: null,
    });
  });
});
