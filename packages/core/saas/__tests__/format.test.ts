import { fmtCompact, fmtNum, fmtPct, fmtPrice, fmtUsd, shortAddr, signTone } from '../format';

describe('analytics formatting', () => {
  it('groups thousands and uses a real minus sign', () => {
    expect(fmtNum(1234567.891)).toBe('1,234,567.89');
    expect(fmtNum(-1234.5)).toBe('−1,234.50');
    expect(fmtNum(-0.001)).toBe('0.00');
    expect(fmtNum(NaN)).toBe('—');
  });

  it('compacts large numbers without trailing zeros', () => {
    expect(fmtCompact(1_234_567)).toBe('1.23M');
    expect(fmtCompact(5_000_000_000)).toBe('5B');
    expect(fmtCompact(-2_500)).toBe('−2.5K');
    expect(fmtCompact(950)).toBe('950');
    expect(fmtCompact(123_456_789_000)).toBe('123B');
  });

  it('formats USD with optional sign for PnL', () => {
    expect(fmtUsd(-1234.5)).toBe('−$1,234.50');
    expect(fmtUsd(12, { sign: true })).toBe('+$12.00');
    expect(fmtUsd(1_250_000, { compact: true, sign: true })).toBe('+$1.25M');
    expect(fmtUsd(0, { sign: true })).toBe('$0.00');
    expect(fmtUsd(Infinity)).toBe('—');
  });

  it('formats fractions as percentages', () => {
    expect(fmtPct(0.1234)).toBe('12.34%');
    expect(fmtPct(-0.05, { sign: true })).toBe('−5.00%');
    expect(fmtPct(0.0001, { sign: true, dp: 4 })).toBe('+0.0100%');
    expect(fmtPct(0, { sign: true })).toBe('0.00%');
  });

  it('picks price decimals by magnitude', () => {
    expect(fmtPrice(96_431.2)).toBe('96,431');
    expect(fmtPrice(3_215.456)).toBe('3,215.46');
    expect(fmtPrice(1.23456)).toBe('1.235');
    expect(fmtPrice(0.012345)).toBe('0.0123');
    expect(fmtPrice(0.00001234)).toBe('0.000012');
  });

  it('shortens addresses and classifies tone', () => {
    expect(shortAddr('0xf5d81a135f756ca16544e53c20fc20643ec3ad53')).toBe('0xf5d8…ad53');
    expect(shortAddr('0xabc')).toBe('0xabc');
    expect([signTone(2), signTone(-1), signTone(0)]).toEqual(['up', 'down', 'flat']);
  });
});
