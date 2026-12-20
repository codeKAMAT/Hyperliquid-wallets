import { PROFILES } from '@wallet-monitor/core/data/profiles';
import { globalLimiter } from '@wallet-monitor/core/data/remote/rateLimiter';
import type { WalletConfig } from '@wallet-monitor/core/domain/config';
import { usePaths } from '@wallet-monitor/core/navigation/paths';
import { findPlan } from '@wallet-monitor/core/saas/demo';
import { unreadNotifications, useWorkspace } from '@wallet-monitor/core/saas/workspace';
import { formatAgo } from '@wallet-monitor/core/shared/format';
import { useNow, useStore } from '@wallet-monitor/core/state/hooks';
import { useAuth, useSession } from '@wallet-monitor/core/state/SessionProvider';
import { useAccountViewModel } from '@wallet-monitor/core/viewmodels/useAccountViewModel';
import { useConnectionViewModel } from '@wallet-monitor/core/viewmodels/useConnectionViewModel';
import { useWalletCardViewModel, useWatchlistViewModel } from '@wallet-monitor/core/viewmodels/useWatchlistViewModel';
import { ConnectionBanner, CountBadge, Icon, StatusDot } from '@wallet-monitor/ui/components';
import { Avatar, Badge, Kbd } from '@wallet-monitor/ui/ds/Badge';
import { Button } from '@wallet-monitor/ui/ds/Button';
import { Meter } from '@wallet-monitor/ui/ds/Feedback';
import { LogoMark } from '@wallet-monitor/ui/ds/Logo';
import { Dialog, Menu } from '@wallet-monitor/ui/ds/Overlay';
import { Card, KeyValue } from '@wallet-monitor/ui/ds/Surface';
import { useWalletName } from '@wallet-monitor/ui/pages/parts';
import { SignalWave, enter } from '@wallet-monitor/ui/motion';
import { ContentWidthSubtract, useWindowBreakpoint } from '@wallet-monitor/ui/responsive';
import { makeStyles, useAppearance, useTheme } from '@wallet-monitor/ui/ThemeProvider';
import { font, radius, space } from '@wallet-monitor/ui/theme';
import { LinkIntent, PressableLink } from '@wallet-monitor/ui/ds/PressableLink';
import { VisuallyHidden } from '@wallet-monitor/ui/ds/VisuallyHidden';
import { PageErrorBoundary } from '@wallet-monitor/ui/pages/ErrorViews';
import { PaperEngineHost } from '@wallet-monitor/ui/pages/trade/PaperEngineHost';
import { type Href, usePathname, useRouter } from 'expo-router';
import React, { memo, useCallback, useEffect, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { CommandPalette } from './CommandPalette';
import { NAV, type NavItem, isActive } from './nav';
import { prefetchRoute, prefetchWhenIdle } from './prefetch';
import { RoutePlaceholder } from './RoutePlaceholder';

type PressState = { pressed: boolean; hovered?: boolean; focused?: boolean };

const SIDEBAR_W = 264;

/**
 * The signed-in web frame: a fixed sidebar on wide windows, a top bar with a slide-over menu on
 * narrow ones, and ⌘K / Ctrl+K for the command palette from anywhere.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const t = useTheme();
  const styles = useStyles();
  const { atLeast } = useWindowBreakpoint();
  const wide = atLeast('lg');
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [telemetryOpen, setTelemetryOpen] = useState(false);
  const pathname = usePathname();
  const paths = usePaths();
  // The drawer belongs to the page it was opened on, so navigating closes it without an effect.
  const [drawerAt, setDrawerAt] = useState<string | null>(null);
  const drawer = drawerAt === pathname;
  const setDrawer = (v: boolean) => setDrawerAt(v ? pathname : null);
  const connection = useConnectionViewModel();

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  // Load the sidebar's destinations in the background once the first page has settled.
  useEffect(() => prefetchWhenIdle(NAV.flatMap((section) => section.items.map((item) => item.path))), []);
  // Any in-app link warms its page on hover or focus.
  const onLinkIntent = useCallback(
    (href: string) => {
      const inApp = paths.strip(href.split(/[?#]/)[0]);
      if (inApp) prefetchRoute(inApp);
    },
    [paths],
  );

  const mainBody = (
    <View style={{ flex: 1, minWidth: 0 }}>
      <RoutePlaceholder key={pathname} />
      <PageErrorBoundary resetKey={pathname} homeHref={paths.home}>
        {children}
      </PageErrorBoundary>
    </View>
  );

  return (
    <LinkIntent.Provider value={onLinkIntent}>
    <View style={[t.common.screen, styles.frame]}>
      {wide ? <Sidebar onOpenTelemetry={() => setTelemetryOpen(true)} /> : null}
      <View style={styles.main}>
        <TopBar onSearch={() => setPaletteOpen(true)} onOpenTelemetry={() => setTelemetryOpen(true)} onMenu={wide ? undefined : () => setDrawer(true)} />
        <ConnectionBanner banner={connection.banner} onRetry={connection.retryNow} />
        {wide ? <ContentWidthSubtract subtract={SIDEBAR_W}>{mainBody}</ContentWidthSubtract> : mainBody}
      </View>
      {!wide ? (
        <Modal visible={drawer} transparent animationType="fade" onRequestClose={() => setDrawer(false)}>
          <View style={styles.drawerBackdrop}>
            <Pressable style={StyleSheet.absoluteFill} onPress={() => setDrawer(false)} accessibilityLabel="Close menu" />
            <View style={[styles.drawer, enter.slideIn]}>
              <Sidebar onClose={() => setDrawer(false)} onOpenTelemetry={() => (setDrawer(false), setTelemetryOpen(true))} />
            </View>
          </View>
        </Modal>
      ) : null}
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
      <PaperEngineHost />
      <TelemetryDialog open={telemetryOpen} onClose={() => setTelemetryOpen(false)} />
    </View>
    </LinkIntent.Provider>
  );
}

function Sidebar({ onClose, onOpenTelemetry }: { onClose?: () => void; onOpenTelemetry: () => void }) {
  const t = useTheme();
  const styles = useStyles();
  const paths = usePaths();
  const router = useRouter();
  const pathname = usePathname();
  const appPath = paths.strip(pathname);
  const vm = useWatchlistViewModel();
  const session = useSession();
  const sock = useStore(session.socket.status);
  const { auth, signIn, signOut } = useAuth();
  const { state } = useWorkspace();
  const notifications = unreadNotifications(state);
  const plan = findPlan(state.workspace.plan);
  const counts = { alerts: vm.unread, notifications };
  const liveCount = Object.values(sock.subs).filter((s) => s === 'live').length;
  const activeProfileId = auth.status === 'signedIn' ? auth.session.profile.id : 'demo-a';
  const go = (p: string) => {
    onClose?.();
    router.push(paths.to(p) as Href);
  };

  return (
    <View style={styles.sidebar} accessibilityRole="navigation" accessibilityLabel="Main">
      <View style={styles.brandRow}>
        <Menu
          width={248}
          align="left"
          trigger={(open) => (
            <Pressable onPress={open} accessibilityRole="button" style={({ hovered }: PressState) => [styles.workspace, hovered && { backgroundColor: t.palette.board }]}>
              <LogoMark size={28} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.wsName} numberOfLines={1}>
                  {state.workspace.name}
                </Text>
                <Text style={t.type.small} numberOfLines={1}>
                  {plan.name} plan
                </Text>
              </View>
              <VisuallyHidden>, workspace menu</VisuallyHidden>
              <Icon name="chevronDown" size={16} color={t.palette.muted} />
            </Pressable>
          )}
          items={[
            ...PROFILES.map((p) => ({
              label: p.id === activeProfileId ? `✓ ${p.name}` : `Switch to ${p.name}`,
              icon: 'person' as const,
              onPress: () => {
                if (p.id !== activeProfileId) void signIn(p.id);
              },
            })),
            'divider',
            { label: 'Workspace settings', icon: 'settings', onPress: () => go('/settings/workspace') },
            { label: 'Setup wizard', icon: 'sparkle', onPress: () => router.push('/onboarding' as Href) },
            { label: 'Plans & billing', icon: 'card', onPress: () => go('/settings/plans') },
            'divider',
            { label: 'Sign out', icon: 'logout', danger: true, onPress: () => signOut('signout') },
          ]}
        />
        {onClose ? (
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close menu" hitSlop={8}>
            <Icon name="close" size={20} color={t.palette.muted} />
          </Pressable>
        ) : null}
      </View>

      <ScrollView style={styles.navScroll} contentContainerStyle={{ paddingBottom: space.md }}>
        {NAV.map((section) => (
          <View key={section.title} style={styles.section}>
            <Text style={styles.sectionTitle}>{section.title}</Text>
            {section.items.map((item) => (
              <NavLink key={item.path} item={item} active={isActive(item, appPath)} count={item.badge ? counts[item.badge] : 0} />
            ))}
          </View>
        ))}

        <View style={styles.section}>
          <View style={styles.sectionHead}>
            <Text style={styles.sectionTitle}>Live wallets</Text>
            <Badge label={`${liveCount}/${vm.wallets.length}`} tone={liveCount === vm.wallets.length ? 'up' : 'brand'} />
          </View>
          {vm.wallets.map((w) => (
            <LiveWallet key={w.address} wallet={w} active={appPath === `/wallets/${w.address}`} />
          ))}
        </View>
      </ScrollView>

      {/* One quiet row, not a card: the nav above keeps the height (Workspace stays on screen at
          900px), and the topbar's Live pill already opens the same telemetry. */}
      <Pressable
        onPress={onOpenTelemetry}
        accessibilityRole="button"
        style={({ hovered, focused }: PressState) => [styles.health, hovered && { backgroundColor: t.palette.board }, focused && styles.focus]}
      >
        <StatusDot tone={sock.state === 'open' ? 'ok' : 'warn'} label={sock.state === 'open' ? 'Live' : 'Connecting'} size={7} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.healthTitle} numberOfLines={1}>
            Stream health
          </Text>
          <Text style={t.type.small} numberOfLines={1}>
            {sock.state === 'open' ? `${liveCount}/${vm.wallets.length} feeds · ${globalLimiter.snapshot().remaining} REST weight` : 'Connecting…'}
          </Text>
        </View>
        {/* The visible text is the button's name (WCAG 2.5.3); this only adds what it does. */}
        <VisuallyHidden>, inspect telemetry</VisuallyHidden>
        <SignalWave color={sock.state === 'open' ? t.palette.up : t.palette.gold} height={13} active={sock.state === 'open'} />
      </Pressable>
    </View>
  );
}

function NavLink({ item, active, count }: { item: NavItem; active: boolean; count: number }) {
  const t = useTheme();
  const styles = useStyles();
  const paths = usePaths();
  return (
    <PressableLink href={paths.to(item.path) as Href}
        accessibilityRole="link"
        accessibilityState={{ selected: active }}
        aria-current={active ? 'page' : undefined}
        style={({ hovered, focused }: PressState) => [styles.navItem, active && styles.navItemActive, hovered && !active && { backgroundColor: t.palette.board }, focused && styles.focus]}
      >
        {active ? <View aria-hidden style={[styles.navAccent, { backgroundColor: t.palette.brand }]} /> : null}
        <Icon name={item.icon} size={18} color={active ? t.palette.accentText : t.palette.muted} />
        <Text style={[styles.navText, active && { color: t.palette.fg, fontWeight: '600' }]}>{item.label}</Text>
        {count ? <CountBadge count={count} /> : null}
        {count ? <VisuallyHidden> unread</VisuallyHidden> : null}
      </PressableLink>
  );
}

const LiveWallet = memo(function LiveWallet({ wallet, active }: { wallet: WalletConfig; active: boolean }) {
  const t = useTheme();
  const styles = useStyles();
  const paths = usePaths();
  const vm = useWalletCardViewModel(wallet);
  const label = useWalletName(wallet.address);
  return (
    <PressableLink href={paths.wallet(wallet.address) as Href}
        accessibilityRole="link"
        style={({ hovered, focused }: PressState) => [styles.navItem, active && styles.navItemActive, hovered && !active && { backgroundColor: t.palette.board }, focused && styles.focus]}
      >
        {/* Spoken as "Trader 1, Live. Latest trade: Sell BTC $24.89, just now": the visible name
            first, then the status and trade the dot and ticker show, as hidden text. */}
        <View aria-hidden>
          <StatusDot tone={vm.status.tone} label={vm.status.label} size={7} />
        </View>
        <Text style={[styles.navText, active && { color: t.palette.fg }]} numberOfLines={1}>
          {label}
        </Text>
        <VisuallyHidden>{`, ${vm.status.label}. ${vm.trade.kind === 'trade' ? `Latest trade: ${vm.trade.sideWord} ${vm.trade.coin} ${vm.trade.notional}, ${vm.trade.ago}` : vm.trade.text}`}</VisuallyHidden>
        <Text aria-hidden style={[t.type.figureMeta, vm.trade.kind === 'trade' && { color: vm.trade.side === 'B' ? t.palette.upText : t.palette.downText }]} numberOfLines={1}>
          {vm.trade.kind === 'trade' ? vm.trade.coin : '—'}
        </Text>
      </PressableLink>
  );
});

function TopBar({ onSearch, onOpenTelemetry, onMenu }: { onSearch: () => void; onOpenTelemetry: () => void; onMenu?: () => void }) {
  const t = useTheme();
  const styles = useStyles();
  const paths = usePaths();
  const router = useRouter();
  const { state } = useWorkspace();
  const account = useAccountViewModel();
  const appearance = useAppearance();
  const session = useSession();
  const sock = useStore(session.socket.status);
  const notifications = unreadNotifications(state);
  const { atLeast } = useWindowBreakpoint();
  const live = sock.state === 'open';
  const go = (p: string) => router.push(paths.to(p) as Href);

  return (
    <View style={styles.topbar}>
      {onMenu ? (
        <>
          <Pressable onPress={onMenu} accessibilityRole="button" accessibilityLabel="Open menu" hitSlop={8} style={styles.iconBtn}>
            <Icon name="menu" size={22} color={t.palette.fg} />
          </Pressable>
          <LogoMark size={24} />
        </>
      ) : null}
      <Pressable
        onPress={onSearch}
        accessibilityRole="search"
        accessibilityLabel="Search wallets, markets and pages"
        style={({ hovered }: PressState) => [styles.search, atLeast('md') ? { flex: 1 } : { width: 40, paddingHorizontal: 0, justifyContent: 'center' }, hovered && { borderColor: t.palette.faint }]}
      >
        <Icon name="search" size={17} color={t.palette.muted} />
        {atLeast('md') ? (
          <>
            <Text style={[t.type.meta, { flex: 1 }]} numberOfLines={1}>
              Search wallets, markets, pages…
            </Text>
            <Kbd>⌘K</Kbd>
          </>
        ) : null}
      </Pressable>
      <View style={{ flex: 1 }} />
      {atLeast('sm') ? (
        <Pressable
          onPress={onOpenTelemetry}
          accessibilityRole="button"
          style={({ hovered }: PressState) => [
            styles.livePill,
            { backgroundColor: live ? t.tone.ok.bg : t.tone.warn.bg, opacity: hovered ? 0.85 : 1 },
          ]}
        >
          <View aria-hidden style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <StatusDot tone={live ? 'ok' : 'warn'} label={live ? 'Live' : 'Reconnecting'} size={6} />
            <SignalWave color={live ? t.tone.ok.fg : t.tone.warn.fg} height={10} active={live} />
          </View>
          <Text style={[styles.liveText, { color: live ? t.tone.ok.fg : t.tone.warn.fg }]}>{live ? 'Live' : 'Reconnecting'}</Text>
          <VisuallyHidden> stream telemetry</VisuallyHidden>
        </Pressable>
      ) : null}
      <Pressable
        onPress={() => appearance.setPreference(t.scheme === 'dark' ? 'light' : 'dark')}
        accessibilityRole="button"
        accessibilityLabel={`Switch to ${t.scheme === 'dark' ? 'light' : 'dark'} theme`}
        style={({ hovered }: PressState) => [styles.iconBtn, hovered && { backgroundColor: t.palette.board }]}
      >
        <Icon name={t.scheme === 'dark' ? 'sun' : 'moon'} size={19} color={t.palette.fg2} />
      </Pressable>
      <Pressable
        onPress={() => go('/notifications')}
        accessibilityRole="button"
        accessibilityLabel={`Notifications, ${notifications} unread`}
        style={({ hovered }: PressState) => [styles.iconBtn, hovered && { backgroundColor: t.palette.board }]}
      >
        <Icon name="bell" size={19} color={t.palette.fg2} />
        {notifications ? <View style={styles.dot} /> : null}
      </Pressable>
      <Menu
        width={252}
        trigger={(open) => (
          <Pressable onPress={open} accessibilityRole="button" style={styles.avatarBtn}>
            <Avatar name={state.user.name} size={30} />
            <VisuallyHidden>{`Account menu for ${state.user.name}`}</VisuallyHidden>
          </Pressable>
        )}
        items={[
          { label: state.user.name, description: state.user.email, icon: 'person', onPress: () => go('/settings/profile') },
          { label: 'Settings', icon: 'settings', onPress: () => go('/settings') },
          { label: 'Diagnostics', icon: 'pulse', onPress: () => go('/settings/diagnostics') },
          { label: 'Billing', icon: 'card', onPress: () => go('/settings/billing') },
          { label: 'Invite teammates', icon: 'team', onPress: () => go('/settings/team') },
          'divider',
          { label: 'Docs', icon: 'doc', onPress: () => router.push('/docs' as Href) },
          { label: 'What’s new', icon: 'sparkle', onPress: () => router.push('/changelog' as Href) },
          'divider',
          { label: 'Sign out', icon: 'logout', danger: true, onPress: account.signOut },
        ]}
      />
    </View>
  );
}

function TelemetryDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useTheme();
  const router = useRouter();
  const paths = usePaths();
  const now = useNow();
  const session = useSession();
  const sock = useStore(session.socket.status);
  const { state } = useWorkspace();
  const snap = globalLimiter.snapshot();
  const tel = session.socket.telemetry();
  const walletRows = session.wallets.map((w) => {
    const wsState = session.repositories.get(w.address)?.state.get();
    return {
      address: w.address,
      label: state.walletAliases[w.address.toLowerCase()] || w.label,
      sub: sock.subs[w.address] ?? 'pending',
      sync: wsState?.sync ?? 'waiting',
      fills: wsState?.fills.length ?? 0,
    };
  });

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Stream & API telemetry"
      description="Live WebSocket health, per-wallet sync state, and shared Hyperliquid REST rate-limit budget."
      width={540}
      footer={
        <>
          <Button label="Close" variant="ghost" onPress={onClose} />
          <Button
            label="Full diagnostics"
            variant="secondary"
            icon="pulse"
            onPress={() => {
              onClose();
              router.push(paths.to('/settings/diagnostics') as Href);
            }}
          />
        </>
      }
    >
      <Card title="WebSocket" subtitle="wss://api.hyperliquid.xyz/ws">
        <KeyValue label="State" value={sock.state} mono />
        <KeyValue label="Ping RTT" value={tel.rttMs !== null ? `${tel.rttMs} ms` : 'Measuring (30s heartbeat)'} mono />
        <KeyValue label="Frames received" value={tel.messagesReceived.toLocaleString()} mono />
        <KeyValue label="Last frame" value={tel.lastMessageAt ? formatAgo(tel.lastMessageAt, now) : 'Waiting'} mono />
        {sock.lastError ? <KeyValue label="Last error" value={sock.lastError} /> : null}
      </Card>
      <Card title="Shared REST rate limiter" subtitle="Hyperliquid enforces 1,200 weight/min/IP; Wake budgets 900 for headroom.">
        <Meter label="Weight used (60s sliding window)" used={snap.used} limit={snap.budget} hint={snap.cooldownRemainingMs > 0 ? `Cooling down for ${Math.ceil(snap.cooldownRemainingMs / 1000)}s` : `${snap.remaining} weight remaining`} />
      </Card>
      <Card title="Live wallet feeds" padded={false}>
        {walletRows.map((w, i) => (
          <View key={w.address} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 10, borderTopWidth: i ? StyleSheet.hairlineWidth : 0, borderTopColor: t.palette.line }}>
            <Text style={[t.type.label, { flex: 1, color: t.palette.fg }]} numberOfLines={1}>
              {w.label}
            </Text>
            <Text style={t.type.figureMeta}>{w.fills.toLocaleString()} fills</Text>
            <Badge label={w.sub} tone={w.sub === 'live' ? 'up' : w.sub === 'error' ? 'down' : 'warn'} dot />
            <Badge label={w.sync} tone={w.sync === 'synced' ? 'brand' : w.sync === 'gap' || w.sync === 'error' ? 'down' : 'neutral'} />
          </View>
        ))}
      </Card>
    </Dialog>
  );
}

const useStyles = makeStyles((t) => {
  const p = t.palette;
  return {
    frame: { flexDirection: 'row' },
    navScroll: { flex: 1, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: p.border },
    main: { flex: 1, minWidth: 0 },
    sidebar: { width: SIDEBAR_W, height: '100%', backgroundColor: t.scheme === 'dark' ? p.bg : p.surface, borderRightWidth: StyleSheet.hairlineWidth, borderRightColor: p.border },
    brandRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.md, paddingTop: space.lg, paddingBottom: space.sm },
    workspace: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 6, borderRadius: radius.md },
    wsName: { fontFamily: font.sans, fontSize: 14, fontWeight: '600', color: p.fg },
    section: { paddingHorizontal: space.md, paddingTop: space.md, gap: 1 },
    sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingRight: 8 },
    sectionTitle: { ...t.type.section, fontSize: 10.5, paddingHorizontal: 10, paddingBottom: 6 },
    navItem: { position: 'relative', flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 10, height: 32, borderRadius: 8 },
    navItemActive: { backgroundColor: p.accentTint },
    navAccent: { position: 'absolute', left: 0, top: 7, bottom: 7, width: 3, borderRadius: 2 },
    navText: { flex: 1, fontFamily: font.sans, fontSize: 14, color: p.fg2, fontWeight: '500' },
    focus: { outlineColor: p.brand, outlineWidth: 2, outlineStyle: 'solid', outlineOffset: -2 },
    health: { flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: space.md, marginVertical: space.sm, paddingHorizontal: 10, paddingVertical: space.sm, borderRadius: radius.md },
    healthTitle: { fontFamily: font.sans, fontSize: 13, fontWeight: '600', color: p.fg },
    topbar: {
      height: 60,
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.sm,
      paddingHorizontal: space.lg,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: p.border,
      backgroundColor: t.scheme === 'dark' ? `${p.bg}eb` : `${p.surface}eb`,
      ...(Platform.OS === 'web' ? ({ backdropFilter: 'blur(12px)' } as unknown as ViewStyle) : null),
    },
    search: {
      maxWidth: 440,
      height: 38,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: 12,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: p.border,
      backgroundColor: p.board,
    },
    livePill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, height: 28, borderRadius: radius.pill },
    liveText: { fontFamily: font.sans, fontSize: 12, fontWeight: '600' },
    iconBtn: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
    dot: { position: 'absolute', top: 8, right: 9, width: 8, height: 8, borderRadius: 4, backgroundColor: p.brand, borderWidth: 1.5, borderColor: p.bg },
    avatarBtn: { marginLeft: 4, borderRadius: 18 },
    drawerBackdrop: { flex: 1, backgroundColor: '#05070bb3', flexDirection: 'row' },
    drawer: { width: SIDEBAR_W + 24, maxWidth: '86%', height: '100%' },
  };
});
