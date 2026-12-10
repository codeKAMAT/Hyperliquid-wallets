import { cmp, formatFixed, formatPrice, formatUsd, formatUsdCompact, formatUsdShort, mul, parseDecimal, roundTo, toPlainString } from '../decimal';

const d = (s: string) => parseDecimal(s)!;

describe('decimal', () => {
  it('parses strict decimal strings only', () => {
    expect(parseDecimal('97123.5')).toEqual({ m: 971235n, s: 1 });
    expect(parseDecimal('-0.0001')).toEqual({ m: -1n, s: 4 });
    for (const bad of ['', '1e5', 'NaN', '1.', '.5', ' 1', '0x10', '1,000']) expect(parseDecimal(bad)).toBeNull();
  });

  it('multiplies exactly where floats drift', () => {
    // 0.1 * 3 in floats is 0.30000000000000004
    expect(cmp(mul(d('0.1'), d('3')), d('0.3'))).toBe(0);
    // price * size landing exactly on a $10,000 threshold
    expect(cmp(mul(d('3333.3333'), d('3')), d('9999.9999'))).toBe(0);
    expect(cmp(mul(d('2500'), d('4.0')), d('10000'))).toBe(0);
    expect(0.1 * 3 >= 0.3).toBe(true);
    expect(cmp(mul(d('0.07'), d('100')), d('7'))).toBe(0); // float: 7.000000000000001
  });

  it('rounds half away from zero and formats', () => {
    expect(roundTo(d('1.005'), 2)).toEqual({ m: 101n, s: 2 });
    expect(formatFixed(d('1234567.891'), 2)).toBe('1,234,567.89');
    expect(formatUsd(mul(d('97123.5'), d('0.25')))).toBe('$24,280.88');
    expect(formatUsd(d('-12.345'))).toBe('-$12.35');
    expect(formatFixed(d('0.004'), 2)).toBe('0.00');
    expect(toPlainString(d('010.500'))).toBe('10.5');
  });
});

describe('display formatting', () => {
  it('formats prices with grouping but keeps the exact digits', () => {
    expect(formatPrice('49700.0')).toBe('$49,700.0');
    expect(formatPrice('0.00242')).toBe('$0.00242');
    expect(formatPrice('1234567')).toBe('$1,234,567');
    expect(formatPrice('weird')).toBe('weird');
  });
  it('drops cents only for whole dollar amounts', () => {
    expect(formatUsdShort(parseDecimal('50')!)).toBe('$50');
    expect(formatUsdShort(parseDecimal('10000')!)).toBe('$10,000');
    expect(formatUsdShort(parseDecimal('2500.5')!)).toBe('$2,500.50');
  });
});

describe('formatUsdCompact', () => {
  const c = (v: string) => formatUsdCompact(parseDecimal(v)!);
  it('abbreviates thousands, millions and billions', () => {
    expect(c('950')).toBe('$950');
    expect(c('1000')).toBe('$1K');
    expect(c('1500')).toBe('$1.5K');
    expect(c('50000')).toBe('$50K');
    expect(c('100000000')).toBe('$100M');
    expect(c('2450000')).toBe('$2.5M');
    expect(c('1200000000')).toBe('$1.2B');
  });
  it('promotes instead of printing 1000K', () => {
    expect(c('999950')).toBe('$1M');
    expect(c('999.6')).toBe('$1000');
  });
});
