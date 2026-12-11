import type { PreviewRowView } from '@wallet-monitor/core/viewmodels/presenters';
import { useLivePreviewViewModel } from '@wallet-monitor/core/viewmodels/useLivePreviewViewModel';
import { useSignInViewModel } from '@wallet-monitor/core/viewmodels/useSignInViewModel';
import { BRAND_MARK } from '@wallet-monitor/ui/brand';
import { FlowStrip, IconButton, Monogram, SideTag, StatusText } from '@wallet-monitor/ui/components';
import { ChangeFlash } from '@wallet-monitor/ui/motion';
import { ProfileList, SIGN_IN_NOTE, SignInNotices } from '@wallet-monitor/ui/SignInParts';
import { makeStyles, useAppearance, useTheme } from '@wallet-monitor/ui/ThemeProvider';
import { font, radius, sideTint, space } from '@wallet-monitor/ui/theme';
import { Redirect } from 'expo-router';
import React, { memo } from 'react';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

/** Below this window width the preview drops its trade strips and the type steps down. */
const ROOMY_MIN_WIDTH = 1200;

const POINTS = [
  { n: '01', title: 'Every fill, as it happens', body: 'One live WebSocket streams each wallet’s trades newest first, with older history a click away.' },
  { n: '02', title: 'Alerts on big moves', body: 'Set an exact USD threshold per wallet. Matching live trades alert once, even across reconnects.' },
  { n: '03', title: 'Offline-first resilience', body: 'Recent trades restore instantly from device storage, and missed fills backfill on reconnect.' },
] as const;

/**
 * Desktop front page: what the product does, proven with real trades streaming in, next to the
 * sign-in panel. Phones get the compact sign-in screen instead (see app/sign-in.tsx).
 */
export function DesktopSignIn() {
  const t = useTheme();
  const styles = useStyles();
  const appearance = useAppearance();
  const vm = useSignInViewModel();
  const roomy = useWindowDimensions().width >= ROOMY_MIN_WIDTH;
  const nextScheme = t.scheme === 'dark' ? 'light' : 'dark';
  // withAnchor: the watchlist goes underneath a linked wallet, so Back has somewhere to go.
  if (vm.redirectTo) return <Redirect href={vm.redirectTo} withAnchor />;

  return (
    <View style={styles.page}>
      <ScrollView style={styles.heroScroll} contentContainerStyle={[styles.hero, roomy && styles.heroRoomy]}>
        <View style={styles.heroInner}>
          <View style={styles.topRow}>
            <View style={styles.brand}>
              <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
                <FlowStrip flow={BRAND_MARK} height={22} bar={4} gap={2} />
              </View>
              <Text style={styles.brandText}>
                Wallets, <Text style={t.type.headingItalic}>live.</Text>
              </Text>
            </View>
            <IconButton
              icon={nextScheme === 'dark' ? 'moon' : 'sun'}
              label={`Switch to ${nextScheme} theme`}
              onPress={() => appearance.setPreference(nextScheme)}
            />
          </View>

          <View style={styles.heroMain}>
            <View style={styles.eyebrowPill}>
              <View style={[styles.eyebrowDot, { backgroundColor: t.palette.up }]} />
              <Text style={t.type.section}>Hyperliquid perps · real time</Text>
            </View>
            <Text style={[styles.headline, roomy && styles.headlineRoomy]} accessibilityRole="header">
              Hyperliquid wallets, <Text style={styles.headlineAccent}>live.</Text>
            </Text>
            <Text style={styles.lede}>
              Follow the wallets you care about, inspect every perp fill the moment it executes, and get alerted on high-notional moves.
            </Text>
            <LivePreview roomy={roomy} />
          </View>

          <View style={styles.points}>
            {POINTS.map((p) => (
              <View key={p.n} style={styles.pointCard}>
                <Text style={styles.pointNumber}>{p.n}</Text>
                <Text style={styles.pointTitle}>{p.title}</Text>
                <Text style={styles.pointBody}>{p.body}</Text>
              </View>
            ))}
          </View>
        </View>
      </ScrollView>

      <ScrollView
        style={[styles.panel, roomy && styles.panelRoomy]}
        contentContainerStyle={[styles.panelContent, roomy && styles.panelContentRoomy]}
      >
        <View style={styles.panelInner}>
          <Text style={styles.panelEyebrow}>WORKSPACE ACCESS</Text>
          <Text style={styles.panelTitle} accessibilityRole="header">
            Sign in
          </Text>
          <Text style={styles.panelLede}>Pick a local demo profile to open your watchlist, alerts, and cached history.</Text>
          <SignInNotices vm={vm} />
          <ProfileList vm={vm} />
          <Text style={[t.type.small, styles.note]}>{SIGN_IN_NOTE}</Text>
        </View>
      </ScrollView>
    </View>
  );
}

/** Real, live trades from the configured wallets, before anyone signs in. */
function LivePreview({ roomy }: { roomy: boolean }) {
  const t = useTheme();
  const styles = useStyles();
  const vm = useLivePreviewViewModel();
  return (
    <View style={styles.previewBlock}>
      <View style={styles.preview} accessibilityLabel="Live preview of the watchlist">
        <View style={styles.previewHead}>
          <Text style={styles.previewTitle}>
            Right now on Hyperliquid <Text style={styles.previewCount}>· {vm.walletCount} wallets</Text>
          </Text>
          <StatusText tone={vm.status.tone} label={vm.status.label} />
        </View>
        <View style={styles.previewCols} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Text style={[styles.colLabel, styles.colWho]}>WALLET</Text>
          {roomy ? <Text style={[styles.colLabel, styles.colFlow]}>RECENT 24</Text> : null}
          <Text style={[styles.colLabel, styles.colTrade]}>LATEST FILL</Text>
        </View>
        {vm.rows.length === 0 ? (
          <Text style={[t.type.meta, styles.empty]}>No wallets configured. Edit packages/core/config/wallets.json.</Text>
        ) : (
          vm.rows.map((row, i) => <PreviewRow key={row.address} row={row} divider={i > 0} showFlow={roomy} />)
        )}
      </View>
      <Text style={[t.type.small, styles.previewNote]}>
        Real trades streamed directly from Hyperliquid’s public API — no simulated data. Sign in to inspect full histories and set alerts.
      </Text>
    </View>
  );
}

const PreviewRow = memo(function PreviewRow({ row, divider, showFlow }: { row: PreviewRowView; divider: boolean; showFlow: boolean }) {
  const t = useTheme();
  const styles = useStyles();
  const trade = row.trade;
  return (
    <View style={[styles.row, divider && styles.rowDivider]} accessible accessibilityLabel={row.accessibilityLabel}>
      <ChangeFlash trigger={trade.kind === 'trade' ? trade.id : null} color={trade.kind === 'trade' ? sideTint(t.palette, trade.side) : 'transparent'} />
      <Monogram label={row.label} size={32} />
      <View style={styles.who}>
        <Text style={styles.label} numberOfLines={1}>
          {row.label}
        </Text>
        <Text style={styles.address} numberOfLines={1}>
          {row.shortAddress}
        </Text>
      </View>
      {showFlow && row.flow ? (
        <View style={styles.flow} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <FlowStrip flow={row.flow} height={20} bar={3} gap={2} />
        </View>
      ) : null}
      {trade.kind === 'trade' ? (
        <View style={styles.trade}>
          <Text style={styles.value} numberOfLines={1}>
            {trade.notional}
          </Text>
          <View style={styles.tradeMeta}>
            <SideTag side={trade.side} />
            <Text style={styles.coin} numberOfLines={1}>
              {trade.coin}
            </Text>
            <Text style={styles.ago} numberOfLines={1}>
              {trade.ago}
            </Text>
          </View>
        </View>
      ) : (
        <Text style={[t.type.small, styles.message]} numberOfLines={1}>
          {trade.text}
        </Text>
      )}
    </View>
  );
});

const useStyles = makeStyles((t) => {
  const p = t.palette;
  return {
    page: { flex: 1, flexDirection: 'row', backgroundColor: p.bg },

    heroScroll: { flex: 1 },
    hero: { flexGrow: 1, paddingHorizontal: 44, paddingTop: 28, paddingBottom: 32 },
    heroRoomy: { paddingHorizontal: 64, paddingTop: 32, paddingBottom: 36 },
    heroInner: { flexGrow: 1, justifyContent: 'space-between', gap: 28, width: '100%', maxWidth: 880, alignSelf: 'center' },
    topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md },
    brand: { flexDirection: 'row', alignItems: 'center', gap: space.md, height: 40 },
    brandText: { fontFamily: font.serif, fontSize: 20, lineHeight: 26, fontWeight: '400', color: p.fg },
    heroMain: { gap: space.md },
    eyebrowPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
      alignSelf: 'flex-start',
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: radius.pill,
      backgroundColor: p.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
    },
    eyebrowDot: { width: 6, height: 6, borderRadius: 3 },
    headline: { fontFamily: font.serif, fontSize: 44, lineHeight: 50, fontWeight: '400', letterSpacing: -0.8, color: p.fg, maxWidth: 700 },
    headlineRoomy: { fontSize: 56, lineHeight: 62, letterSpacing: -1.1 },
    headlineAccent: { fontStyle: 'italic', color: p.mocha },
    lede: { fontFamily: font.sans, fontSize: 17, lineHeight: 25, color: p.fg2, maxWidth: 620 },

    previewBlock: { gap: space.sm, marginTop: space.sm },
    preview: { ...t.common.panel, overflow: 'hidden' },
    previewHead: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      height: 48,
      paddingHorizontal: space.xl,
      backgroundColor: p.board,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: p.border,
    },
    previewTitle: { fontFamily: font.sans, fontSize: 13.5, lineHeight: 18, fontWeight: '600', color: p.fg },
    previewCount: { fontWeight: '400', color: p.muted },
    previewCols: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 14,
      height: 30,
      paddingHorizontal: space.xl,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: p.line,
    },
    colLabel: { ...t.type.section, fontSize: 10 },
    colWho: { flex: 1 },
    colFlow: { width: 120, textAlign: 'right' },
    colTrade: { width: 190, textAlign: 'right' },
    previewNote: { paddingHorizontal: 2 },
    empty: { paddingHorizontal: space.xl, paddingVertical: space.lg },
    row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 58, paddingHorizontal: space.xl, paddingVertical: 6, overflow: 'hidden' },
    rowDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: p.line },
    who: { flex: 1, minWidth: 0, gap: 1 },
    label: { fontFamily: font.sans, fontSize: 14, lineHeight: 19, fontWeight: '600', color: p.fg },
    address: { fontFamily: font.mono, fontSize: 12, lineHeight: 16, color: p.faint, fontVariant: ['tabular-nums'] },
    flow: { width: 120, alignItems: 'flex-end' },
    trade: { width: 190, alignItems: 'flex-end', gap: 3 },
    value: { fontFamily: font.mono, fontSize: 14, lineHeight: 18, fontWeight: '500', color: p.fg, fontVariant: ['tabular-nums'] },
    tradeMeta: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    coin: { fontFamily: font.sans, fontSize: 12, lineHeight: 16, fontWeight: '600', color: p.fg2, flexShrink: 1 },
    ago: { fontFamily: font.mono, fontSize: 12, lineHeight: 16, color: p.muted, flexShrink: 0, fontVariant: ['tabular-nums'] },
    message: { width: 190, textAlign: 'right' },

    points: { flexDirection: 'row', gap: space.md },
    pointCard: { ...t.common.panel, flex: 1, padding: space.lg, gap: 5 },
    pointNumber: { fontFamily: font.mono, fontSize: 11.5, lineHeight: 15, color: p.mocha, fontWeight: '500' },
    pointTitle: { fontFamily: font.sans, fontSize: 14.5, lineHeight: 19, fontWeight: '600', color: p.fg },
    pointBody: { fontFamily: font.sans, fontSize: 12.5, lineHeight: 18, color: p.muted },

    panel: {
      flexGrow: 0,
      flexShrink: 0,
      width: 396,
      backgroundColor: p.surface,
      borderLeftWidth: StyleSheet.hairlineWidth,
      borderLeftColor: p.border,
    },
    panelRoomy: { width: 448 },
    panelContent: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 36, paddingVertical: 32 },
    panelContentRoomy: { paddingHorizontal: 48, paddingVertical: 40 },
    panelInner: { gap: space.md },
    panelEyebrow: { ...t.type.section, color: p.mocha },
    panelTitle: { fontFamily: font.serif, fontSize: 32, lineHeight: 38, fontWeight: '400', color: p.fg, letterSpacing: -0.4 },
    panelLede: { fontFamily: font.sans, fontSize: 14.5, lineHeight: 21, color: p.muted, marginBottom: space.xs },
    note: { marginTop: space.xs, lineHeight: 17 },
  };
});
