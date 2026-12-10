import { parseFillBatch } from '../../../domain/fills';
import { rawFill, rawFills } from '../../../testUtils/fixtures';
import { CachedWallet, FillCache, decodeCachedWallet, encodeCachedWallet } from '../fillCache';
import { KV, memoryKV, storageKeys } from '../storage';

const ADDR = '0xf5d81a135f756ca16544e53c20fc20643ec3ad53';
const fills = (raw: unknown[]) => parseFillBatch(raw)!.fills;

function wallet(over: Partial<CachedWallet> = {}): CachedWallet {
  return {
    savedAt: 1_700_000_100_000,
    fills: fills(rawFills(5, 10_000)),
    floorTime: 6000,
    recoverFrom: 10_500,
    hadHistory: true,
    exhausted: false,
    gaps: [{ from: 7000, to: 8000, reason: 'More than 4,000 fills were missed' }],
    ...over,
  };
}

describe('fill cache encoding', () => {
  it('round-trips fills and sync metadata', () => {
    const liq = fills([rawFill({ time: 20_000, liquidation: { markPx: '1' }, crossed: false, coin: 'ETH', side: 'A' })]);
    const w = wallet({ fills: [...liq, ...fills(rawFills(3, 10_000))] });
    const back = decodeCachedWallet(encodeCachedWallet(w))!;
    expect(back.fills.map((f) => f.key)).toEqual(w.fills.map((f) => f.key));
    expect(back.fills[0]).toMatchObject({ coin: 'ETH', side: 'A', liquidation: true, crossed: false, notionalText: w.fills[0].notionalText });
    expect(back.fills[1].liquidation).toBe(false);
    const { fills: _a, ...meta } = back;
    const { fills: _b, ...expected } = w;
    expect(meta).toEqual(expected);
  });

  it('keeps at most the newest maxFills', () => {
    const w = wallet({ fills: fills(rawFills(10, 10_000)) });
    const back = decodeCachedWallet(encodeCachedWallet(w, 4), 4)!;
    expect(back.fills.map((f) => f.time)).toEqual([10_000, 9000, 8000, 7000]);
  });

  it('rejects corrupt JSON, unknown versions and wrong shapes', () => {
    expect(decodeCachedWallet(null)).toBeNull();
    expect(decodeCachedWallet('{not json')).toBeNull();
    expect(decodeCachedWallet(JSON.stringify({ ...JSON.parse(encodeCachedWallet(wallet())), v: 2 }))).toBeNull();
    expect(decodeCachedWallet(JSON.stringify({ v: 1, savedAt: 1, rows: 'x' }))).toBeNull();
    expect(decodeCachedWallet('[]')).toBeNull();
  });

  it('re-validates every row: tampered rows and duplicates are dropped, the rest survive', () => {
    const data = JSON.parse(encodeCachedWallet(wallet()));
    data.rows[1][1] = '1e9'; // px no longer a plain decimal
    data.rows[2][6] = '<script>'; // hash
    data.rows.push(data.rows[0]); // duplicate
    data.rows.push('garbage', [1, 2, 3]);
    data.gaps.push([1, 2, 3], ['x', null, 'bad']);
    const back = decodeCachedWallet(JSON.stringify(data))!;
    expect(back.fills.map((f) => f.time)).toEqual([10_000, 7000, 6000]);
    expect(back.gaps).toHaveLength(1);
  });

  it('sorts rows newest first even if storage reordered them', () => {
    const data = JSON.parse(encodeCachedWallet(wallet()));
    data.rows.reverse();
    expect(decodeCachedWallet(JSON.stringify(data))!.fills.map((f) => f.time)).toEqual([10_000, 9000, 8000, 7000, 6000]);
  });
});

describe('FillCache', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('writes behind, serializing the latest state at write time, namespaced by profile', async () => {
    const kv = memoryKV();
    const cache = new FillCache(kv, 'p1', 500, 3000);
    let current = wallet({ fills: fills(rawFills(1, 1000)) });
    cache.schedule(ADDR, () => current);
    current = wallet({ fills: fills(rawFills(2, 2000)) });
    cache.schedule(ADDR, () => current);
    expect(kv.data.size).toBe(0);
    jest.advanceTimersByTime(3000);
    await cache.flush();
    expect([...kv.data.keys()]).toEqual([storageKeys.fills('p1', ADDR)]);
    expect((await cache.load(ADDR))!.fills.map((f) => f.time)).toEqual([2000, 1000]);
    expect(await new FillCache(kv, 'p2').load(ADDR)).toBeNull();
  });

  it('flush() writes immediately', async () => {
    const kv = memoryKV();
    const cache = new FillCache(kv, 'p1');
    cache.schedule(ADDR, () => wallet());
    await cache.flush();
    expect(kv.data.size).toBe(1);
  });

  it('degrades to "nothing saved" when storage fails', async () => {
    const broken: KV = {
      getMany: () => Promise.reject(new Error('quota')),
      set: () => Promise.reject(new Error('quota')),
      remove: () => Promise.reject(new Error('quota')),
    };
    const cache = new FillCache(broken, 'p1');
    expect(await cache.load(ADDR)).toBeNull();
    cache.schedule(ADDR, () => wallet());
    await expect(cache.flush()).resolves.toBeUndefined();
  });
});
