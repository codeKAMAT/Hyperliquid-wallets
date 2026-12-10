import type { Gap } from '@wallet-monitor/core/data/repositories/walletRepository';
import { compareNewestFirst, type Fill } from '@wallet-monitor/core/domain/fills';

/** A list row: a trade, or a marker for activity that couldn't be recovered. */
export type FeedRow = Fill | Gap;

export const isGap = (r: FeedRow): r is Gap => 'reason' in r;

/** Index of the first item that is not newer than `head` (binary search; list is newest-first). */
export function firstNotNewer(items: readonly Fill[], head: Fill): number {
  let lo = 0;
  let hi = items.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (compareNewestFirst(items[mid], head) < 0) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** Same visible rows: equal length and the same first and last fill objects. */
export function sameRows(a: readonly Fill[], b: readonly Fill[]): boolean {
  return a.length === b.length && a[0] === b[0] && a[a.length - 1] === b[b.length - 1];
}

/** Interleaves gap markers at their place in time. */
export function withGaps(items: readonly Fill[], gaps: readonly Gap[]): readonly FeedRow[] {
  if (gaps.length === 0) return items;
  const sorted = [...gaps].sort((a, b) => b.from - a.from);
  const out: FeedRow[] = [];
  let g = 0;
  for (const f of items) {
    while (g < sorted.length && f.time <= sorted[g].from) out.push(sorted[g++]);
    out.push(f);
  }
  return out;
}
