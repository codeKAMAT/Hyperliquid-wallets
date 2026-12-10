import { Fill, filterFills, isScopedPerpCoin, mergeFills, parseFill, parseFillBatch } from '../fills';
import { rawFill } from '../../testUtils/fixtures';

const fill = (over: Partial<Record<string, unknown>> = {}): Fill => {
  const r = parseFill(rawFill(over));
  if (r.kind !== 'fill') throw new Error('expected fill');
  return r.fill;
};

describe('scope', () => {
  it('keeps original-dex perps only', () => {
    expect(isScopedPerpCoin('BTC')).toBe(true);
    expect(isScopedPerpCoin('kPEPE')).toBe(true);
    expect(isScopedPerpCoin('@107')).toBe(false); // spot
    expect(isScopedPerpCoin('PURR/USDC')).toBe(false); // spot
    expect(isScopedPerpCoin('xyz:NATGAS')).toBe(false); // HIP-3 dex
  });
});

describe('parseFill', () => {
  it('derives key and exact notional', () => {
    const f = fill({ px: '2500.5', sz: '4', tid: 42, oid: 7 });
    expect(f.key).toBe('42:7');
    expect(f.notionalText).toBe('$10,002.00');
  });

  it('classifies out-of-scope and malformed input without throwing', () => {
    expect(parseFill(rawFill({ coin: '@142' })).kind).toBe('out-of-scope');
    expect(parseFill(rawFill({ coin: 'xyz:TSLA' })).kind).toBe('out-of-scope');
    expect(parseFill(rawFill({ px: 'abc' })).kind).toBe('malformed');
    expect(parseFill(rawFill({ side: 'X' })).kind).toBe('malformed');
    expect(parseFill(rawFill({ time: '123' })).kind).toBe('malformed');
    expect(parseFill(rawFill({ tid: 1.5 })).kind).toBe('malformed');
    expect(parseFill(rawFill({ coin: '<script>alert(1)</script>' })).kind).toBe('malformed');
    expect(parseFill(null).kind).toBe('malformed');
    expect(parseFill('fill').kind).toBe('malformed');
  });

  it('sanitises optional text fields instead of rejecting', () => {
    const f = fill({ dir: 'x'.repeat(500), fee: { evil: true } });
    expect(f.dir).toBe('');
    expect(f.fee).toBe('');
  });
});

describe('parseFillBatch', () => {
  it('reports raw counts/times including out-of-scope entries (needed for the 2000 cap and cursors)', () => {
    const b = parseFillBatch([rawFill({ time: 10 }), rawFill({ coin: '@1', time: 30 }), { junk: true }, rawFill({ time: 20 })])!;
    expect(b.rawCount).toBe(4);
    expect(b.fills.map((f) => f.time)).toEqual([20, 10]);
    expect(b.outOfScope).toBe(1);
    expect(b.malformed).toBe(1);
    expect(b.newestRawTime).toBe(30);
    expect(b.oldestRawTime).toBe(10);
  });

  it('rejects non-array payloads', () => {
    expect(parseFillBatch({ fills: [] })).toBeNull();
    expect(parseFillBatch(null)).toBeNull();
  });
});

describe('mergeFills', () => {
  it('dedupes by key and keeps newest-first order across overlapping sources', () => {
    const keys = new Set<string>();
    const a = [fill({ time: 30, tid: 3 }), fill({ time: 20, tid: 2 })];
    let { merged } = mergeFills([], a, keys);
    // overlapping snapshot + live + history
    const r2 = mergeFills(merged, [fill({ time: 40, tid: 4 }), fill({ time: 30, tid: 3 })], keys);
    expect(r2.added.map((f) => f.tid)).toEqual([4]);
    merged = r2.merged;
    const r3 = mergeFills(merged, [fill({ time: 25, tid: 25 }), fill({ time: 10, tid: 1 }), fill({ time: 20, tid: 2 })], keys);
    expect(r3.merged.map((f) => f.tid)).toEqual([4, 3, 25, 2, 1]);
  });

  it('returns the same array when nothing is new', () => {
    const keys = new Set<string>();
    const { merged } = mergeFills([], [fill({ tid: 1 })], keys);
    expect(mergeFills(merged, [fill({ tid: 1 })], keys).merged).toBe(merged);
  });

  it('keeps both sides of a self-trade (same tid, different oid)', () => {
    const keys = new Set<string>();
    const { merged } = mergeFills([], [fill({ tid: 9, oid: 1 }), fill({ tid: 9, oid: 2, side: 'A' })], keys);
    expect(merged).toHaveLength(2);
  });
});

describe('filterFills', () => {
  const list = [fill({ coin: 'BTC', side: 'B' }), fill({ coin: 'ETH', side: 'A' }), fill({ coin: 'BTC', side: 'A' })];
  it('filters by case-insensitive symbol prefix and side', () => {
    expect(filterFills(list, 'btc', 'all')).toHaveLength(2);
    expect(filterFills(list, ' bt ', 'A')).toHaveLength(1);
    expect(filterFills(list, '', 'all')).toBe(list);
  });
});
