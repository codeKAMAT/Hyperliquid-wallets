import { Stack } from 'expo-router';
import React, { memo, useMemo } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import type { WalletConfig } from '@wallet-monitor/core/domain/config';
import { Banner, Chevron, Chip, ConnectionBanner, IconButton, Monogram, PressureBar, SideTag, StatusText } from '../components';
import { ChangeFlash } from '../motion';
import { makeStyles, useTheme } from '../ThemeProvider';
import { font, sideTint, space } from '../theme';
import { useConnectionViewModel } from '@wallet-monitor/core/viewmodels/useConnectionViewModel';
import { useWalletCardViewModel, useWatchlistViewModel } from '@wallet-monitor/core/viewmodels/useWatchlistViewModel';

export default function Watchlist() {
  const t = useTheme();
  const styles = useStyles();
  const vm = useWatchlistViewModel();
  const connection = useConnectionViewModel();
  const { unread, openAlerts, openAccount } = vm;

  const screenOptions = useMemo(
    () => ({
      headerRight: () => (
        <View style={styles.headerButtons}>
          <IconButton icon="bell" label={`Alerts, ${unread} unread`} onPress={openAlerts} count={unread} />
          <IconButton icon="account" label="Account" onPress={openAccount} />
        </View>
      ),
    }),
    [openAlerts, openAccount, unread, styles],
  );

  return (
    <View style={t.common.screen}>
      <Stack.Screen options={screenOptions} />
      {connection.banner ? (
        <ConnectionBanner banner={connection.banner} onRetry={connection.retryNow} />
      ) : (
        <View style={styles.liveStrip}>
          <StatusText tone="ok" label="Live" />
          <Text style={t.type.small}>
            Watching {vm.wallets.length} wallet{vm.wallets.length === 1 ? '' : 's'}
          </Text>
        </View>
      )}
      {vm.configWarnings.map((w) => (
        <Banner key={w} tone="warn" text={w} />
      ))}
      <FlatList
        data={vm.wallets}
        keyExtractor={(w) => w.address}
        renderItem={({ item }) => <WalletRow wallet={item} onOpen={vm.openWallet} />}
        ItemSeparatorComponent={Separator}
        contentInsetAdjustmentBehavior="automatic"
        ListFooterComponent={
          <View style={styles.footer}>
            <Text style={styles.footerStrong}>Signed in as {vm.profileName}</Text>
            <Text style={t.type.small}>Tap a wallet to see its full trade history and set a large-trade alert.</Text>
          </View>
        }
        ListEmptyComponent={<Text style={[t.type.meta, styles.empty]}>No wallets configured. Edit config/wallets.json.</Text>}
      />
    </View>
  );
}

function Separator() {
  const styles = useStyles();
  return <View style={styles.separator} />;
}

const WalletRow = memo(function WalletRow({ wallet, onOpen }: { wallet: WalletConfig; onOpen: (address: string) => void }) {
  const t = useTheme();
  const styles = useStyles();
  const vm = useWalletCardViewModel(wallet);
  const trade = vm.trade;
  return (
    <Pressable
      onPress={() => onOpen(wallet.address)}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
      accessibilityRole="button"
      accessibilityLabel={vm.accessibilityLabel}
      accessibilityHint="Opens the trade feed for this wallet"
    >
      {/* Counters change blindness: the row tints briefly when this wallet's latest trade changes. */}
      <ChangeFlash trigger={trade.kind === 'trade' ? trade.id : null} color={trade.kind === 'trade' ? sideTint(t.palette, trade.side) : 'transparent'} />
      <Monogram label={vm.label} status={vm.status} />
      <View style={styles.main}>
        <View style={styles.titleLine}>
          <Text style={[t.type.title, styles.label]} numberOfLines={1}>
            {vm.label}
          </Text>
          {vm.ruleChip ? <Chip text={vm.ruleChip.text} tone={vm.ruleChip.on ? 'accent' : 'neutral'} /> : null}
        </View>
        <Text style={styles.address} numberOfLines={1}>
          {vm.shortAddress}
        </Text>
        {trade.kind === 'trade' ? (
          <View style={styles.flowLine}>
            <PressureBar flow={vm.flow} />
          </View>
        ) : (
          <Text style={[t.type.meta, styles.message]}>{trade.text}</Text>
        )}
        {vm.statusNote ? <Text style={[styles.note, { color: t.tone[vm.status.tone].fg }]}>{vm.statusNote}</Text> : null}
        {vm.freshness ? <Text style={[styles.note, { color: t.warnText }]}>{vm.freshness}</Text> : null}
      </View>
      {trade.kind === 'trade' ? (
        <View style={styles.trade}>
          <Text style={t.type.figure} numberOfLines={1}>
            {trade.notional}
          </Text>
          <View style={styles.tradeSide}>
            <SideTag side={trade.side} />
            <Text style={styles.coin} numberOfLines={1}>
              {trade.coin}
            </Text>
          </View>
          <Text style={[t.type.figureMeta, styles.ago]} numberOfLines={1}>
            {trade.ago}
          </Text>
        </View>
      ) : null}
      <Chevron />
    </Pressable>
  );
});

const useStyles = makeStyles((t) => {
  const p = t.palette;
  return {
    headerButtons: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    liveStrip: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: space.lg,
      paddingVertical: 10,
      backgroundColor: p.surface,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: p.border,
    },
    row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingVertical: 15, backgroundColor: p.bg },
    rowPressed: { backgroundColor: p.board },
    separator: { height: StyleSheet.hairlineWidth, backgroundColor: p.line, marginLeft: space.lg + 40 + space.md },
    main: { flex: 1, minWidth: 0, gap: 2 },
    titleLine: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
    label: { flexShrink: 1 },
    address: { fontFamily: font.mono, fontSize: 12, lineHeight: 16, color: p.faint, fontVariant: ['tabular-nums'] },
    flowLine: { marginTop: 8 },
    message: { marginTop: 6 },
    note: { fontFamily: font.sans, fontSize: 12, lineHeight: 16, marginTop: 6, fontWeight: '500' },
    trade: { alignItems: 'flex-end', alignSelf: 'stretch', gap: 4 },
    tradeSide: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    coin: { fontFamily: font.sans, fontSize: 13, lineHeight: 18, fontWeight: '500', color: p.fg2 },
    ago: { marginTop: 'auto' },
    footer: {
      paddingHorizontal: space.lg,
      paddingTop: space.xl,
      paddingBottom: space.xl,
      gap: 2,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: p.border,
    },
    footerStrong: { fontFamily: font.sans, fontSize: 13, lineHeight: 18, fontWeight: '500', color: p.fg2 },
    empty: { padding: space.lg },
  };
});
