import type { WalletConfig } from '@wallet-monitor/core/domain/config';
import { useAccountViewModel } from '@wallet-monitor/core/viewmodels/useAccountViewModel';
import { useWalletCardViewModel, useWatchlistViewModel } from '@wallet-monitor/core/viewmodels/useWatchlistViewModel';
import { BRAND_MARK } from '@wallet-monitor/ui/brand';
import { CountBadge, FlowStrip, Icon, IconButton, type IconName, Monogram, SideTag } from '@wallet-monitor/ui/components';
import { ChangeFlash } from '@wallet-monitor/ui/motion';
import { makeStyles, useAppearance, useTheme } from '@wallet-monitor/ui/ThemeProvider';
import { font, radius, sideTint, space } from '@wallet-monitor/ui/theme';
import { usePathname, useRouter } from 'expo-router';
import React, { memo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ariaCurrent } from './a11y';
import { selectedAddress } from './pageInfo';

const SIDEBAR_WIDTH = 288;

/** Brand, primary navigation, the live watchlist and the profile/theme/sign-out footer. */
export function Sidebar() {
  const t = useTheme();
  const styles = useStyles();
  const vm = useWatchlistViewModel();
  const account = useAccountViewModel();
  const appearance = useAppearance();
  const router = useRouter();
  const pathname = usePathname();
  const selected = selectedAddress(pathname);
  const nextScheme = t.scheme === 'dark' ? 'light' : 'dark';

  return (
    <View style={styles.sidebar} accessibilityRole="navigation" accessibilityLabel="Sidebar">
      <Pressable onPress={() => router.navigate('/')} style={styles.brand} accessibilityRole="link" accessibilityLabel="Overview">
        <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <FlowStrip flow={BRAND_MARK} height={22} bar={4} gap={2} />
        </View>
        <Text style={styles.brandText}>
          Wallets, <Text style={t.type.headingItalic}>live.</Text>
        </Text>
      </Pressable>

      <View style={styles.nav}>
        <NavItem icon="overview" label="Overview" active={pathname === '/'} onPress={() => router.navigate('/')} />
        <NavItem
          icon="bell"
          label="Alerts"
          accessibilityLabel={`Alerts, ${vm.unread} unread`}
          active={pathname === '/alerts'}
          count={vm.unread}
          onPress={() => router.navigate('/alerts')}
        />
        <NavItem icon="account" label="Account" active={pathname === '/account'} onPress={() => router.navigate('/account')} />
      </View>

      <View style={styles.sectionHeader}>
        <Text style={t.type.section}>Watchlist · {vm.wallets.length}</Text>
      </View>
      <ScrollView style={styles.walletList} contentContainerStyle={styles.walletListContent}>
        {vm.wallets.map((w) => (
          <SidebarWallet key={w.address} wallet={w} selected={selected === w.address} onOpen={vm.openWallet} />
        ))}
      </ScrollView>

      <View style={styles.footerWrap}>
        <View style={styles.sidebarFooter}>
          <Monogram label={vm.profileName} size={32} />
          <View style={styles.footerText}>
            <Text style={styles.footerName} numberOfLines={1}>
              {vm.profileName}
            </Text>
            <Text style={t.type.small}>Local demo profile</Text>
          </View>
          <IconButton
            icon={nextScheme === 'dark' ? 'moon' : 'sun'}
            label={`Switch to ${nextScheme} theme`}
            onPress={() => appearance.setPreference(nextScheme)}
          />
          <IconButton icon="logout" label="Sign out" onPress={account.signOut} />
        </View>
      </View>
    </View>
  );
}

function NavItem({
  icon,
  label,
  active,
  count,
  onPress,
  accessibilityLabel,
}: {
  icon: IconName;
  label: string;
  active: boolean;
  count?: number;
  onPress: () => void;
  accessibilityLabel?: string;
}) {
  const t = useTheme();
  const styles = useStyles();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="link"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected: active }}
      {...ariaCurrent(active)}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        styles.navItem,
        (hovered || pressed) && styles.navItemHover,
        active && styles.navItemActive,
      ]}
    >
      {active ? <View style={styles.navAccent} /> : null}
      <Icon name={icon} size={19} color={active ? t.palette.fg : t.palette.muted} />
      <Text style={[styles.navLabel, active && styles.navLabelActive]}>{label}</Text>
      {count ? <CountBadge count={count} /> : null}
    </Pressable>
  );
}

const SidebarWallet = memo(function SidebarWallet({
  wallet,
  selected,
  onOpen,
}: {
  wallet: WalletConfig;
  selected: boolean;
  onOpen: (address: string) => void;
}) {
  const t = useTheme();
  const styles = useStyles();
  const vm = useWalletCardViewModel(wallet);
  const trade = vm.trade;
  return (
    <Pressable
      onPress={() => onOpen(wallet.address)}
      accessibilityRole="link"
      accessibilityLabel={vm.accessibilityLabel}
      accessibilityState={{ selected }}
      {...ariaCurrent(selected)}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        styles.wallet,
        (hovered || pressed) && styles.walletHover,
        selected && styles.walletSelected,
      ]}
    >
      <ChangeFlash trigger={trade.kind === 'trade' ? trade.id : null} color={trade.kind === 'trade' ? sideTint(t.palette, trade.side) : 'transparent'} />
      {selected ? <View style={styles.walletAccent} /> : null}
      <Monogram label={vm.label} size={32} status={vm.status} />
      <View style={styles.walletMain}>
        <View style={styles.walletTitleLine}>
          <Text style={styles.walletLabel} numberOfLines={1}>
            {vm.label}
          </Text>
          {vm.ruleChip?.on ? <View style={styles.ruleDot} /> : null}
        </View>
        <Text style={styles.walletAddress} numberOfLines={1}>
          {vm.shortAddress}
        </Text>
      </View>
      {trade.kind === 'trade' ? (
        <View style={styles.walletTrade}>
          <Text style={styles.walletValue} numberOfLines={1}>
            {trade.notional}
          </Text>
          <View style={styles.walletSide}>
            <SideTag side={trade.side} />
          </View>
        </View>
      ) : (
        <Text style={[t.type.small, styles.walletIdle]} numberOfLines={2}>
          {trade.text}
        </Text>
      )}
    </Pressable>
  );
});

const useStyles = makeStyles((t) => {
  const p = t.palette;
  return {
    sidebar: {
      width: SIDEBAR_WIDTH,
      backgroundColor: p.surface,
      borderRightWidth: StyleSheet.hairlineWidth,
      borderRightColor: p.border,
      paddingTop: space.md,
    },
    brand: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      paddingHorizontal: space.lg + 4,
      height: 52,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: p.line,
    },
    brandText: { fontFamily: font.serif, fontSize: 21, lineHeight: 26, fontWeight: '400', color: p.fg },
    nav: { paddingHorizontal: space.sm, paddingTop: space.md, gap: 3 },
    navItem: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      height: 40,
      paddingHorizontal: space.md,
      borderRadius: radius.md,
      overflow: 'hidden',
    },
    navItemHover: { backgroundColor: p.board },
    navItemActive: { backgroundColor: p.raised },
    navAccent: { position: 'absolute', left: 0, top: 10, bottom: 10, width: 3, borderRadius: 2, backgroundColor: p.mocha },
    navLabel: { flex: 1, fontFamily: font.sans, fontSize: 14, fontWeight: '500', color: p.fg2 },
    navLabelActive: { color: p.fg, fontWeight: '600' },
    sectionHeader: {
      paddingHorizontal: space.lg + 4,
      paddingTop: space.lg,
      paddingBottom: space.sm,
      marginTop: space.sm,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: p.line,
    },
    walletList: { flex: 1 },
    walletListContent: { paddingHorizontal: space.sm, paddingBottom: space.md, gap: 3 },
    wallet: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      minHeight: 58,
      paddingHorizontal: space.md,
      paddingVertical: space.sm,
      borderRadius: radius.md,
      overflow: 'hidden',
    },
    walletHover: { backgroundColor: p.board },
    walletSelected: { backgroundColor: p.raised },
    walletAccent: { position: 'absolute', left: 0, top: 12, bottom: 12, width: 3, borderRadius: 2, backgroundColor: p.mocha },
    walletMain: { flex: 1, minWidth: 0, gap: 1 },
    walletTitleLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    walletLabel: { fontFamily: font.sans, fontSize: 14, lineHeight: 19, fontWeight: '600', color: p.fg, flexShrink: 1 },
    ruleDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: p.mocha },
    walletAddress: { fontFamily: font.mono, fontSize: 11.5, lineHeight: 16, color: p.faint, fontVariant: ['tabular-nums'] },
    walletTrade: { alignItems: 'flex-end', gap: 4 },
    walletValue: { fontFamily: font.mono, fontSize: 13, lineHeight: 17, fontWeight: '500', color: p.fg, fontVariant: ['tabular-nums'] },
    walletSide: { transform: [{ scale: 0.88 }], marginRight: -2 },
    walletIdle: { maxWidth: 104, textAlign: 'right' },
    footerWrap: { padding: space.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: p.line },
    sidebarFooter: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.xs,
      paddingLeft: space.md,
      paddingRight: space.xs,
      paddingVertical: space.sm,
      borderRadius: radius.md,
      backgroundColor: p.board,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
    },
    footerText: { flex: 1, minWidth: 0, marginLeft: 4 },
    footerName: { fontFamily: font.sans, fontSize: 13, lineHeight: 18, fontWeight: '600', color: p.fg },
  };
});
