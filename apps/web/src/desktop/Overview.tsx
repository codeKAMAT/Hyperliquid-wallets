import type { WalletConfig } from '@wallet-monitor/core/domain/config';
import { useAlertsInboxViewModel } from '@wallet-monitor/core/viewmodels/useAlertsViewModel';
import { useConnectionViewModel } from '@wallet-monitor/core/viewmodels/useConnectionViewModel';
import { useWalletCardViewModel, useWatchlistViewModel } from '@wallet-monitor/core/viewmodels/useWatchlistViewModel';
import { Banner, Chevron, Chip, ConnectionBanner, Monogram, PressureBar, SideTag, StatusText } from '@wallet-monitor/ui/components';
import { makeStyles, useTheme } from '@wallet-monitor/ui/ThemeProvider';
import { ChangeFlash } from '@wallet-monitor/ui/motion';
import { font, radius, sideTint, space } from '@wallet-monitor/ui/theme';
import { useRouter } from 'expo-router';
import React, { memo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

/** Desktop home: every wallet in one table, plus the latest alerts. */
export function Overview() {
  const t = useTheme();
  const styles = useStyles();
  const vm = useWatchlistViewModel();
  const connection = useConnectionViewModel();

  return (
    <ScrollView style={t.common.screen} contentContainerStyle={styles.page}>
      <ConnectionBanner banner={connection.banner} onRetry={connection.retryNow} />
      {vm.configWarnings.map((w) => (
        <Banner key={w} tone="warn" text={w} />
      ))}

      <View style={styles.card}>
        <View style={styles.cardHead}>
          <Text style={styles.cardTitle}>Watchlist</Text>
          <Text style={t.type.small}>
            {vm.wallets.length} wallet{vm.wallets.length === 1 ? '' : 's'} · select one for its full trade history and alert
          </Text>
        </View>
        <View style={styles.tableHead} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Text style={[styles.th, styles.colWallet]}>Wallet</Text>
          <Text style={[styles.th, styles.colStatus]}>Status</Text>
          <Text style={[styles.th, styles.colTrade]}>Latest trade</Text>
          <Text style={[styles.th, styles.colValue]}>Value</Text>
          <Text style={[styles.th, styles.colFlow]}>Last 24 trades</Text>
          <Text style={[styles.th, styles.colAlert]}>Alert</Text>
          <View style={styles.colChevron} />
        </View>
        {vm.wallets.length === 0 ? (
          <Text style={[t.type.meta, styles.empty]}>No wallets configured. Edit packages/core/config/wallets.json.</Text>
        ) : (
          vm.wallets.map((w, i) => <WalletTableRow key={w.address} wallet={w} last={i === vm.wallets.length - 1} onOpen={vm.openWallet} />)
        )}
      </View>

      <RecentAlerts />
    </ScrollView>
  );
}

const WalletTableRow = memo(function WalletTableRow({
  wallet,
  last,
  onOpen,
}: {
  wallet: WalletConfig;
  last: boolean;
  onOpen: (address: string) => void;
}) {
  const t = useTheme();
  const styles = useStyles();
  const vm = useWalletCardViewModel(wallet);
  const trade = vm.trade;
  return (
    <Pressable
      onPress={() => onOpen(wallet.address)}
      accessibilityRole="button"
      accessibilityLabel={vm.accessibilityLabel}
      accessibilityHint="Opens the trade feed for this wallet"
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        styles.row,
        !last && styles.rowDivider,
        (hovered || pressed) && styles.rowHover,
      ]}
    >
      <ChangeFlash trigger={trade.kind === 'trade' ? trade.id : null} color={trade.kind === 'trade' ? sideTint(t.palette, trade.side) : 'transparent'} />
      <View style={[styles.colWallet, styles.walletCell]}>
        <Monogram label={vm.label} size={36} />
        <View style={styles.walletText}>
          <Text style={styles.walletLabel} numberOfLines={1}>
            {vm.label}
          </Text>
          <Text style={styles.mono} numberOfLines={1}>
            {vm.shortAddress}
          </Text>
        </View>
      </View>
      <View style={styles.colStatus}>
        <StatusText tone={vm.status.tone} label={vm.status.label} />
        {vm.freshness ? (
          <Text style={[styles.note, { color: t.warnText }]} numberOfLines={1}>
            {vm.freshness}
          </Text>
        ) : null}
      </View>
      {trade.kind === 'trade' ? (
        <>
          <View style={[styles.colTrade, styles.tradeCell]}>
            <SideTag side={trade.side} />
            <Text style={styles.coin} numberOfLines={1}>
              {trade.coin}
            </Text>
            <Text style={styles.ago} numberOfLines={1}>
              {trade.ago}
            </Text>
          </View>
          <Text style={[styles.value, styles.colValue]} numberOfLines={1}>
            {trade.notional}
          </Text>
          <View style={styles.colFlow}>
            <PressureBar flow={vm.flow} width={80} />
          </View>
        </>
      ) : (
        <Text style={[t.type.meta, styles.noTrade]} numberOfLines={1}>
          {trade.text}
        </Text>
      )}
      <View style={styles.colAlert}>{vm.ruleChip ? <Chip text={vm.ruleChip.text} tone={vm.ruleChip.on ? 'accent' : 'neutral'} /> : <Text style={t.type.small}>—</Text>}</View>
      <View style={styles.colChevron}>
        <Chevron />
      </View>
    </Pressable>
  );
});

function RecentAlerts() {
  const t = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const inbox = useAlertsInboxViewModel();
  const rows = inbox.rows.slice(0, 5);
  return (
    <View style={styles.card}>
      <View style={[styles.cardHead, styles.cardHeadRow]}>
        <View style={{ flex: 1 }}>
          <Text style={styles.cardTitle}>Recent alerts</Text>
          <Text style={t.type.small}>{inbox.unread > 0 ? `${inbox.unread} unread` : 'Large trades that matched your rules'}</Text>
        </View>
        {inbox.rows.length > 0 ? (
          <Pressable onPress={() => router.navigate('/alerts')} accessibilityRole="link" hitSlop={8}>
            <Text style={styles.link}>View all</Text>
          </Pressable>
        ) : null}
      </View>
      {rows.length === 0 ? (
        <Text style={[t.type.meta, styles.empty]}>No alerts yet. Open a wallet and set a large-trade alert; matching trades show up here.</Text>
      ) : (
        rows.map((a, i) => (
          <Pressable
            key={a.id}
            onPress={() => inbox.open(a)}
            accessibilityRole="button"
            accessibilityLabel={a.accessibilityLabel}
            style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
              styles.alertRow,
              i < rows.length - 1 && styles.rowDivider,
              (hovered || pressed) && styles.rowHover,
            ]}
          >
            <View style={[styles.unreadDot, !a.read && { backgroundColor: t.palette.mocha }]} />
            <SideTag side={a.side} />
            <Text style={[styles.alertTitle, !a.read && styles.alertTitleUnread]} numberOfLines={1}>
              {a.title}
            </Text>
            <Text style={styles.alertDetail} numberOfLines={1}>
              {a.detail}
            </Text>
            <Text style={styles.value}>{a.amount}</Text>
            <Text style={styles.ago}>{a.ago}</Text>
          </Pressable>
        ))
      )}
    </View>
  );
}

const useStyles = makeStyles((t) => {
  const p = t.palette;
  return {
    page: { padding: space.xl, gap: space.xl, maxWidth: 1280, width: '100%', alignSelf: 'center' },
    card: { ...t.common.panel, overflow: 'hidden' },
    cardHead: { paddingHorizontal: space.xl, paddingTop: space.lg, paddingBottom: space.md, gap: 2 },
    cardHeadRow: { flexDirection: 'row', alignItems: 'center' },
    cardTitle: { fontFamily: font.serif, fontSize: 20, lineHeight: 26, fontWeight: '400', color: p.fg },
    link: { fontFamily: font.sans, fontSize: 14, fontWeight: '500', color: p.accentText },
    tableHead: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.lg,
      height: 36,
      paddingHorizontal: space.xl,
      backgroundColor: p.board,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
    },
    th: { ...t.type.section, fontSize: 10.5 },
    row: { flexDirection: 'row', alignItems: 'center', gap: space.lg, minHeight: 68, paddingHorizontal: space.xl, paddingVertical: space.sm },
    rowDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: p.line },
    rowHover: { backgroundColor: p.board },
    colWallet: { flex: 1.5, minWidth: 0 },
    colStatus: { flex: 1, minWidth: 0, gap: 2 },
    colTrade: { flex: 1.5, minWidth: 0 },
    colValue: { flex: 1, minWidth: 0, textAlign: 'right' },
    colFlow: { flex: 1.6, minWidth: 0, paddingLeft: space.md },
    colAlert: { flex: 0.9, minWidth: 0, alignItems: 'flex-start' },
    colChevron: { width: 16 },
    walletCell: { flexDirection: 'row', alignItems: 'center', gap: space.md },
    walletText: { flex: 1, minWidth: 0, gap: 1 },
    walletLabel: { fontFamily: font.sans, fontSize: 15, lineHeight: 20, fontWeight: '600', color: p.fg },
    mono: { fontFamily: font.mono, fontSize: 12, lineHeight: 16, color: p.faint },
    note: { fontFamily: font.sans, fontSize: 12, lineHeight: 16, fontWeight: '500' },
    tradeCell: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
    coin: { fontFamily: font.sans, fontSize: 14, fontWeight: '600', color: p.fg, flexShrink: 1 },
    ago: { fontFamily: font.mono, fontSize: 12, lineHeight: 16, color: p.muted },
    value: { fontFamily: font.mono, fontSize: 14, lineHeight: 20, fontWeight: '500', color: p.fg },
    noTrade: { flex: 3.8, minWidth: 0 },
    empty: { paddingHorizontal: space.xl, paddingBottom: space.xl },
    alertRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 52, paddingHorizontal: space.xl },
    unreadDot: { width: 8, height: 8, borderRadius: 4 },
    alertTitle: { flex: 1.4, minWidth: 0, fontFamily: font.sans, fontSize: 14, color: p.fg2 },
    alertTitleUnread: { fontWeight: '600', color: p.fg },
    alertDetail: { flex: 1.6, minWidth: 0, fontFamily: font.sans, fontSize: 13, color: p.muted },
    pill: { borderRadius: radius.pill },
  };
});
