import { useRouter } from 'expo-router';
import { usePaths } from '../navigation/paths';
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import type { WalletRepository, WalletState } from '../data/repositories/walletRepository';
import type { WalletConfig } from '../domain/config';
import { Fill, SideFilter, filterFills } from '../domain/fills';
import { sideLabel } from '../shared/format';
import { perfNow, recordFilterPerf } from '../shared/perf';
import { useNow, useStore, useStoreSelector } from '../state/hooks';
import { useSession } from '../state/SessionProvider';
import { StatusView, dataFreshness, walletStatus } from './connectionStatus';
import {
  FeedEmptyView,
  FeedFooterView,
  RuleSummary,
  lastTradeText,
  loadedCountText,
  presentFeedEmpty,
  presentFeedFooter,
  ruleSummary,
  addressChunks,
  topSymbols,
} from './presenters';
import { useConnectivity } from './useConnectionViewModel';

export interface WalletFeedViewModel {
  readonly state: WalletState;
  /** Fills after the symbol/side filters (newest first). */
  readonly filtered: readonly Fill[];
  readonly status: StatusView;
  readonly lastTrade: string;
  readonly freshness: string | null;
  readonly syncDetail: { readonly text: string; readonly isError: boolean } | null;
  readonly historyBanner: string | null;
  readonly rule: RuleSummary & { readonly action: 'Edit' | 'Set alert' };
  readonly countText: string;
  readonly empty: FeedEmptyView;
  readonly footer: FeedFooterView;
  /** The full address in 4-character groups, for reading and comparing (copy uses the raw address). */
  readonly addressChunks: readonly string[];
  readonly filters: {
    /** This wallet's most-traded symbols: one-tap filters (recognition instead of typing from memory). */
    readonly suggestions: readonly string[];
    readonly coin: string;
    /** The coin filter actually applied (lags typing slightly under load). */
    readonly appliedCoin: string;
    readonly side: SideFilter;
    readonly active: boolean;
    readonly setCoin: (t: string) => void;
    readonly setSide: (s: SideFilter) => void;
  };
  /** Start of today (rows print the date only for older trades). */
  readonly dayStart: number;
  readonly now: number;
  readonly actions: {
    readonly retryHistory: () => void;
    readonly retrySync: () => void;
    readonly loadOlder: () => void;
    readonly openAlertRule: () => void;
  };
}

export function useWalletFeedViewModel(wallet: WalletConfig): WalletFeedViewModel {
  const session = useSession();
  const router = useRouter();
  const paths = usePaths();
  const repo: WalletRepository = session.repository(wallet.address)!;
  const state = useStore(repo.state);
  const sockState = useStoreSelector(session.socket.status, (s) => s.state);
  const sub = useStoreSelector(session.socket.status, (s) => s.subs[wallet.address]);
  const conn = useConnectivity();
  const rule = useStoreSelector(session.alerts.state, (s) => s.rules[wallet.address]);
  const now = useNow();

  // While mounted: retain more data, and make sure history beyond the snapshot loads.
  useEffect(() => {
    const release = repo.addViewer();
    repo.ensureHistory();
    return release;
  }, [repo]);

  const filters = useFeedFilters(session.filters, wallet, state.fills);

  const status = walletStatus({ state: sockState }, sub, conn, state);
  const summary = ruleSummary(rule, 'Get notified about large trades');
  return {
    state,
    filtered: filters.filtered,
    status,
    lastTrade: lastTradeText(state.fills[0], now),
    freshness: dataFreshness(state.cachedAt, conn, now),
    syncDetail: state.syncDetail ? { text: state.syncDetail, isError: state.sync === 'error' } : null,
    historyBanner: state.history === 'error' && state.fills.length > 0 ? `History failed to load: ${state.historyError}` : null,
    rule: { ...summary, action: rule ? 'Edit' : 'Set alert' },
    countText: loadedCountText(state, filters.filtered.length, filters.active),
    empty: presentFeedEmpty(state, filters.active, conn.online),
    footer: presentFeedFooter(state, conn.online),
    addressChunks: useMemo(() => addressChunks(wallet.address), [wallet.address]),
    filters: {
      suggestions: useStableSuggestions(wallet.address, state.fills, state.history === 'loaded'),
      coin: filters.coin,
      appliedCoin: filters.appliedCoin,
      side: filters.side,
      active: filters.active,
      setCoin: filters.setCoin,
      setSide: filters.setSide,
    },
    dayStart: new Date(now).setHours(0, 0, 0, 0),
    now,
    actions: useMemo(
      () => ({
        retryHistory: () => repo.retryHistory(),
        retrySync: () => repo.retrySync(),
        loadOlder: () => void repo.loadOlder(),
        openAlertRule: () => router.push(paths.walletAlert(wallet.address)),
      }),
      [paths, repo, router, wallet.address],
    ),
  };
}

/**
 * The wallet's most-traded symbols, held still once picked: live trades would otherwise reorder
 * the chips under the user's finger. They are picked from whatever is loaded first (the
 * snapshot or saved trades), then once more when the full history arrives, and never again.
 */
function useStableSuggestions(address: string, fills: readonly Fill[], historyLoaded: boolean): readonly string[] {
  const [held, setHeld] = useState(() => ({ address, fromHistory: historyLoaded, symbols: topSymbols(fills) }));
  const stale = held.address !== address || (held.symbols.length === 0 && fills.length > 0) || (historyLoaded && !held.fromHistory);
  // Adjusting state during render (not in an effect) avoids a frame with no or stale chips.
  if (stale) setHeld({ address, fromHistory: historyLoaded, symbols: topSymbols(fills) });
  return held.address === address ? held.symbols : [];
}

/**
 * Symbol/side filters, kept per wallet for the session (they survive navigation and resume).
 * Typing is deferred so the input stays responsive with thousands of rows; how long a change
 * takes to reach the screen is recorded for the diagnostics page.
 */
function useFeedFilters(store: Map<string, { coin: string; side: SideFilter }>, wallet: WalletConfig, fills: readonly Fill[]) {
  const [initial] = useState(() => store.get(wallet.address));
  const [coin, setCoinState] = useState(initial?.coin ?? '');
  const [side, setSideState] = useState<SideFilter>(initial?.side ?? 'all');
  const appliedCoin = useDeferredValue(coin);
  useEffect(() => {
    store.set(wallet.address, { coin, side });
  }, [store, wallet.address, coin, side]);

  const filtered = useMemo(() => filterFills(fills, appliedCoin, side), [fills, appliedCoin, side]);

  const changedAt = useRef<number | null>(null);
  const setCoin = useCallback((t: string) => {
    changedAt.current ??= perfNow();
    setCoinState(t);
  }, []);
  const setSide = useCallback(
    (s: SideFilter) => {
      if (s === side) return;
      changedAt.current ??= perfNow();
      setSideState(s);
    },
    [side],
  );
  useEffect(() => {
    const t0 = changedAt.current;
    if (t0 === null || appliedCoin !== coin) return;
    changedAt.current = null;
    const commitMs = perfNow() - t0;
    const shown = filtered.length;
    const total = fills.length;
    const label = wallet.label;
    const filter = `"${appliedCoin.trim().toUpperCase()}" · ${side === 'all' ? 'all sides' : sideLabel(side)}`;
    requestAnimationFrame(() => recordFilterPerf({ label, filter, commitMs, paintedMs: perfNow() - t0, shown, total }));
  }, [filtered, appliedCoin, coin, side, fills.length, wallet.label]);

  return { coin, side, appliedCoin, setCoin, setSide, filtered, active: appliedCoin.trim() !== '' || side !== 'all' };
}
