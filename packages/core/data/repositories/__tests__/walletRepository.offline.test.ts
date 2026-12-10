import { parseFillBatch } from '../../../domain/fills';
import { rawFill, rawFills } from '../../../testUtils/fixtures';
import { FakeApi, flush } from '../../../testUtils/fakeApi';
import { CachedWallet, FillCacheSource, decodeCachedWallet, encodeCachedWallet } from '../../local/fillCache';
import { FillSource, WalletRepository } from '../walletRepository';

const W = { label: 'Trader 1', address: '0xf5d81a135f756ca16544e53c20fc20643ec3ad53' };
const batch = (raw: unknown[]) => parseFillBatch(raw)!;
const SAVED_AT = 1_700_000_000_000;

class MemoryCache implements FillCacheSource {
  saved = new Map<string, CachedWallet>();
  scheduled = 0;
  private pending = new Map<string, () => CachedWallet>();
  constructor(initial?: CachedWallet) {
    if (initial) this.saved.set(W.address, initial);
  }
  async load(address: string) {
    return this.saved.get(address) ?? null;
  }
  schedule(address: string, snapshot: () => CachedWallet) {
    this.scheduled++;
    this.pending.set(address, snapshot);
  }
  async flush() {
    this.pending.forEach((fn, a) => this.saved.set(a, fn()));
    this.pending.clear();
  }
}

const stores: WalletRepository[] = [];
afterEach(() => stores.splice(0).forEach((st) => st.dispose()));

function setup(cache: MemoryCache, opts: { online?: () => boolean; now?: () => number } = {}) {
  const api = new FakeApi();
  const sunk: { source: FillSource; tids: number[] }[] = [];
  const store = new WalletRepository(W, api, (_a, fills, source) => sunk.push({ source, tids: fills.map((f) => f.tid) }), new AbortController().signal, {
    notifyDelayMs: 0,
    waitForLiveMs: 1000,
    cache,
    isOnline: opts.online,
    now: opts.now ?? (() => SAVED_AT + 60_000),
  });
  stores.push(store);
  return { api, store, sunk, s: () => store.state.get() };
}

function savedWithHistory(over: Partial<CachedWallet> = {}): CachedWallet {
  return {
    savedAt: SAVED_AT,
    fills: batch(rawFills(5, 10_000)).fills,
    floorTime: 6000,
    recoverFrom: 10_000,
    hadHistory: true,
    exhausted: false,
    gaps: [],
    ...over,
  };
}

describe('WalletRepository offline cache: restore', () => {
  it('shows saved history immediately, then backfills from where it broke off on the first snapshot', async () => {
    const { api, store, s, sunk } = setup(new MemoryCache(savedWithHistory()));
    expect(await store.restoreFromCache()).toBe(true);
    expect(s().fills.map((f) => f.time)).toEqual([10_000, 9000, 8000, 7000, 6000]);
    expect(s()).toMatchObject({ history: 'loaded', cachedAt: SAVED_AT, hasMoreOlder: true, snapshotSeen: false });
    expect(api.calls).toHaveLength(0); // nothing fetched just to show saved data
    expect(sunk).toHaveLength(0); // saved fills are not "new" fills

    store.onSnapshot(batch(rawFills(2, 20_000)));
    expect(api.last()).toMatchObject({ type: 'userFillsByTime', startTime: 10_000 });
    expect(s().sync).toBe('recovering');
    api.last().resolve([...rawFills(3, 13_000), rawFill({ time: 10_000, tid: 77 })]);
    await flush();
    expect(s().fills.map((f) => f.time)).toEqual([20_000, 19_000, 13_000, 12_000, 11_000, 10_000, 10_000, 9000, 8000, 7000, 6000]);
    expect(s()).toMatchObject({ sync: 'synced', cachedAt: null });
  });

  it('records a gap instead of claiming sync when the saved data is too far behind', async () => {
    const { api, store, s } = setup(new MemoryCache(savedWithHistory()));
    await store.restoreFromCache();
    store.onSnapshot(batch(rawFills(1, 9_000_000)));
    api.last().resolve(rawFills(2000, 2_000_000, 10)); // earliest 2000 after the saved head: truncated
    await flush();
    api.last().resolve(rawFills(2000, 9_000_000, 10)); // newest 2000 don't reach back
    await flush();
    expect(s().sync).toBe('gap');
    expect(s().cachedAt).toBeNull();
    expect(s().gaps).toHaveLength(1);
  });

  it('restores known gaps and keeps reporting them after a clean backfill', async () => {
    const { api, store, s } = setup(new MemoryCache(savedWithHistory({ gaps: [{ from: 7000, to: 8000, reason: 'missed' }] })));
    await store.restoreFromCache();
    store.onSnapshot(batch(rawFills(1, 11_000)));
    api.last().resolve([]);
    await flush();
    expect(s().sync).toBe('gap');
    expect(s().gaps.map((g) => g.from)).toEqual([7000]);
  });

  it('treats a saved snapshot window as a placeholder that the live snapshot replaces', async () => {
    const saved = savedWithHistory({ hadHistory: false, fills: batch(rawFills(3, 5000)).fills, floorTime: 3000 });
    const { api, store, s } = setup(new MemoryCache(saved));
    await store.restoreFromCache();
    expect(s()).toMatchObject({ history: 'none', cachedAt: SAVED_AT });
    expect(s().fills).toHaveLength(3);
    store.onSnapshot(batch(rawFills(2, 50_000)));
    expect(s().fills.map((f) => f.time)).toEqual([50_000, 49_000]);
    expect(s()).toMatchObject({ cachedAt: null, sync: 'synced' });
    expect(api.calls).toHaveLength(0);
  });

  it('never overwrites data that already arrived (slow storage read)', async () => {
    const { store, s } = setup(new MemoryCache(savedWithHistory()));
    store.onSnapshot(batch(rawFills(2, 50_000)));
    expect(await store.restoreFromCache()).toBe(false);
    expect(s().fills.map((f) => f.time)).toEqual([50_000, 49_000]);
    expect(s().cachedAt).toBeNull();
  });

  it('ignores an empty saved list', async () => {
    const { store, s } = setup(new MemoryCache(savedWithHistory({ fills: [] })));
    expect(await store.restoreFromCache()).toBe(false);
    expect(s().history).toBe('none');
  });
});

describe('WalletRepository offline cache: save', () => {
  it('schedules saves on changes but not for the restore itself', async () => {
    const cache = new MemoryCache(savedWithHistory());
    const { store } = setup(cache);
    await store.restoreFromCache();
    expect(cache.scheduled).toBe(0);
    store.onLive(batch([rawFill({ time: 11_000 })]));
    expect(cache.scheduled).toBeGreaterThan(0);
  });

  it('does not save a placeholder over the device copy', async () => {
    const cache = new MemoryCache(savedWithHistory({ hadHistory: false }));
    const { store } = setup(cache, { online: () => false });
    await store.restoreFromCache();
    store.ensureHistory();
    await cache.flush();
    expect(cache.scheduled).toBe(0);
  });

  it('exports the newest fills with a floor above the cut, resuming from the last complete time', async () => {
    const { api, store } = setup(new MemoryCache());
    const hist = rawFills(10, 100_000);
    store.onSnapshot(batch(hist.slice(0, 2)));
    store.ensureHistory();
    api.last().resolve(hist); // complete history
    await flush();
    const full = store.exportSnapshot();
    expect(full).toMatchObject({ floorTime: 0, exhausted: true, hadHistory: true, recoverFrom: 100_000, savedAt: SAVED_AT + 60_000 });
    const cut = store.exportSnapshot(4);
    expect(cut.fills.map((f) => f.time)).toEqual([100_000, 99_000, 98_000, 97_000]);
    expect(cut).toMatchObject({ floorTime: 97_001, exhausted: false });
  });

  it('after a disconnect, saves the time it was last in sync and where to backfill from', async () => {
    let now = SAVED_AT;
    const { api, store } = setup(new MemoryCache(), { now: () => now });
    const hist = rawFills(10, 100_000);
    store.onSnapshot(batch(hist.slice(0, 2)));
    store.ensureHistory();
    api.last().resolve(hist);
    await flush();
    now = SAVED_AT + 5000;
    store.onDisconnected();
    now = SAVED_AT + 999_999;
    expect(store.exportSnapshot()).toMatchObject({ savedAt: SAVED_AT + 5000, recoverFrom: 100_000 });
  });

  it('a disconnect re-saves a quiet wallet with the time it was last in sync', async () => {
    let now = SAVED_AT;
    const cache = new MemoryCache();
    const { store } = setup(cache, { now: () => now });
    store.onSnapshot(batch(rawFills(3, 100_000)));
    await cache.flush();
    expect(cache.saved.get(W.address)!.savedAt).toBe(SAVED_AT);
    now = SAVED_AT + 60_000; // no new trades for a minute, then the network drops
    store.onDisconnected();
    now = SAVED_AT + 120_000;
    await cache.flush();
    expect(cache.saved.get(W.address)!.savedAt).toBe(SAVED_AT + 60_000);
  });

  it('round-trips through storage into a new session', async () => {
    const cache = new MemoryCache();
    const a = setup(cache);
    const hist = rawFills(2000, 100_000, 10);
    a.store.onSnapshot(batch(hist.slice(0, 2)));
    a.store.ensureHistory();
    a.api.last().resolve(hist);
    await flush();
    await cache.flush();
    const stored = decodeCachedWallet(encodeCachedWallet(cache.saved.get(W.address)!))!;
    const b = setup(new MemoryCache(stored));
    await b.store.restoreFromCache();
    expect(b.s().fills.map((f) => f.key)).toEqual(a.s().fills.slice(0, 500).map((f) => f.key));
    expect(b.s()).toMatchObject({ history: 'loaded', hasMoreOlder: true });
  });
});

describe('WalletRepository offline: deferred work', () => {
  it('defers history and older pages while offline and runs them when the network returns', async () => {
    let online = false;
    const { api, store, s } = setup(new MemoryCache(savedWithHistory()), { online: () => online });
    await store.restoreFromCache();
    void store.loadOlder();
    expect(api.calls).toHaveLength(0);
    expect(s().older).toBe('idle');
    online = true;
    store.resumeDeferredWork();
    expect(api.last()).toMatchObject({ type: 'userFillsByTime', endTime: 6000 });
  });

  it('does not show an error for history requested while offline', () => {
    let online = false;
    const { api, store, s } = setup(new MemoryCache(), { online: () => online });
    store.ensureHistory();
    expect(api.calls).toHaveLength(0);
    expect(s().history).toBe('none');
    online = true;
    store.resumeDeferredWork();
    expect(s().history).toBe('loading');
  });

  it('retries a history load that failed when the network returns', async () => {
    const { api, store, s } = setup(new MemoryCache());
    store.onSnapshot(batch(rawFills(1, 1000)));
    store.ensureHistory();
    api.last().reject(new TypeError('Network request failed'));
    await flush();
    expect(s().history).toBe('error');
    store.resumeDeferredWork();
    expect(s().history).toBe('loading');
    expect(api.calls).toHaveLength(2);
  });
});
