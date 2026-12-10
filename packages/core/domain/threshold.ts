import { Dec, isPositive, parseDecimal, toPlainString } from './decimal';

export const MAX_THRESHOLD_USD = 1_000_000_000_000; // $1T — anything above is almost certainly a typo

export type ThresholdResult = { ok: true; value: string; dec: Dec } | { ok: false; error: string };

/** Accepts "10000", "10,000", "$10,000.50". Must be a finite number > 0. */
export function parseThreshold(input: string): ThresholdResult {
  const cleaned = input.trim().replace(/^\$/, '').replace(/[,_\s]/g, '');
  if (cleaned === '') return { ok: false, error: 'Enter a USD amount.' };
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return { ok: false, error: 'Use digits only, e.g. 10000 or 2500.50.' };
  const [, frac = ''] = cleaned.split('.');
  if (frac.length > 6) return { ok: false, error: 'Use at most 6 decimal places.' };
  const num = Number(cleaned);
  if (!Number.isFinite(num)) return { ok: false, error: 'Amount is not a finite number.' };
  if (num > MAX_THRESHOLD_USD) return { ok: false, error: 'Amount is too large (max $1,000,000,000,000).' };
  const dec = parseDecimal(cleaned);
  if (!dec || !isPositive(dec)) return { ok: false, error: 'Threshold must be greater than 0.' };
  return { ok: true, value: toPlainString(dec), dec };
}
