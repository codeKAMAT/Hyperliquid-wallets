import type { WalletConfig } from '@wallet-monitor/core/domain/config';
import { usePaths } from '@wallet-monitor/core/navigation/paths';
import { findPlan } from '@wallet-monitor/core/saas/demo';
import { unreadNotifications, useWorkspace } from '@wallet-monitor/core/saas/workspace';
import { useStore } from '@wallet-monitor/core/state/hooks';
import { useSession } from '@wallet-monitor/core/state/SessionProvider';
import { useAccountViewModel } from '@wallet-monitor/core/viewmodels/useAccountViewModel';
import { useConnectionViewModel } from '@wallet-monitor/core/viewmodels/useConnectionViewModel';
import { useWalletCardViewModel, useWatchlistViewModel } from '@wallet-monitor/core/viewmodels/useWatchlistViewModel';
import { ConnectionBanner, CountBadge, Icon, StatusDot } from '@wallet-monitor/ui/components';
import { Avatar, Badge, Kbd } from '@wallet-monitor/ui/ds/Badge';
import { Button } from '@wallet-monitor/ui/ds/Button';
import { LogoMark } from '@wallet-monitor/ui/ds/Logo';
import { Menu } from '@wallet-monitor/ui/ds/Overlay';
import { useBreakpoint } from '@wallet-monitor/ui/responsive';
import { makeStyles, useAppearance, useTheme } from '@wallet-monitor/ui/ThemeProvider';
import { font, radius, space } from '@wallet-monitor/ui/theme';
import { PressableLink } from '@wallet-monitor/ui/ds/PressableLink';
import { VisuallyHidden } from '@wallet-monitor/ui/ds/VisuallyHidden';
import { PageErrorBoundary } from '@wallet-monitor/ui/pages/ErrorViews';
import { type Href, usePathname, useRouter } from 'expo-router';
import React, { memo, useEffect, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { CommandPalette } from './CommandPalette';
import { NAV, type NavItem, isActive } from './nav';

type PressState = { pressed: boolean; hovered?: boolean; focused?: boolean };

const SIDEBAR_W = 264;

/**
 * The signed-in web frame: a fixed sidebar on wide windows, a top bar with a slide-over menu on
 * narrow ones, and ⌘K / Ctrl+K for the command palette from anywhere.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const t = useTheme();
  const styles = useStyles();
  const { atLeast } = useBreakpoint();
  const wide = atLeast('lg');
  const [paletteOpen, setPaletteOpen] = useState(false);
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

  return (
    <View style={[t.common.screen, styles.frame]}>
      {wide ? <Sidebar /> : null}
      <View style={styles.main}>
        <TopBar onSearch={() => setPaletteOpen(true)} onMenu={wide ? undefined : () => setDrawer(true)} />
        <ConnectionBanner banner={connection.banner} onRetry={connection.retryNow} />
        <View style={{ flex: 1 }}>
          <PageErrorBoundary resetKey={pathname} homeHref={paths.home}>
            {children}
          </PageErrorBoundary>
        </View>
      </View>
      {!wide ? (
        <Modal visible={drawer} transparent animationType="fade" onRequestClose={() => setDrawer(false)}>
          <View style={styles.drawerBackdrop}>
            <Pressable style={StyleSheet.absoluteFill} onPress={() => setDrawer(false)} accessibilityLabel="Close menu" />
            <View style={styles.drawer}>
              <Sidebar onClose={() => setDrawer(false)} />
            </View>
          </View>
        </Modal>
      ) : null}
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </View>
  );
}

function Sidebar({ onClose }: { onClose?: () => void }) {
  const t = useTheme();
  const styles = useStyles();
  const paths = usePaths();
  const pathname = usePathname();
  const appPath = paths.strip(pathname);
  const vm = useWatchlistViewModel();
  const { state } = useWorkspace();
  const notifications = unreadNotifications(state);
  const plan = findPlan(state.workspace.plan);
  const counts = { alerts: vm.unread, notifications };

  return (
    <View style={styles.sidebar} accessibilityRole="navigation" accessibilityLabel="Main">
      <View style={styles.brandRow}>
        <PressableLink href={paths.home as Href} style={() => styles.workspace} accessibilityRole="link">
            <LogoMark size={28} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.wsName} numberOfLines={1}>
                {state.workspace.name}
              </Text>
              <Text style={t.type.small} numberOfLines={1}>
                {plan.name} plan
              </Text>
            </View>
          </PressableLink>
        {onClose ? (
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close menu" hitSlop={8}>
            <Icon name="close" size={20} color={t.palette.muted} />
          </Pressable>
        ) : null}
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: space.lg }}>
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
            <Badge label="WS" tone="brand" />
          </View>
          {vm.wallets.map((w) => (
            <LiveWallet key={w.address} wallet={w} active={appPath === `/wallets/${w.address}`} />
          ))}
        </View>
      </ScrollView>

      {state.workspace.plan !== 'enterprise' ? (
        <View style={styles.upsell}>
          <Text style={styles.upsellTitle}>{plan.id === 'team' ? 'Need SSO & unlimited history?' : 'Unlock team features'}</Text>
          <Text style={t.type.small}>{plan.id === 'team' ? 'Enterprise adds SAML SSO, SCIM and an SLA.' : 'Shared watchlists, roles and the audit log.'}</Text>
          <Button label={plan.id === 'team' ? 'Talk to sales' : 'Upgrade'} size="sm" variant="secondary" href={paths.to('/settings/plans') as Href} />
        </View>
      ) : null}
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
          {wallet.label}
        </Text>
        <VisuallyHidden>{`, ${vm.status.label}. ${vm.trade.kind === 'trade' ? `Latest trade: ${vm.trade.sideWord} ${vm.trade.coin} ${vm.trade.notional}, ${vm.trade.ago}` : vm.trade.text}`}</VisuallyHidden>
        <Text aria-hidden style={[t.type.figureMeta, vm.trade.kind === 'trade' && { color: vm.trade.side === 'B' ? t.palette.upText : t.palette.downText }]} numberOfLines={1}>
          {vm.trade.kind === 'trade' ? vm.trade.coin : '—'}
        </Text>
      </PressableLink>
  );
});

function TopBar({ onSearch, onMenu }: { onSearch: () => void; onMenu?: () => void }) {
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
  const { atLeast } = useBreakpoint();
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
        <View style={[styles.livePill, { backgroundColor: live ? t.tone.ok.bg : t.tone.warn.bg }]} accessible role="status" accessibilityLabel={live ? 'Live data connected' : 'Live data reconnecting'}>
          <StatusDot tone={live ? 'ok' : 'warn'} label={live ? 'Live' : 'Reconnecting'} size={6} />
          <Text style={[styles.liveText, { color: live ? t.tone.ok.fg : t.tone.warn.fg }]}>{live ? 'Live' : 'Reconnecting'}</Text>
        </View>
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
        width={240}
        trigger={(open) => (
          <Pressable onPress={open} accessibilityRole="button" style={styles.avatarBtn}>
            <Avatar name={state.user.name} size={30} />
            <VisuallyHidden>{`Account menu for ${state.user.name}`}</VisuallyHidden>
          </Pressable>
        )}
        items={[
          { label: state.user.name, hint: '', icon: 'person', onPress: () => go('/settings/profile') },
          { label: 'Settings', icon: 'settings', onPress: () => go('/settings') },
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

const useStyles = makeStyles((t) => {
  const p = t.palette;
  return {
    frame: { flexDirection: 'row' },
    main: { flex: 1, minWidth: 0 },
    sidebar: { width: SIDEBAR_W, height: '100%', backgroundColor: t.scheme === 'dark' ? p.bg : p.surface, borderRightWidth: StyleSheet.hairlineWidth, borderRightColor: p.border },
    brandRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.md, paddingTop: space.lg, paddingBottom: space.sm },
    workspace: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 6, borderRadius: radius.md },
    wsName: { fontFamily: font.sans, fontSize: 14, fontWeight: '600', color: p.fg },
    section: { paddingHorizontal: space.md, paddingTop: space.lg, gap: 1 },
    sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingRight: 8 },
    sectionTitle: { ...t.type.section, fontSize: 10.5, paddingHorizontal: 10, paddingBottom: 6 },
    navItem: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 10, height: 34, borderRadius: 8 },
    navItemActive: { backgroundColor: p.accentTint },
    navText: { flex: 1, fontFamily: font.sans, fontSize: 14, color: p.fg2, fontWeight: '500' },
    focus: { outlineColor: p.brand, outlineWidth: 2, outlineStyle: 'solid', outlineOffset: -2 },
    upsell: { margin: space.md, padding: space.lg, gap: 6, borderRadius: radius.lg, backgroundColor: p.board, borderWidth: StyleSheet.hairlineWidth, borderColor: p.border },
    upsellTitle: { fontFamily: font.sans, fontSize: 13, fontWeight: '600', color: p.fg },
    topbar: {
      height: 60,
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.sm,
      paddingHorizontal: space.lg,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: p.border,
      backgroundColor: t.scheme === 'dark' ? p.bg : p.surface,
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
