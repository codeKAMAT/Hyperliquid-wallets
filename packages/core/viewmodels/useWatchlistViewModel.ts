import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { type AlertRule, unreadCount } from '../data/repositories/alertRepository';
import type { WalletState } from '../data/repositories/walletRepository';
import { CONFIG_WARNINGS, WalletConfig, shortAddress } from '../domain/config';
import { usePaths } from '../navigation/paths';
import { markWalletTap } from '../shared/perf';
import { shallowEqual, useNow, useStore, useStoreSelector } from '../state/hooks';
import { useSession } from '../state/SessionProvider';
import { StatusView, dataFreshness, walletStatus } from './connectionStatus';
import {
  CardTradeView,
  FLOW_BARS,
  FlowView,
  OverviewSummaryView,
  RuleSummary,
  presentCardTrade,
  presentFlow,
  presentOverviewSummary,
  ruleChip,
  ruleSummary,
} from './presenters';
import { useConnectivity } from './useConnectionViewModel';

export interface WatchlistViewModel {
  readonly profileName: string;
  readonly wallets: readonly WalletConfig[];
  readonly unread: number;
  readonly configWarnings: readonly string[];
  readonly openWallet: (address: string) => void;
  readonly openAlertRule: (address: string) => void;
  readonly openAlerts: () => void;
  readonly openAccount: () => void;
}

export function useWatchlistViewModel(): WatchlistViewModel {
  const session = useSession();
  const router = useRouter();
  const paths = usePaths();
  const unread = useStoreSelector(session.alerts.state, unreadCount);
  const openWallet = useCallback(
    (address: string) => {
      markWalletTap(address);
      router.push(paths.wallet(address));
    },
    [paths, router],
  );
  const openAlertRule = useCallback((address: string) => router.push(paths.walletAlert(address)), [paths, router]);
  const openAlerts = useCallback(() => router.push(paths.alerts), [paths, router]);
  const openAccount = useCallback(() => router.push(paths.account), [paths, router]);
  return {
    profileName: session.profile.name,
    wallets: session.wallets,
    unread,
    configWarnings: CONFIG_WARNINGS,
    openWallet,
    openAlertRule,
    openAlerts,
    openAccount,
  };
}

export interface OverviewRuleRow {
  readonly wallet: WalletConfig;
  readonly shortAddress: string;
  readonly rule: AlertRule | undefined;
  readonly summary: RuleSummary;
  readonly chip: { readonly text: string; readonly on: boolean } | null;
}

export interface OverviewSummaryState {
  readonly summary: OverviewSummaryView;
  readonly rules: readonly OverviewRuleRow[];
}

/** Aggregate metrics across all configured wallets for the desktop Overview command bar & rule list. */
export function useOverviewSummaryViewModel(): OverviewSummaryState {
  const session = useSession();
  const sock = useStore(session.socket.status);
  const alerts = useStore(session.alerts.state);
  const conn = useConnectivity();
  const now = useNow();
  const [repoTick, setRepoTick] = useState(0);

  useEffect(() => {
    const unsubs = [...session.repositories.values()].map((r) => r.state.subscribe(() => setRepoTick((n) => n + 1)));
    return () => unsubs.forEach((u) => u());
  }, [session]);

  return useMemo(() => {
    void repoTick;
    const inputs = session.wallets.map((w) => {
      const repoState = session.repositories.get(w.address)?.state.get();
      const status = repoState
        ? walletStatus({ state: sock.state }, sock.subs[w.address], conn, repoState)
        : { tone: 'idle' as const, label: 'Connecting' };
      return {
        wallet: w,
        latestFills: repoState?.fills.slice(0, FLOW_BARS) ?? EMPTY,
        live: status.tone === 'ok',
        rule: alerts.rules[w.address],
      };
    });
    const rules: OverviewRuleRow[] = session.wallets.map((w) => {
      const rule = alerts.rules[w.address];
      return {
        wallet: w,
        shortAddress: shortAddress(w.address),
        rule,
        summary: ruleSummary(rule, 'No alert rule'),
        chip: ruleChip(rule),
      };
    });
    return { summary: presentOverviewSummary(inputs, now), rules };
  }, [session, sock, alerts.rules, conn, now, repoTick]);
}

export interface WalletCardViewModel {
  readonly label: string;
  readonly shortAddress: string;
  readonly status: StatusView;
  /** Shown as text only when it's worth reading (anything but a healthy live stream). */
  readonly statusNote: string | null;
  readonly trade: CardTradeView;
  readonly flow: FlowView;
  readonly ruleChip: { readonly text: string; readonly on: boolean } | null;
  /** "Saved trades from 14:02. Updating…" when the row isn't showing live data. */
  readonly freshness: string | null;
  readonly accessibilityLabel: string;
}

type CardSlice = Pick<WalletState, 'fills' | 'sync' | 'gaps' | 'emptyReason' | 'snapshotSeen' | 'history' | 'cachedAt'>;

/** One watchlist row. Subscribes only to this wallet's slice, so other wallets' fills don't re-render it. */
export function useWalletCardViewModel(wallet: WalletConfig): WalletCardViewModel {
  const session = useSession();
  const repo = session.repository(wallet.address)!;
  const w = useStoreSelector(
    repo.state,
    (s): CardSlice => ({
      // The newest prints feed the flow strip. Older pages loading at the bottom don't change
      // them, and the equality check below keeps the row from re-rendering for those.
      fills: s.fills.length ? s.fills.slice(0, FLOW_BARS) : EMPTY,
      sync: s.sync,
      gaps: s.gaps,
      emptyReason: s.emptyReason,
      snapshotSeen: s.snapshotSeen,
      history: s.history,
      cachedAt: s.cachedAt,
    }),
    cardSliceEqual,
  );
  const sockState = useStoreSelector(session.socket.status, (s) => s.state);
  const sub = useStoreSelector(session.socket.status, (s) => s.subs[wallet.address]);
  const conn = useConnectivity();
  const rule = useStoreSelector(session.alerts.state, (s) => s.rules[wallet.address]);
  const now = useNow();
  const status = walletStatus({ state: sockState }, sub, conn, w);
  const flow = useMemo(() => presentFlow(w.fills), [w.fills]);
  const trade = presentCardTrade(w, conn.online, now);
  const ruleText = ruleSummary(rule);
  return {
    label: wallet.label,
    shortAddress: shortAddress(wallet.address),
    status,
    // Connection-wide problems are explained once by the banner; the row only notes its own.
    statusNote: status.tone === 'ok' || sockState !== 'open' || !conn.online || conn.paused ? null : status.label,
    trade,
    flow,
    ruleChip: ruleChip(rule),
    freshness: dataFreshness(w.cachedAt, conn, now),
    accessibilityLabel:
      `${wallet.label}, ${status.label}` +
      // The chip is abbreviated ("Alert ≥ $50K"); screen readers get the full rule.
      (ruleText.kind !== 'none' ? `. ${ruleText.text}` : '') +
      (trade.kind === 'trade' ? `. Latest trade: ${trade.sideWord} ${trade.coin} ${trade.notional}, ${trade.ago}` : `. ${trade.text}`),
  };
}

const EMPTY: readonly never[] = [];

function cardSliceEqual(a: CardSlice, b: CardSlice): boolean {
  const { fills: fa, ...ra } = a;
  const { fills: fb, ...rb } = b;
  return fa.length === fb.length && fa[0] === fb[0] && fa[fa.length - 1] === fb[fb.length - 1] && shallowEqual(ra, rb);
}
