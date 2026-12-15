import { niceStep, niceTicks } from '../scale';

describe('niceStep', () => {
  it('is 1, 2 or 5 times a power of ten', () => {
    expect(niceStep(126_580, 4)).toBe(50_000);
    expect(niceStep(100, 4)).toBe(20);
    expect(niceStep(1675, 4)).toBe(500);
    expect(niceStep(0.06, 4)).toBe(0.02);
  });

  it('falls back to 1 for an empty or invalid span', () => {
    expect(niceStep(0)).toBe(1);
    expect(niceStep(-5)).toBe(1);
    expect(niceStep(NaN)).toBe(1);
  });
});

describe('niceTicks', () => {
  it('labels round values inside the data instead of thirds of its range', () => {
    // The dashboard's 7d PnL: −10.58K to 116K used to read $31.61K, $73.81K.
    expect(niceTicks(-10_580, 116_000)).toEqual([0, 50_000, 100_000]);
  });

  it('keeps every tick inside the domain, so the data still fills the plot', () => {
    const [lo, hi] = [43_215, 44_890];
    const ticks = niceTicks(lo, hi, 5);
    expect(ticks).toEqual([43_500, 44_000, 44_500]);
    for (const v of ticks) expect(v >= lo && v <= hi).toBe(true);
  });

  it('includes zero whenever the domain crosses it', () => {
    for (const [a, b] of [
      [-3, 7],
      [-1234, 56],
      [-0.4, 0.9],
      [-2_000_000, 9_000_000],
    ] as const) {
      expect(niceTicks(a, b)).toContain(0);
    }
  });

  it('keeps decimal steps free of float noise', () => {
    expect(niceTicks(0.1, 0.92)).toEqual([0.2, 0.4, 0.6, 0.8]);
    expect(niceTicks(1.01, 1.07)).toEqual([1.02, 1.04, 1.06]);
  });

  it('includes a bound that is itself round', () => {
    expect(niceTicks(0, 100)).toEqual([0, 20, 40, 60, 80, 100]);
  });

  it('returns at least two values for a tight range, and one for a flat series', () => {
    expect(niceTicks(9.99, 10.01, 1).length).toBeGreaterThanOrEqual(2);
    expect(niceTicks(250, 250)).toEqual([250]);
  });

  it('accepts bounds in either order and rejects non-finite input', () => {
    expect(niceTicks(10, -10)).toEqual(niceTicks(-10, 10));
    expect(niceTicks(NaN, 5)).toEqual([]);
    expect(niceTicks(0, Infinity)).toEqual([]);
  });

  it('never returns negative zero', () => {
    for (const v of niceTicks(-0.5, 0.5)) expect(Object.is(v, -0)).toBe(false);
  });
});
