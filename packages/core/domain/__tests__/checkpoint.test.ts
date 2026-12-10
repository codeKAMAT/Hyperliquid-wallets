import { EMPTY_CHECKPOINT, advance, isProcessed, parseCheckpoint } from '../checkpoint';

describe('checkpoint', () => {
  it('tracks the newest time plus keys at that exact millisecond', () => {
    let cp = advance(EMPTY_CHECKPOINT, { time: 100, key: 'a' });
    cp = advance(cp, { time: 100, key: 'b' });
    expect(cp).toEqual({ v: 1, t: 100, keys: ['a', 'b'] });
    expect(isProcessed(cp, { time: 99, key: 'z' })).toBe(true);
    expect(isProcessed(cp, { time: 100, key: 'a' })).toBe(true);
    expect(isProcessed(cp, { time: 100, key: 'c' })).toBe(false); // same block, new fill
    expect(isProcessed(cp, { time: 101, key: 'a' })).toBe(false);
    cp = advance(cp, { time: 150, key: 'c' });
    expect(cp).toEqual({ v: 1, t: 150, keys: ['c'] });
  });

  it('returns the same object when nothing changes (no redundant writes)', () => {
    const cp = advance(EMPTY_CHECKPOINT, { time: 100, key: 'a' });
    expect(advance(cp, { time: 50, key: 'x' })).toBe(cp);
    expect(advance(cp, { time: 100, key: 'a' })).toBe(cp);
  });

  it('survives corrupt storage', () => {
    expect(parseCheckpoint('nope')).toBe(EMPTY_CHECKPOINT);
    expect(parseCheckpoint({ v: 2, t: 1, keys: [] })).toBe(EMPTY_CHECKPOINT);
    expect(parseCheckpoint({ v: 1, t: 5, keys: ['a', 7] })).toEqual({ v: 1, t: 5, keys: ['a'] });
  });
});
