/**
 * Display formatting for analytics figures (account values, PnL, volumes, percentages). These
 * are floating-point summaries for charts and tables; trade-level money still goes through the
 * exact decimal helpers in domain/decimal.ts.
 */

const MINUS = '−';

function group(intPart: string): string {
  return intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** 1234.5 -> "1,234.50"; fixed decimals, thousands separators, real minus sign. */
export function fmtNum(n: number, dp = 2): string {
  if (!Number.isFinite(n)) return '—';
  const neg = n < 0;
  const [i, f] = Math.abs(n).toFixed(dp).split('.');
  const s = f ? `${group(i)}.${f}` : group(i);
  return neg && Number(s.replace(/,/g, '')) !== 0 ? `${MINUS}${s}` : s;
}

const UNITS: readonly [number, string][] = [
  [1e12, 'T'],
  [1e9, 'B'],
  [1e6, 'M'],
  [1e3, 'K'],
];

/** 1_234_567 -> "1.23M", 950 -> "950". */
export function fmtCompact(n: number, dp = 2): string {
  if (!Number.isFinite(n)) return '—';
  const abs = Math.abs(n);
  for (const [v, u] of UNITS) {
    if (abs >= v) {
      const s = (abs / v).toFixed(abs / v >= 100 ? 0 : dp).replace(/\.0+$|(\.\d*?)0+$/, '$1');
      return `${n < 0 ? MINUS : ''}${s}${u}`;
    }
  }
  return fmtNum(n, abs < 10 && abs % 1 !== 0 ? 2 : 0);
}

export interface UsdOptions {
  readonly compact?: boolean;
  /** Prefix + for positive values (PnL). */
  readonly sign?: boolean;
  readonly dp?: number;
}

/** -1234.5 -> "−$1,234.50"; compact: "$1.23M"; sign: "+$12.00". */
export function fmtUsd(n: number, opts: UsdOptions = {}): string {
  if (!Number.isFinite(n)) return '—';
  const body = opts.compact ? fmtCompact(Math.abs(n)) : fmtNum(Math.abs(n), opts.dp ?? 2);
  const zero = body.replace(/[^1-9]/g, '') === '';
  const sign = n < 0 && !zero ? MINUS : opts.sign && n > 0 && !zero ? '+' : '';
  return `${sign}$${body}`;
}

/** Fraction to percent: 0.1234 -> "12.34%"; sign adds "+" for gains. */
export function fmtPct(fraction: number, opts: { sign?: boolean; dp?: number } = {}): string {
  if (!Number.isFinite(fraction)) return '—';
  const v = fraction * 100;
  const body = fmtNum(Math.abs(v), opts.dp ?? 2);
  const zero = body.replace(/[^1-9]/g, '') === '';
  const sign = v < 0 && !zero ? MINUS : opts.sign && v > 0 && !zero ? '+' : '';
  return `${sign}${body}%`;
}

/** Prices: enough decimals to be meaningful at any magnitude (BTC 46,731 vs PEPE 0.00001234). */
export function fmtPrice(n: number): string {
  if (!Number.isFinite(n)) return '—';
  const abs = Math.abs(n);
  const dp = abs >= 10_000 ? 0 : abs >= 100 ? 2 : abs >= 1 ? 3 : abs >= 0.01 ? 4 : 6;
  return fmtNum(n, dp);
}

export function shortAddr(address: string, head = 6, tail = 4): string {
  return address.length > head + tail + 1 ? `${address.slice(0, head)}…${address.slice(-tail)}` : address;
}

const dayFmt = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });
const dayYearFmt = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
const hourFmt = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', hour12: false });

/** "Dec 14" (this year) or "Dec 14, 2025". */
export function fmtDay(ms: number, now = Date.now()): string {
  return new Date(ms).getFullYear() === new Date(now).getFullYear() ? dayFmt.format(ms) : dayYearFmt.format(ms);
}

export function fmtDayYear(ms: number): string {
  return dayYearFmt.format(ms);
}

export function fmtHour(ms: number): string {
  return hourFmt.format(ms);
}

/** Tone for a signed figure, for colouring. */
export function signTone(n: number): 'up' | 'down' | 'flat' {
  return n > 0 ? 'up' : n < 0 ? 'down' : 'flat';
}
