import type { WalletConfig } from '@wallet-monitor/core/domain/config';
import { useAlertsInboxViewModel } from '@wallet-monitor/core/viewmodels/useAlertsViewModel';
import { useConnectionViewModel } from '@wallet-monitor/core/viewmodels/useConnectionViewModel';
import { useOverviewSummaryViewModel, useWalletCardViewModel, useWatchlistViewModel } from '@wallet-monitor/core/viewmodels/useWatchlistViewModel';
import { Banner, Chevron, Chip, ConnectionBanner, FlowStrip, Icon, Monogram, PressureBar, SideTag, StatusText } from '@wallet-monitor/ui/components';
import { ChangeFlash } from '@wallet-monitor/ui/motion';
import { makeStyles, useTheme } from '@wallet-monitor/ui/ThemeProvider';
import { font, radius, sideTint, space } from '@wallet-monitor/ui/theme';
import { useRouter } from 'expo-router';
import React, { memo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

const LOWER_SPLIT_MIN_WIDTH = 1220;
const KPI_ROW_MIN_WIDTH = 1180;
const FULL_FLOW_MIN_WIDTH = 1340;

/** Desktop home: live KPI bar, full watchlist table, recent alerts and rule coverage. */
export function Overview() {
  const t = useTheme();
  const styles = useStyles();
  const vm = useWatchlistViewModel();
  const overview = useOverviewSummaryViewModel();
  const connection = useConnectionViewModel();
  const width = useWindowDimensions().width;
  const splitLower = width >= LOWER_SPLIT_MIN_WIDTH;
  const compactKpi = width < KPI_ROW_MIN_WIDTH;
  const tightTable = width < LOWER_SPLIT_MIN_WIDTH;
  const showFlowStrip = width >= FULL_FLOW_MIN_WIDTH;

  return (
    <ScrollView style={t.common.screen} contentContainerStyle={styles.page}>
      <ConnectionBanner banner={connection.banner} onRetry={connection.retryNow} />
      {vm.configWarnings.map((w) => (
        <Banner key={w} tone="warn" text={w} />
      ))}

      <OverviewKpiStrip compact={compactKpi} />

      <View style={styles.card}>
        <View style={[styles.cardHead, tightTable && styles.rowPadTight]}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.cardTitle}>Watchlist</Text>
            <Text style={t.type.small}>
              {vm.wallets.length} wallet{vm.wallets.length === 1 ? '' : 's'} · select a row to open its full trade feed and alert threshold
            </Text>
          </View>
          <Text style={styles.cardBadge}>USDC PERPS</Text>
        </View>
        <View style={[styles.tableHead, tightTable && styles.tablePadTight]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Text style={[styles.th, styles.colWallet, tightTable && styles.colWalletTight]}>Wallet</Text>
          <Text style={[styles.th, tightTable ? styles.colStatusTight : styles.colStatus]}>Status</Text>
          <Text style={[styles.th, styles.colTrade, tightTable && styles.colTradeTight]}>Latest trade</Text>
          <Text style={[styles.th, tightTable ? styles.colValueTight : styles.colValue, styles.thRight]}>Value</Text>
          <Text style={[styles.th, showFlowStrip ? styles.colFlowWide : styles.colFlowCompact]}>Recent 24 trades</Text>
          <Text style={[styles.th, tightTable ? styles.colAlertTight : styles.colAlert]}>Alert</Text>
          <View style={styles.colChevron} />
        </View>
        {vm.wallets.length === 0 ? (
          <Text style={[t.type.meta, styles.empty]}>No wallets configured. Edit packages/core/config/wallets.json.</Text>
        ) : (
          vm.wallets.map((w, i) => (
            <WalletTableRow
              key={w.address}
              wallet={w}
              last={i === vm.wallets.length - 1}
              tight={tightTable}
              showFlowStrip={showFlowStrip}
              onOpen={vm.openWallet}
            />
          ))
        )}
      </View>

      <View style={[styles.lowerGrid, splitLower && styles.lowerGridRow]}>
        <View style={splitLower ? styles.lowerMain : undefined}>
          <RecentAlerts />
        </View>
        <View style={splitLower ? styles.lowerSide : undefined}>
          <AlertRulesCard rules={overview.rules} onOpenRule={vm.openAlertRule} />
        </View>
      </View>
    </ScrollView>
  );
}

function OverviewKpiStrip({ compact }: { compact: boolean }) {
  const t = useTheme();
  const styles = useStyles();
  const vm = useWatchlistViewModel();
  const { summary } = useOverviewSummaryViewModel();
  const connection = useConnectionViewModel();
  const streamOk = summary.liveWallets === summary.totalWallets && summary.totalWallets > 0 && !connection.banner;
  const streamTone = connection.banner ? connection.banner.tone : streamOk ? 'ok' : summary.liveWallets > 0 ? 'warn' : 'idle';
  const latest = summary.latestPrint;

  return (
    <View style={styles.kpiRow}>
      <View style={[styles.kpiCard, compact && styles.kpiCardHalf]}>
        <View style={styles.kpiTop}>
          <Text style={t.type.section}>Stream health</Text>
          <StatusText tone={streamTone} label={connection.banner ? (streamOk ? 'Live' : 'Syncing') : streamOk ? 'All live' : 'Partial'} />
        </View>
        <Text style={styles.kpiValue}>
          {summary.liveWallets} <Text style={styles.kpiMuted}>/ {summary.totalWallets}</Text>
        </Text>
        <Text style={t.type.small} numberOfLines={1}>
          {streamOk ? 'WebSocket subscribed · 30s heartbeat' : 'Monitoring connection state'}
        </Text>
      </View>

      <View style={[styles.kpiCard, compact && styles.kpiCardHalf]}>
        <Text style={t.type.section}>Recent tape bias</Text>
        <Text style={styles.kpiValue}>{summary.buyPct !== null ? `${summary.buyPct}% buys` : '—'}</Text>
        {summary.totalPrints > 0 ? (
          <View style={styles.kpiFlowRow}>
            <View style={styles.kpiTrack}>
              {summary.buys > 0 ? <View style={{ flex: summary.buys, backgroundColor: t.palette.up }} /> : null}
              {summary.sells > 0 ? <View style={{ flex: summary.sells, backgroundColor: t.palette.down }} /> : null}
            </View>
            <Text style={t.type.small} numberOfLines={1}>
              {summary.totalPrints} recent fills
            </Text>
          </View>
        ) : (
          <Text style={t.type.small}>Waiting for snapshots…</Text>
        )}
      </View>

      <Pressable
        disabled={!latest}
        onPress={() => latest && vm.openWallet(latest.address)}
        accessibilityRole={latest ? 'button' : undefined}
        accessibilityLabel={latest ? `Latest print: ${latest.walletLabel} ${latest.sideWord} ${latest.coin} ${latest.notional}` : 'No recent fills'}
        style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
          styles.kpiCard,
          compact && styles.kpiCardHalf,
          latest && (hovered || pressed) && styles.kpiCardHover,
        ]}
      >
        <View style={styles.kpiTop}>
          <Text style={t.type.section}>Newest print</Text>
          {latest ? <SideTag side={latest.side} /> : null}
        </View>
        <Text style={styles.kpiValue} numberOfLines={1}>
          {latest ? latest.notional : '—'}
        </Text>
        <Text style={t.type.small} numberOfLines={1}>
          {latest ? `${latest.walletLabel} · ${latest.coin} · ${latest.ago}` : 'No perp fills loaded yet'}
        </Text>
      </Pressable>

      <Pressable
        onPress={vm.openAlerts}
        accessibilityRole="button"
        accessibilityLabel={`Alerts: ${vm.unread} unread, ${summary.armedRules} of ${summary.totalWallets} rules armed`}
        style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
          styles.kpiCard,
          compact && styles.kpiCardHalf,
          (hovered || pressed) && styles.kpiCardHover,
        ]}
      >
        <View style={styles.kpiTop}>
          <Text style={t.type.section}>Alert inbox</Text>
          {vm.unread > 0 ? (
            <View style={[styles.unreadPill, { backgroundColor: t.palette.accentTint }]}>
              <Text style={[styles.unreadPillText, { color: t.palette.accentText }]}>{vm.unread} unread</Text>
            </View>
          ) : null}
        </View>
        <Text style={styles.kpiValue}>
          {summary.armedRules} <Text style={styles.kpiMuted}>/ {summary.totalWallets} armed</Text>
        </Text>
        <Text style={t.type.small} numberOfLines={1}>
          {summary.pausedRules > 0 ? `${summary.pausedRules} paused · click to open inbox` : 'Click to open alerts inbox'}
        </Text>
      </Pressable>
    </View>
  );
}

const WalletTableRow = memo(function WalletTableRow({
  wallet,
  last,
  tight,
  showFlowStrip,
  onOpen,
}: {
  wallet: WalletConfig;
  last: boolean;
  tight: boolean;
  showFlowStrip: boolean;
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
        tight && styles.tablePadTight,
        !last && styles.rowDivider,
        (hovered || pressed) && styles.rowHover,
      ]}
    >
      <ChangeFlash trigger={trade.kind === 'trade' ? trade.id : null} color={trade.kind === 'trade' ? sideTint(t.palette, trade.side) : 'transparent'} />
      <View style={[styles.colWallet, tight && styles.colWalletTight, styles.walletCell]}>
        <Monogram label={vm.label} size={34} status={vm.status} />
        <View style={styles.walletText}>
          <Text style={styles.walletLabel} numberOfLines={1}>
            {vm.label}
          </Text>
          <Text style={styles.mono} numberOfLines={1}>
            {vm.shortAddress}
          </Text>
        </View>
      </View>
      <View style={tight ? styles.colStatusTight : styles.colStatus}>
        <StatusText tone={vm.status.tone} label={vm.status.label} />
        {vm.freshness ? (
          <Text style={[styles.note, { color: t.warnText }]} numberOfLines={1}>
            {vm.freshness}
          </Text>
        ) : null}
      </View>
      {trade.kind === 'trade' ? (
        <>
          <View style={[styles.colTrade, tight && styles.colTradeTight, styles.tradeCell]}>
            <SideTag side={trade.side} />
            <Text style={styles.coin} numberOfLines={1}>
              {trade.coin}
            </Text>
            <Text style={styles.ago} numberOfLines={1}>
              {trade.ago}
            </Text>
          </View>
          <Text style={[styles.value, tight ? styles.colValueTight : styles.colValue]} numberOfLines={1}>
            {trade.notional}
          </Text>
          <View style={[showFlowStrip ? styles.colFlowWide : styles.colFlowCompact, styles.flowCell]}>
            {showFlowStrip ? (
              <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
                <FlowStrip flow={vm.flow} height={16} bar={2.5} gap={1.5} />
              </View>
            ) : null}
            <PressureBar flow={vm.flow} width={showFlowStrip ? 52 : 44} />
          </View>
        </>
      ) : (
        <View style={showFlowStrip ? styles.noTradeWide : tight ? styles.noTradeCompactTight : styles.noTradeCompact}>
          <Text style={t.type.meta} numberOfLines={1}>
            {trade.text}
          </Text>
        </View>
      )}
      <View style={tight ? styles.colAlertTight : styles.colAlert}>
        {vm.ruleChip ? <Chip text={vm.ruleChip.text} tone={vm.ruleChip.on ? 'accent' : 'neutral'} /> : <Text style={t.type.small}>—</Text>}
      </View>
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
  const rows = inbox.rows.slice(0, 6);
  return (
    <View style={[styles.card, styles.lowerCard]}>
      <View style={[styles.cardHead, styles.cardHeadRow]}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.cardTitle}>Recent alerts</Text>
          <Text style={t.type.small}>{inbox.unread > 0 ? `${inbox.unread} unread` : 'Large live trades that matched your rules'}</Text>
        </View>
        {inbox.rows.length > 0 ? (
          <Pressable onPress={() => router.navigate('/alerts')} accessibilityRole="link" hitSlop={8}>
            <Text style={styles.link}>View all →</Text>
          </Pressable>
        ) : null}
      </View>
      <View style={styles.lowerBody}>
        {rows.length === 0 ? (
          <View style={styles.emptyWrap}>
            <View style={styles.emptyBox}>
              <View style={styles.emptyIcon}>
                <Icon name="bell" size={16} color={t.palette.muted} />
              </View>
              <Text style={styles.emptyTitle}>No alerts triggered yet</Text>
              <Text style={styles.emptyCopy}>Set a USD threshold on any wallet in Alert rules to catch matching live fills in real time.</Text>
            </View>
          </View>
        ) : (
          rows.map((a, i) => (
            <Pressable
              key={a.id}
              onPress={() => inbox.open(a)}
              accessibilityRole="button"
              accessibilityLabel={a.accessibilityLabel}
              style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
                styles.alertRow,
                i > 0 && styles.rowTopDivider,
                (hovered || pressed) && styles.rowHover,
              ]}
            >
              <View style={[styles.unreadDot, !a.read && { backgroundColor: t.palette.mocha }]} />
              <SideTag side={a.side} />
              <View style={styles.alertTextCol}>
                <Text style={[styles.alertTitle, !a.read && styles.alertTitleUnread]} numberOfLines={1}>
                  {a.title}
                </Text>
                <Text style={styles.alertDetail} numberOfLines={1}>
                  {a.detail}
                </Text>
              </View>
              <View style={styles.alertRight}>
                <Text style={styles.value}>{a.amount}</Text>
                <Text style={styles.ago}>{a.ago}</Text>
              </View>
            </Pressable>
          ))
        )}
      </View>
    </View>
  );
}

function AlertRulesCard({
  rules,
  onOpenRule,
}: {
  rules: ReturnType<typeof useOverviewSummaryViewModel>['rules'];
  onOpenRule: (address: string) => void;
}) {
  const t = useTheme();
  const styles = useStyles();
  return (
    <View style={[styles.card, styles.lowerCard]}>
      <View style={styles.cardHead}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.cardTitle}>Alert rules</Text>
          <Text style={t.type.small}>Configure live USD thresholds per wallet</Text>
        </View>
      </View>
      <View style={styles.lowerBody}>
        {rules.map((r, i) => (
          <Pressable
            key={r.wallet.address}
            onPress={() => onOpenRule(r.wallet.address)}
            accessibilityRole="button"
            accessibilityLabel={`${r.wallet.label}: ${r.summary.text}. Configure alert`}
            style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
              styles.ruleRow,
              i > 0 && styles.rowTopDivider,
              (hovered || pressed) && styles.rowHover,
            ]}
          >
            <View style={[styles.ruleDot, r.rule?.enabled && { backgroundColor: t.palette.mocha }]} />
            <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
              <Text style={styles.ruleLabel} numberOfLines={1}>
                {r.wallet.label}
              </Text>
              <Text style={[styles.ruleText, r.rule?.enabled && { color: t.palette.fg2 }]} numberOfLines={1}>
                {r.summary.text}
              </Text>
            </View>
            {r.chip ? <Chip text={r.chip.text} tone={r.chip.on ? 'accent' : 'neutral'} /> : <Text style={styles.ruleAction}>Set</Text>}
            <Chevron />
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => {
  const p = t.palette;
  return {
    page: { paddingHorizontal: space.xl, paddingTop: space.lg, paddingBottom: space.xl, gap: space.md, maxWidth: 1440, width: '100%', alignSelf: 'center' },

    kpiRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
    kpiCard: { ...t.common.panel, flex: 1, minWidth: 200, paddingHorizontal: space.lg, paddingVertical: 12, gap: 4 },
    kpiCardHalf: { flexBasis: '48%', minWidth: 240 },
    kpiCardHover: { backgroundColor: p.board },
    kpiTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
    kpiValue: { fontFamily: font.mono, fontSize: 22, lineHeight: 28, fontWeight: '500', color: p.fg, fontVariant: ['tabular-nums'] },
    kpiMuted: { fontSize: 15, color: p.muted, fontWeight: '400' },
    kpiFlowRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: 2 },
    kpiTrack: { flex: 1, height: 5, borderRadius: 3, overflow: 'hidden', flexDirection: 'row', gap: 2, maxWidth: 96 },
    unreadPill: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.pill },
    unreadPillText: { fontFamily: font.mono, fontSize: 11, fontWeight: '600' },

    card: { ...t.common.panel, overflow: 'hidden' },
    cardHead: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.xl, paddingTop: space.md, paddingBottom: space.sm, gap: space.md },
    rowPadTight: { paddingHorizontal: space.lg },
    cardHeadRow: { flexDirection: 'row', alignItems: 'center' },
    cardTitle: { fontFamily: font.serif, fontSize: 19, lineHeight: 24, fontWeight: '400', color: p.fg },
    cardBadge: { ...t.type.section, fontSize: 10, paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.sm, backgroundColor: p.board, color: p.muted },
    link: { fontFamily: font.sans, fontSize: 13.5, fontWeight: '600', color: p.accentText },

    tableHead: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      height: 34,
      paddingHorizontal: space.xl,
      backgroundColor: p.board,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
    },
    tablePadTight: { paddingHorizontal: space.lg, gap: space.sm },
    th: { ...t.type.section, fontSize: 10.5 },
    thRight: { textAlign: 'right' },
    row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 58, paddingHorizontal: space.xl, paddingVertical: 6, overflow: 'hidden' },
    rowDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: p.line },
    rowTopDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: p.line },
    rowHover: { backgroundColor: p.board },
    colWallet: { flex: 1.35, minWidth: 140 },
    colWalletTight: { flex: 1.25, minWidth: 108 },
    colStatus: { flex: 0.95, minWidth: 100, gap: 3, alignItems: 'flex-start' },
    colStatusTight: { width: 72, flexShrink: 0, gap: 3, alignItems: 'flex-start' },
    colTrade: { flex: 1.3, minWidth: 136 },
    colTradeTight: { flex: 1.4, minWidth: 118 },
    colValue: { width: 116, flexShrink: 0, textAlign: 'right', paddingRight: space.sm },
    colValueTight: { width: 88, flexShrink: 0, textAlign: 'right', paddingRight: space.xs },
    colFlowWide: { width: 238, flexShrink: 0, paddingLeft: space.xs, overflow: 'hidden' },
    colFlowCompact: { width: 114, flexShrink: 0, overflow: 'hidden' },
    colAlert: { width: 118, flexShrink: 0, paddingLeft: space.xs, alignItems: 'flex-start' },
    colAlertTight: { width: 92, flexShrink: 0, alignItems: 'flex-start' },
    colChevron: { width: 14, flexShrink: 0 },
    walletCell: { flexDirection: 'row', alignItems: 'center', gap: space.md },
    walletText: { flex: 1, minWidth: 0, gap: 1 },
    walletLabel: { fontFamily: font.sans, fontSize: 14.5, lineHeight: 19, fontWeight: '600', color: p.fg },
    mono: { fontFamily: font.mono, fontSize: 12, lineHeight: 16, color: p.faint, fontVariant: ['tabular-nums'] },
    note: { fontFamily: font.sans, fontSize: 11.5, lineHeight: 15, fontWeight: '500' },
    tradeCell: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
    coin: { fontFamily: font.sans, fontSize: 13.5, fontWeight: '600', color: p.fg, flexShrink: 1 },
    ago: { fontFamily: font.mono, fontSize: 12, lineHeight: 16, color: p.muted, fontVariant: ['tabular-nums'] },
    value: { fontFamily: font.mono, fontSize: 14, lineHeight: 20, fontWeight: '500', color: p.fg, fontVariant: ['tabular-nums'] },
    flowCell: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    noTradeWide: { flex: 1.3, minWidth: 136, marginRight: 366 },
    noTradeCompact: { flex: 1.3, minWidth: 136, marginRight: 242 },
    noTradeCompactTight: { flex: 1.4, minWidth: 118, marginRight: 210 },
    empty: { paddingHorizontal: space.xl, paddingBottom: space.xl },

    lowerGrid: { gap: space.md },
    lowerGridRow: { flexDirection: 'row', alignItems: 'stretch' },
    lowerMain: { flex: 1.45, minWidth: 0 },
    lowerSide: { flex: 1, minWidth: 0 },
    lowerCard: { flex: 1 },
    lowerBody: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: p.border, flex: 1 },
    emptyWrap: { flex: 1, padding: space.lg, justifyContent: 'center' },
    emptyBox: {
      padding: space.lg,
      gap: 6,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: p.board,
      borderRadius: radius.md,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
      flex: 1,
    },
    emptyIcon: {
      width: 32,
      height: 32,
      borderRadius: 16,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: p.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
      marginBottom: 2,
    },
    emptyTitle: { fontFamily: font.sans, fontSize: 14, fontWeight: '600', color: p.fg, textAlign: 'center' },
    emptyCopy: { ...t.type.small, textAlign: 'center', maxWidth: 340 },

    alertRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 50, paddingHorizontal: space.xl, paddingVertical: 6 },
    unreadDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: 'transparent' },
    alertTextCol: { flex: 1, minWidth: 0, gap: 1 },
    alertTitle: { fontFamily: font.sans, fontSize: 13.5, lineHeight: 18, color: p.fg2 },
    alertTitleUnread: { fontWeight: '600', color: p.fg },
    alertDetail: { fontFamily: font.mono, fontSize: 12, lineHeight: 16, color: p.muted, fontVariant: ['tabular-nums'] },
    alertRight: { alignItems: 'flex-end', gap: 1 },

    ruleRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 46, paddingHorizontal: space.xl, paddingVertical: 6 },
    ruleDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: p.border },
    ruleLabel: { fontFamily: font.sans, fontSize: 13.5, lineHeight: 18, fontWeight: '600', color: p.fg },
    ruleText: { fontFamily: font.sans, fontSize: 12, lineHeight: 16, color: p.muted },
    ruleAction: { fontFamily: font.sans, fontSize: 12.5, fontWeight: '600', color: p.accentText },
  };
});
