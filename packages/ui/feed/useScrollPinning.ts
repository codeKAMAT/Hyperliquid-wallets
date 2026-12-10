import type { Fill } from '@wallet-monitor/core/domain/fills';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { FlatList, NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import { firstNotNewer, sameRows, type FeedRow } from './feedRows';

/** Scrolled further than this many rows from the newest entry = "reading older activity". */
const PIN_ROWS = 1.5;

/**
 * While the user reads older rows, new fills are counted, not inserted, so the rows under their
 * finger never move. Returns the rows to show, how many newer fills are waiting, and the scroll
 * handler / "jump to latest" action for the list. `resetKey` (the active filters) starts a new
 * list from the newest entry.
 */
export function useScrollPinning(filtered: readonly Fill[], rowHeight: number, resetKey: string) {
  const listRef = useRef<FlatList<FeedRow>>(null);
  const [pinnedHead, setPinnedHead] = useState<Fill | null>(null);

  // Latest values for the scroll handler (synced after commit, never written during render).
  const pinnedRef = useRef<Fill | null>(null);
  const filteredRef = useRef(filtered);
  const pinOffsetRef = useRef(rowHeight * PIN_ROWS);
  useLayoutEffect(() => {
    pinnedRef.current = pinnedHead;
    filteredRef.current = filtered;
    pinOffsetRef.current = rowHeight * PIN_ROWS;
  }, [pinnedHead, filtered, rowHeight]);

  const slice = useMemo(() => {
    if (!pinnedHead) return { items: filtered, newCount: 0 };
    const newCount = firstNotNewer(filtered, pinnedHead);
    return { items: newCount === 0 ? filtered : filtered.slice(newCount), newCount };
  }, [filtered, pinnedHead]);

  // While pinned, new fills only add rows above the visible ones. Keep handing the list the same
  // array when the visible rows are unchanged, so FlatList does no work for them.
  const [visibleItems, setVisibleItems] = useState<readonly Fill[]>(slice.items);
  let items = slice.items;
  if (pinnedHead && visibleItems !== items) {
    if (sameRows(visibleItems, items)) items = visibleItems;
    else setVisibleItems(items);
  }

  const jumpToLatest = useCallback(() => {
    setPinnedHead(null);
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, []);

  // Changing filters shows a different list; start it from the newest entry.
  const firstReset = useRef(true);
  useEffect(() => {
    if (firstReset.current) {
      firstReset.current = false;
      return;
    }
    setPinnedHead(null);
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, [resetKey]);

  const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = e.nativeEvent.contentOffset.y;
    if (y > pinOffsetRef.current && !pinnedRef.current) {
      const head = filteredRef.current[0];
      if (head) setPinnedHead(head);
    } else if (y <= 2 && pinnedRef.current) {
      setPinnedHead(null);
    }
  }, []);

  return { listRef, items, newCount: slice.newCount, onScroll, jumpToLatest };
}
