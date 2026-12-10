/**
 * Minimal exact decimal arithmetic for API price/size strings.
 *
 * Hyperliquid sends px/sz as decimal strings ("97123.5", "0.00012"). Multiplying them as
 * floats can land just under a threshold (e.g. 9999.999999 for an exact $10,000 trade),
 * which would make "meets or exceeds" alerts flaky. We keep values as scaled BigInts:
 * value = mantissa / 10^scale.
 */
export interface Dec {
  readonly m: bigint;
  readonly s: number;
}

const DECIMAL_RE = /^(-)?(\d+)(?:\.(\d+))?$/;
const MAX_SCALE = 30;

export function parseDecimal(input: string): Dec | null {
  if (typeof input !== 'string' || input.length === 0 || input.length > 64) return null;
  const match = DECIMAL_RE.exec(input);
  if (!match) return null;
  const [, neg, int, frac = ''] = match;
  if (frac.length > MAX_SCALE) return null;
  const m = BigInt(int + frac) * (neg ? -1n : 1n);
  return { m, s: frac.length };
}

const POW10: bigint[] = [];
function pow10(n: number): bigint {
  if (POW10[n] === undefined) POW10[n] = 10n ** BigInt(n);
  return POW10[n];
}

export function mul(a: Dec, b: Dec): Dec {
  return { m: a.m * b.m, s: a.s + b.s };
}

export function cmp(a: Dec, b: Dec): -1 | 0 | 1 {
  const s = Math.max(a.s, b.s);
  const am = a.m * pow10(s - a.s);
  const bm = b.m * pow10(s - b.s);
  return am < bm ? -1 : am > bm ? 1 : 0;
}

export function isPositive(a: Dec): boolean {
  return a.m > 0n;
}

/** Round half away from zero to `dp` decimal places. */
export function roundTo(a: Dec, dp: number): Dec {
  if (a.s <= dp) return { m: a.m * pow10(dp - a.s), s: dp };
  const div = pow10(a.s - dp);
  const neg = a.m < 0n;
  const abs = neg ? -a.m : a.m;
  let q = abs / div;
  if ((abs % div) * 2n >= div) q += 1n;
  return { m: neg ? -q : q, s: dp };
}

export function toNumber(a: Dec): number {
  return Number(a.m) / 10 ** a.s;
}

function groupThousands(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** Exact fixed-point string with thousands separators, e.g. "12,345.68". */
export function formatFixed(a: Dec, dp: number): string {
  const r = roundTo(a, dp);
  const neg = r.m < 0n;
  const digits = (neg ? -r.m : r.m).toString().padStart(dp + 1, '0');
  const int = digits.slice(0, digits.length - dp);
  const frac = dp > 0 ? '.' + digits.slice(digits.length - dp) : '';
  return (neg ? '-' : '') + groupThousands(int) + frac;
}

export function formatUsd(a: Dec): string {
  const s = formatFixed(a, 2);
  return s.startsWith('-') ? '-$' + s.slice(1) : '$' + s;
}

/** Dollar amount without cents when it is whole: "$50", "$10,000", "$2,500.50". */
export function formatUsdShort(a: Dec): string {
  const s = formatUsd(a);
  return s.endsWith('.00') ? s.slice(0, -3) : s;
}

const COMPACT_UNITS: readonly [number, string][] = [
  [1e3, 'K'],
  [1e6, 'M'],
  [1e9, 'B'],
];

/**
 * Compact label for an amount ("$950", "$1.5K", "$50K", "$2.4M", "$1.2B"). For chips and
 * summaries only; exact amounts use formatUsd.
 */
export function formatUsdCompact(a: Dec): string {
  const v = toNumber(a);
  const sign = v < 0 ? '-' : '';
  const n = Math.abs(v);
  if (n < 1000) return `${sign}$${Math.round(n)}`;
  let i = COMPACT_UNITS.length - 1;
  while (i > 0 && n < COMPACT_UNITS[i][0]) i--;
  let x = n / COMPACT_UNITS[i][0];
  // 999,950 would round to "1000K": promote to the next unit instead.
  if (Math.round(x * 10) / 10 >= 1000 && i < COMPACT_UNITS.length - 1) {
    i++;
    x = n / COMPACT_UNITS[i][0];
  }
  const digits = x >= 100 ? String(Math.round(x)) : String(Math.round(x * 10) / 10);
  return `${sign}$${digits}${COMPACT_UNITS[i][1]}`;
}

/**
 * A validated API price string for display: "$" + grouped integer part, digits kept exactly as
 * sent ("49700.0" → "$49,700.0", "0.00242" → "$0.00242"). Anything unexpected is returned as is.
 */
export function formatPrice(px: string): string {
  const m = /^(\d+)(\.\d+)?$/.exec(px);
  return m ? '$' + groupThousands(m[1]) + (m[2] ?? '') : px;
}

/** Canonical plain string (no grouping), trailing zeros trimmed. */
export function toPlainString(a: Dec): string {
  const neg = a.m < 0n;
  const digits = (neg ? -a.m : a.m).toString().padStart(a.s + 1, '0');
  let int = digits.slice(0, digits.length - a.s);
  let frac = a.s > 0 ? digits.slice(digits.length - a.s) : '';
  frac = frac.replace(/0+$/, '');
  int = int.replace(/^0+(?=\d)/, '');
  return (neg ? '-' : '') + int + (frac ? '.' + frac : '');
}
