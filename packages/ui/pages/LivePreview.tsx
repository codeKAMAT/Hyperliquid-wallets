import type { PreviewRowView } from '@wallet-monitor/core/viewmodels/presenters';
import { useLivePreviewViewModel } from '@wallet-monitor/core/viewmodels/useLivePreviewViewModel';
import React, { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { FlowStrip, SideTag } from '../components';
import { AddressAvatar } from '../ds/Badge';
import { ChangeFlash } from '../motion';
import { makeStyles, useTheme } from '../ThemeProvider';
import { radius, sideTint, space } from '../theme';

/**
 * Real trades from the live desk, streamed before anyone signs in (its own short-lived socket).
 * The marketing hero and the auth side panel both show it: proof beats a screenshot.
 */
export function LivePreview({ compact, showFlow = true, title = 'Right now on Hyperliquid' }: { compact?: boolean; showFlow?: boolean; title?: string }) {
  const t = useTheme();
  const styles = useStyles();
  const vm = useLivePreviewViewModel();
  const statusColor = vm.status.tone === 'ok' ? t.palette.up : vm.status.tone === 'bad' ? t.palette.down : t.palette.gold;
  return (
    <View style={styles.card} accessibilityLabel="Live trades from tracked wallets">
      <View style={styles.head}>
        <Text style={styles.title} numberOfLines={1}>
          {title} <Text style={styles.count}>· {vm.walletCount} wallets</Text>
        </Text>
        <View style={styles.status}>
          <View style={[styles.dot, { backgroundColor: statusColor }]} />
          <Text style={t.type.small}>{vm.status.label}</Text>
        </View>
      </View>
      {vm.rows.map((row, i) => (
        <PreviewRow key={row.address} row={row} divider={i > 0} showFlow={showFlow && !compact} compact={compact} />
      ))}
    </View>
  );
}

const PreviewRow = memo(function PreviewRow({ row, divider, showFlow, compact }: { row: PreviewRowView; divider: boolean; showFlow: boolean; compact?: boolean }) {
  const t = useTheme();
  const styles = useStyles();
  const trade = row.trade;
  return (
    <View style={[styles.row, compact && styles.rowCompact, divider && styles.divider]} accessible accessibilityLabel={row.accessibilityLabel}>
      <ChangeFlash trigger={trade.kind === 'trade' ? trade.id : null} color={trade.kind === 'trade' ? sideTint(t.palette, trade.side) : 'transparent'} />
      <AddressAvatar address={row.address} size={compact ? 26 : 30} />
      <View style={styles.who}>
        <Text style={t.type.label} numberOfLines={1}>
          {row.label}
        </Text>
        <Text style={t.type.figureMeta} numberOfLines={1}>
          {row.shortAddress}
        </Text>
      </View>
      {showFlow && row.flow ? (
        <View style={styles.flow} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <FlowStrip flow={row.flow} height={18} bar={3} gap={2} />
        </View>
      ) : null}
      {trade.kind === 'trade' ? (
        <View style={styles.trade}>
          <Text style={t.type.figure} numberOfLines={1}>
            {trade.notional}
          </Text>
          <View style={styles.meta}>
            <SideTag side={trade.side} />
            <Text style={t.type.small} numberOfLines={1}>
              {trade.coin} · {trade.ago}
            </Text>
          </View>
        </View>
      ) : (
        <Text style={[t.type.small, styles.trade, { textAlign: 'right' }]} numberOfLines={1}>
          {trade.text}
        </Text>
      )}
    </View>
  );
});

const useStyles = makeStyles((t) => {
  const p = t.palette;
  return {
    card: { backgroundColor: p.surface, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: p.border, overflow: 'hidden' },
    head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md, height: 46, paddingHorizontal: space.lg, backgroundColor: p.board, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: p.border },
    title: { ...t.type.label, flexShrink: 1 },
    count: { color: p.muted, fontWeight: '400' },
    status: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    dot: { width: 7, height: 7, borderRadius: 4 },
    row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 58, paddingHorizontal: space.lg, overflow: 'hidden' },
    rowCompact: { minHeight: 50, gap: 10 },
    divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: p.border },
    who: { flex: 1, minWidth: 0, gap: 1 },
    flow: { width: 110, alignItems: 'flex-end' },
    trade: { width: 170, alignItems: 'flex-end', gap: 3 },
    meta: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  };
});
