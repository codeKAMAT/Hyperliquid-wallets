import { parseThreshold } from '../threshold';

describe('parseThreshold', () => {
  it('accepts friendly formats', () => {
    expect(parseThreshold('10000')).toMatchObject({ ok: true, value: '10000' });
    expect(parseThreshold('$10,000.50')).toMatchObject({ ok: true, value: '10000.5' });
    expect(parseThreshold(' 2500 ')).toMatchObject({ ok: true, value: '2500' });
  });

  it('rejects zero, negatives, non-finite and junk', () => {
    for (const bad of ['', '0', '0.000', '-5', 'abc', 'Infinity', 'NaN', '1e5', '1.2.3', '9'.repeat(400)]) {
      expect(parseThreshold(bad).ok).toBe(false);
    }
    expect(parseThreshold('2000000000000').ok).toBe(false); // > $1T
  });
});
