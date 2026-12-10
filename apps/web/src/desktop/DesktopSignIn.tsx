import type { PreviewRowView } from '@wallet-monitor/core/viewmodels/presenters';
import { useLivePreviewViewModel } from '@wallet-monitor/core/viewmodels/useLivePreviewViewModel';
import { useSignInViewModel } from '@wallet-monitor/core/viewmodels/useSignInViewModel';
import { BRAND_MARK } from '@wallet-monitor/ui/brand';
import { FlowStrip, IconButton, Monogram, SideTag, StatusText } from '@wallet-monitor/ui/components';
import { ChangeFlash } from '@wallet-monitor/ui/motion';
import { ProfileList, SIGN_IN_NOTE, SignInNotices } from '@wallet-monitor/ui/SignInParts';
import { makeStyles, useAppearance, useTheme } from '@wallet-monitor/ui/ThemeProvider';
import { font, sideTint, space } from '@wallet-monitor/ui/theme';
import { Redirect } from 'expo-router';
import React, { memo } from 'react';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

/** Below this window width the preview drops its trade strips and the type steps down. */
const ROOMY_MIN_WIDTH = 1200;

const POINTS = [
  { n: '01', title: 'Every fill, as it happens', body: 'One live connection streams each wallet’s trades, newest first, with older history a scroll away.' },
  { n: '02', title: 'Alerts on big moves', body: 'Set a dollar threshold per wallet. Each matching trade alerts once, even across reconnects.' },
  { n: '03', title: 'Keeps working offline', body: 'Saved trades show instantly, and anything missed is filled in when you reconnect.' },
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
            <Text style={t.type.section}>Hyperliquid perps · real time</Text>
            <Text style={[styles.headline, roomy && styles.headlineRoomy]} accessibilityRole="header">
              Hyperliquid wallets, <Text style={styles.headlineAccent}>live.</Text>
            </Text>
            <Text style={styles.lede}>
              Follow the wallets you care about, see every trade the moment it fills, and get told when one of them makes a big move.
            </Text>
            <LivePreview roomy={roomy} />
          </View>

          <View style={styles.points}>
            {POINTS.map((p) => (
              <View key={p.n} style={styles.point}>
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
          <Text style={styles.panelTitle} accessibilityRole="header">
            Sign in
          </Text>
          <Text style={styles.panelLede}>Pick a demo profile to open your watchlist.</Text>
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
        {vm.rows.length === 0 ? (
          <Text style={[t.type.meta, styles.empty]}>No wallets configured. Edit packages/core/config/wallets.json.</Text>
        ) : (
          vm.rows.map((row, i) => <PreviewRow key={row.address} row={row} divider={i > 0} showFlow={roomy} />)
        )}
      </View>
      <Text style={[t.type.small, styles.previewNote]}>
        Real trades from this demo’s watchlist, streamed from Hyperliquid’s public API. Sign in to open full histories and set alerts.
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
    hero: { flexGrow: 1, paddingHorizontal: 48, paddingTop: 32, paddingBottom: 40 },
    heroRoomy: { paddingHorizontal: 72, paddingTop: 40, paddingBottom: 48 },
    heroInner: { flexGrow: 1, justifyContent: 'space-between', gap: 48, width: '100%', maxWidth: 860, alignSelf: 'center' },
    topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md },
    brand: { flexDirection: 'row', alignItems: 'center', gap: space.md, height: 40 },
    brandText: { fontFamily: font.serif, fontSize: 20, lineHeight: 26, fontWeight: '400', color: p.fg },
    heroMain: { gap: space.lg },
    headline: { fontFamily: font.serif, fontSize: 46, lineHeight: 52, fontWeight: '400', letterSpacing: -0.8, color: p.fg, maxWidth: 680 },
    headlineRoomy: { fontSize: 60, lineHeight: 66, letterSpacing: -1.2 },
    headlineAccent: { fontStyle: 'italic', color: p.mocha },
    lede: { fontFamily: font.sans, fontSize: 18, lineHeight: 28, color: p.fg2, maxWidth: 580 },

    previewBlock: { gap: space.sm, marginTop: space.lg },
    preview: { ...t.common.panel, overflow: 'hidden' },
    previewHead: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      height: 52,
      paddingHorizontal: space.xl,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: p.border,
    },
    previewTitle: { fontFamily: font.sans, fontSize: 14, lineHeight: 20, fontWeight: '600', color: p.fg },
    previewCount: { fontWeight: '400', color: p.muted },
    previewNote: { paddingHorizontal: 2 },
    empty: { paddingHorizontal: space.xl, paddingVertical: space.lg },
    row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 64, paddingHorizontal: space.xl, paddingVertical: space.sm, overflow: 'hidden' },
    rowDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: p.line },
    who: { flex: 1, minWidth: 0, gap: 1 },
    label: { fontFamily: font.sans, fontSize: 14, lineHeight: 19, fontWeight: '600', color: p.fg },
    address: { fontFamily: font.mono, fontSize: 12, lineHeight: 16, color: p.faint },
    flow: { width: 120, alignItems: 'flex-end' },
    trade: { width: 190, alignItems: 'flex-end', gap: 4 },
    value: { fontFamily: font.mono, fontSize: 14, lineHeight: 18, fontWeight: '500', color: p.fg },
    tradeMeta: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    coin: { fontFamily: font.sans, fontSize: 12, lineHeight: 16, fontWeight: '500', color: p.fg2, flexShrink: 1 },
    ago: { fontFamily: font.mono, fontSize: 12, lineHeight: 16, color: p.muted, flexShrink: 0 },
    message: { width: 190, textAlign: 'right' },

    points: { flexDirection: 'row', gap: 32, paddingTop: space.xl, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: p.border },
    point: { flex: 1, gap: 6 },
    pointNumber: { fontFamily: font.mono, fontSize: 12, lineHeight: 16, color: p.mocha },
    pointTitle: { fontFamily: font.sans, fontSize: 15, lineHeight: 20, fontWeight: '600', color: p.fg },
    pointBody: { fontFamily: font.sans, fontSize: 13, lineHeight: 19, color: p.muted },

    panel: {
      flexGrow: 0,
      flexShrink: 0,
      width: 400,
      backgroundColor: p.surface,
      borderLeftWidth: StyleSheet.hairlineWidth,
      borderLeftColor: p.border,
    },
    panelRoomy: { width: 460 },
    panelContent: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 40, paddingVertical: 32 },
    panelContentRoomy: { paddingHorizontal: 56, paddingVertical: 40 },
    panelInner: { gap: space.md },
    panelTitle: { fontFamily: font.serif, fontSize: 32, lineHeight: 38, fontWeight: '400', color: p.fg, letterSpacing: -0.4 },
    panelLede: { fontFamily: font.sans, fontSize: 15, lineHeight: 22, color: p.muted, marginBottom: space.sm },
    note: { marginTop: space.xs },
  };
});
