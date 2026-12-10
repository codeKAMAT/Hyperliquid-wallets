import { parseFillBatch } from '../../../domain/fills';
import { rawFill, rawFills } from '../../../testUtils/fixtures';
import { FakeApi, flush } from '../../../testUtils/fakeApi';
import { FillSource, WalletRepository } from '../walletRepository';

const W = { label: 'Trader 1', address: '0xf5d81a135f756ca16544e53c20fc20643ec3ad53' };
const batch = (raw: unknown[]) => parseFillBatch(raw)!;

const stores: WalletRepository[] = [];
afterEach(() => stores.splice(0).forEach((st) => st.dispose()));

function setup(opts: { waitForLiveMs?: number } = {}) {
  const api = new FakeApi();
  const sunk: { source: FillSource; tids: number[] }[] = [];
  const session = new AbortController();
  const store = new WalletRepository(W, api, (_a, fills, source) => sunk.push({ source, tids: fills.map((f) => f.tid) }), session.signal, {
    notifyDelayMs: 0,
    waitForLiveMs: opts.waitForLiveMs ?? 1000,
  });
  stores.push(store);
  return { api, store, sunk, session, s: () => store.state.get() };
}

describe('WalletRepository merging', () => {
  it('seeds from the snapshot and appends live fills newest-first', () => {
    const { store, s, sunk } = setup();
    store.onSnapshot(batch(rawFills(3, 3000)));
    store.onLive(batch([rawFill({ time: 4000, tid: 99 })]));
    expect(s().fills.map((f) => f.time)).toEqual([4000, 3000, 2000, 1000]);
    expect(sunk.map((x) => x.source)).toEqual(['snapshot', 'live']);
    expect(s().sync).toBe('synced');
  });

  it('merges REST history with snapshot + live without duplicating the boundary', async () => {
    const { api, store, s } = setup();
    const snap = rawFills(3, 10_000);
    store.onSnapshot(batch(snap));
    store.ensureHistory();
    expect(api.last().type).toBe('userFills');
    // a live fill arrives while history is in flight...
    const liveFill = rawFill({ time: 11_000 });
    store.onLive(batch([liveFill]));
    // ...and history overlaps both the snapshot and the live fill
    api.last().resolve([liveFill, ...snap, ...rawFills(5, 7000)]);
    await flush();
    const times = s().fills.map((f) => f.time);
    expect(times).toEqual([11_000, 10_000, 9000, 8000, 7000, 6000, 5000, 4000, 3000]);
    expect(new Set(s().fills.map((f) => f.key)).size).toBe(times.length);
    expect(s().history).toBe('loaded');
    expect(s().hasMoreOlder).toBe(false); // < 2000 returned => complete
  });

  it('flags more history when userFills hits the 2000 cap', async () => {
    const { api, store, s } = setup();
    store.onSnapshot(batch([]));
    store.ensureHistory();
    api.last().resolve(rawFills(2000, 5_000_000, 10));
    await flush();
    expect(s().hasMoreOlder).toBe(true);
    expect(s().older).toBe('idle');
  });

  it('sets empty reasons: no fills vs only out-of-scope fills', () => {
    const a = setup();
    a.store.onSnapshot(batch([]));
    expect(a.s().emptyReason).toBe('no-fills');
    const b = setup();
    b.store.onSnapshot(batch([rawFill({ coin: '@107' }), rawFill({ coin: 'xyz:TSLA' })]));
    expect(b.s().emptyReason).toBe('no-perp-fills');
    expect(b.s().outOfScope).toBe(2);
    expect(b.api.last().type).toBe('userFills'); // looks further back once for the watchlist
  });
});

describe('WalletRepository recovery', () => {
  async function loaded() {
    const ctx = setup();
    ctx.store.onSnapshot(batch(rawFills(2, 10_000)));
    ctx.store.ensureHistory();
    ctx.api.last().resolve(rawFills(5, 10_000));
    await flush();
    return ctx;
  }

  it('backfills from the newest known fill after a reconnect', async () => {
    const { api, store, s, sunk } = await loaded();
    store.onDisconnected();
    expect(s().sync).toBe('waiting');
    store.onSnapshot(batch(rawFills(2, 20_000))); // reconnect snapshot: newest 2 fills
    const call = api.last();
    expect(call).toMatchObject({ type: 'userFillsByTime', startTime: 10_000 });
    expect(s().sync).toBe('recovering');
    call.resolve([rawFill({ time: 10_000 }), ...rawFills(10, 20_000)]);
    await flush();
    expect(s().sync).toBe('synced');
    expect(s().fills[0].time).toBe(20_000);
    expect(s().fills.some((f) => f.time === 15_000)).toBe(true); // a fill missed while disconnected
    expect(sunk.filter((x) => x.source === 'recovery').length).toBe(1);
  });

  it('records a gap when more was missed than one page + the latest page cover', async () => {
    const { api, store, s } = await loaded();
    store.onDisconnected();
    store.onSnapshot(batch(rawFills(2, 9_000_000)));
    api.last().resolve(rawFills(2000, 2_010_000, 1)); // oldest-first window, full
    await flush();
    expect(api.last().type).toBe('userFills');
    api.last().resolve(rawFills(2000, 9_000_000, 1)); // newest 2000: 8_998_001..9_000_000
    await flush();
    expect(s().sync).toBe('gap');
    expect(s().gaps).toHaveLength(1);
    expect(s().gaps[0]).toMatchObject({ from: 2_010_000, to: 8_998_001 });
  });

  it('treats a full page as recovered when the latest page overlaps it', async () => {
    const { api, store, s } = await loaded();
    store.onDisconnected();
    store.onSnapshot(batch(rawFills(2, 3_000_000)));
    api.last().resolve(rawFills(2000, 2_010_000, 1));
    await flush();
    api.last().resolve(rawFills(2000, 3_000_000, 500)); // reaches back to 2_000_500 <= 2_010_000
    await flush();
    expect(s().sync).toBe('synced');
    expect(s().gaps).toHaveLength(0);
  });

  it('shows the failure, retries with backoff, and clears the gap on success', async () => {
    jest.useFakeTimers();
    try {
      const ctx = setup();
      ctx.store.onSnapshot(batch(rawFills(2, 10_000)));
      ctx.store.ensureHistory();
      ctx.api.last().resolve(rawFills(5, 10_000));
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
      ctx.store.onDisconnected();
      ctx.store.onSnapshot(batch(rawFills(2, 20_000)));
      ctx.api.last().reject(new Error('HTTP 502'));
      for (let i = 0; i < 5; i++) await Promise.resolve();
      expect(ctx.s().sync).toBe('error');
      expect(ctx.s().gaps[0]).toMatchObject({ from: 10_000 });
      const calls = ctx.api.calls.length;
      jest.advanceTimersByTime(130_000);
      expect(ctx.api.calls.length).toBe(calls + 1);
      expect(ctx.api.last()).toMatchObject({ type: 'userFillsByTime', startTime: 10_000 });
      ctx.api.last().resolve(rawFills(3, 20_000));
      for (let i = 0; i < 5; i++) await Promise.resolve();
      expect(ctx.s().sync).toBe('synced');
      expect(ctx.s().gaps).toHaveLength(0);
    } finally {
      jest.useRealTimers();
    }
  });

  it('backfills when history was fetched before the subscription went live', async () => {
    jest.useFakeTimers();
    try {
      const ctx = setup({ waitForLiveMs: 1000 });
      ctx.store.ensureHistory();
      expect(ctx.api.calls).toHaveLength(0); // waits for the subscription first
      jest.advanceTimersByTime(1000);
      ctx.api.last().resolve(rawFills(3, 5000));
      for (let i = 0; i < 5; i++) await Promise.resolve();
      ctx.store.onSnapshot(batch(rawFills(2, 9000)));
      expect(ctx.api.last()).toMatchObject({ type: 'userFillsByTime', startTime: 5000 });
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('WalletRepository older pages', () => {
  it('narrows truncated windows, merges complete ones, and detects the start of history', async () => {
    const { api, store, s } = setup();
    store.onSnapshot(batch([]));
    store.ensureHistory();
    api.last().resolve(rawFills(2000, 10_000_000, 1000)); // floor = 8_001_000
    await flush();
    void store.loadOlder();
    const first = api.last();
    expect(first.type).toBe('userFillsByTime');
    expect(first.endTime).toBe(8_001_000);
    first.resolve(rawFills(2000, 8_000_000, 1)); // full => truncated
    await flush();
    const second = api.last();
    expect(second).not.toBe(first);
    expect(8_001_000 - second.startTime!).toBeLessThan(8_001_000 - first.startTime!);
    second.resolve(rawFills(10, 8_000_500, 10));
    await flush();
    expect(s().older).toBe('idle');
    expect(s().fills).toHaveLength(2010);
    void store.loadOlder();
    api.last().resolve([]); // empty window -> look all the way back
    await flush();
    expect(api.last().startTime).toBe(0);
    api.last().resolve([]);
    await flush();
    expect(s().older).toBe('exhausted');
    expect(s().hasMoreOlder).toBe(false);
  });
});

describe('WalletRepository lifecycle', () => {
  it('ignores late responses after dispose', async () => {
    const { api, store, s, sunk, session } = setup();
    store.onSnapshot(batch(rawFills(1, 1000)));
    store.ensureHistory();
    const before = s();
    session.abort();
    store.dispose();
    api.last().resolve(rawFills(10, 5000));
    await flush();
    expect(store.state.get()).toBe(before);
    expect(sunk.filter((x) => x.source === 'history')).toHaveLength(0);
  });

  it('trims retained fills when nobody is viewing', () => {
    const { store, s } = setup();
    store.onSnapshot(batch(rawFills(30, 1_000_000)));
    for (let i = 0; i < 250; i++) store.onLive(batch([rawFill({ time: 2_000_000 + i })]));
    expect(s().fills.length).toBeLessThanOrEqual(240);
    expect(s().fills[0].time).toBe(2_000_249);
  });
});
