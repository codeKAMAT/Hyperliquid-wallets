import { compareNewestFirst, type Fill } from '@wallet-monitor/core/domain/fills';
import { useState } from 'react';

const NONE: ReadonlySet<string> = new Set();

/**
 * Keys of fills that arrived since the previous render, i.e. newer than the head the list had
 * before, so their rows can be highlighted as they appear (countering change blindness). Rows
 * present when the screen opened, older history pages and filter changes are never "fresh".
 */
export function useFreshKeys(items: readonly Fill[], resetKey: string): ReadonlySet<string> {
  const [seen, setSeen] = useState({ head: items[0] as Fill | undefined, resetKey, fresh: NONE });
  if (items[0] !== seen.head || resetKey !== seen.resetKey) {
    const previous = resetKey === seen.resetKey ? seen.head : undefined;
    const fresh = new Set<string>();
    if (previous) {
      for (const f of items) {
        if (compareNewestFirst(f, previous) >= 0) break;
        fresh.add(f.key);
      }
    }
    // Adjusting state while rendering, when the input changed: React's supported pattern.
    setSeen({ head: items[0], resetKey, fresh: fresh.size ? fresh : NONE });
    return fresh;
  }
  return seen.fresh;
}
