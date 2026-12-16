import { useEffect, useMemo, useRef } from 'react';
import type { Market } from '../saas/info';
import { useAccountStates } from '../saas/live';
import { useMarkets, useStockMarkets, useUniverse } from '../saas/market';
import { splitCoin } from './assets';
import type { MarkQuote, Marks, TickEvent } from './paper';
import { usePaper } from './store';

export function marksFrom(markets: readonly Market[] | undefined): Marks {
  const out: Record<string, MarkQuote> = {};
  for (const m of markets ?? []) out[m.coin] = { px: m.markPx, funding: m.funding, maxLeverage: m.maxLeverage };
  return out;
}

/** Live marks for every market on both venues, for screens that value positions. */
export function useMarks(): { marks: Marks; ready: boolean; markets: readonly Market[] | undefined; updatedAt: number } {
  const u = useUniverse();
  const marks = useMemo(() => marksFrom(u.data), [u.data]);
  return { marks, ready: !!u.data, markets: u.data, updatedAt: u.updatedAt };
}

/**
 * Runs the paper account's clock app-wide: every market refresh (15s) fills crossed limit
 * orders, triggers take-profit, stop-loss and liquidation, and accrues funding; every leader
 * refresh (30s) re-syncs active copies. Mount once, inside the signed-in shell.
 *
 * The equities venue is only polled while the account holds or orders an equity (or has not
 * been seeded yet), so a crypto-only account costs nothing extra.
 */
export function usePaperEngine(onEvents: (events: readonly TickEvent[]) => void, liveLeader?: { address: string; label: string }): void {
  const { state, paper } = usePaper();
  const usesStocks = !state.seeded || state.account.positions.some((p) => splitCoin(p.coin).dex !== '') || state.account.orders.some((o) => splitCoin(o.coin).dex !== '');
  const crypto = useMarkets();
  const stocks = useStockMarkets(usesStocks);
  const marks = useMemo(() => marksFrom([...(crypto.data ?? []), ...(stocks.data ?? [])]), [crypto.data, stocks.data]);
  const ready = !!crypto.data && (!usesStocks || !!stocks.data || !!stocks.error);

  const onEventsRef = useRef(onEvents);
  const marksRef = useRef(marks);
  const leaderRef = useRef(liveLeader);
  useEffect(() => {
    onEventsRef.current = onEvents;
    marksRef.current = marks;
    leaderRef.current = liveLeader;
  });

  useEffect(() => {
    if (!ready) return;
    paper.seedIfNeeded(marks, leaderRef.current);
    const events = paper.tick(marks);
    if (events.length) onEventsRef.current(events);
  }, [ready, marks, paper]);

  const leaderKey = state.copies
    .filter((c) => c.status === 'active')
    .map((c) => c.leader)
    .sort()
    .join(',');
  const leaders = useMemo(() => (leaderKey ? [...new Set(leaderKey.split(','))] : []), [leaderKey]);
  const accounts = useAccountStates(leaders, 30_000);
  useEffect(() => {
    if (!ready || !accounts.data) return;
    paper.syncCopies(accounts.data, marksRef.current);
  }, [ready, accounts.data, paper]);
}
