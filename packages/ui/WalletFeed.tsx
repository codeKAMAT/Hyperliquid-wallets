import * as Clipboard from 'expo-clipboard';
import { Stack } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  ListRenderItemInfo,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { WalletConfig } from '@wallet-monitor/core/domain/config';
import { beginWalletOpen, perfFirstRow, perfHistory, perfHistoryPainted } from '@wallet-monitor/core/shared/perf';
import { presentFlow, type RuleSummary } from '@wallet-monitor/core/viewmodels/presenters';
import { useConnectionViewModel } from '@wallet-monitor/core/viewmodels/useConnectionViewModel';
import { WalletFeedViewModel, useWalletFeedViewModel } from '@wallet-monitor/core/viewmodels/useWalletFeedViewModel';
import {
  Banner,
  Button,
  CenterMessage,
  Chevron,
  ConnectionBanner,
  FillRow,
  FlowStrip,
  GapRow,
  Icon,
  PressureBar,
  ROW_HEIGHT,
  SideSegmented,
  StatusText,
  TABLE_ROW_HEIGHT,
  TradeTableHeader,
} from './components';
import { isGap, withGaps, type FeedRow } from './feed/feedRows';
import { useFreshKeys } from './feed/useFreshKeys';
import { useScrollPinning } from './feed/useScrollPinning';
import { useLayoutMode } from './responsive';
import { makeStyles, useTheme } from './ThemeProvider';
import { font, radius, space } from './theme';

/**
 * Wallet trade feed (view). State and actions come from useWalletFeedViewModel; list mechanics
 * live in hooks (scroll pinning, new-row detection). This component lays out the header, the
 * filters and the list, and records open/paint timings.
 */
export function WalletFeed({ wallet, embedded }: { wallet: WalletConfig; /** Inside a page that already shows the address (web wallet profile). */ embedded?: boolean }) {
  const t = useTheme();
  const styles = useStyles();
  const vm = useWalletFeedViewModel(wallet);
  const connection = useConnectionViewModel();
  const insets = useSafeAreaInsets();
  const { state, filtered, filters, actions, dayStart } = vm;
  // Desktop web shows the trades as a table; phones (and the native app) as the mobile list.
  const desktop = useLayoutMode() === 'desktop';
  const rowHeight = desktop ? TABLE_ROW_HEIGHT : ROW_HEIGHT;
  const filterKey = `${filters.appliedCoin}|${filters.side}`;

  // While the user reads older rows, new fills are counted, not inserted.
  const { listRef, items, newCount, onScroll, jumpToLatest } = useScrollPinning(filtered, rowHeight, filterKey);
  // Rows that just arrived get a brief highlight, so live changes are noticed.
  const freshKeys = useFreshKeys(items, filterKey);
  const rows = useMemo(() => withGaps(items, state.gaps), [items, state.gaps]);
  const flow = useMemo(() => (desktop ? presentFlow(state.fills) : null), [desktop, state.fills]);

  // ---- perf instrumentation (wallet open -> first row; API wait vs. render after response)
  const [perfId] = useState(() => beginWalletOpen(wallet.address, wallet.label));
  const [firstRowSeen, setFirstRowSeen] = useState(false);
  const firstRowSource = state.history === 'loaded' ? 'history' : 'snapshot';
  const onFirstRowLayout = useCallback(() => {
    perfFirstRow(perfId, firstRowSource);
    setFirstRowSeen(true);
  }, [perfId, firstRowSource]);
  useEffect(() => {
    const timing = state.historyTiming;
    // Not timed if history was loaded during an earlier visit.
    if (!timing || !perfHistory(perfId, timing)) return;
    // This effect runs after React committed the merged list; the next frame is when it is on screen.
    const raf = requestAnimationFrame(() => perfHistoryPainted(perfId));
    return () => cancelAnimationFrame(raf);
  }, [state.historyTiming, perfId]);

  const renderItem = useCallback(
    ({ item, index }: ListRenderItemInfo<FeedRow>) =>
      isGap(item) ? (
        <GapRow gap={item} height={rowHeight} />
      ) : (
        <FillRow
          fill={item}
          dayStart={dayStart}
          variant={desktop ? 'table' : 'list'}
          fresh={freshKeys.has(item.key)}
          onFirstLayout={index === 0 && !firstRowSeen ? onFirstRowLayout : undefined}
        />
      ),
    [dayStart, onFirstRowLayout, firstRowSeen, desktop, rowHeight, freshKeys],
  );

  // Stable header options: a new object every render would re-set navigation options ~10×/s.
  const screenOptions = useMemo(() => ({ title: wallet.label }), [wallet.label]);

  return (
    <View style={[t.common.screen, desktop && styles.screenDesktop, embedded && { backgroundColor: 'transparent' }]}>
      {embedded ? null : <Stack.Screen options={screenOptions} />}
      <ConnectionBanner banner={connection.banner} onRetry={connection.retryNow} />
      <View style={[styles.header, desktop && styles.headerDesktop]}>
        {embedded ? null : (
        <View style={[styles.addressPanel, desktop && styles.addressPanelDesktop]}>
          <View style={styles.addressHead}>
            <Text style={t.type.section}>Wallet address</Text>
            <CopyButton value={wallet.address} />
          </View>
          {/* Chunked for reading and comparing; the first and last groups are the ones people check.
              Copy (above) always copies the unbroken address. */}
          <View style={desktop && styles.addressBox}>
            <Text style={styles.addressText} accessibilityLabel={`Wallet address ${wallet.address}`}>
              {vm.addressChunks.map((chunk, i, all) => (
                <Text key={i} style={i === 1 || i === all.length - 1 ? styles.addressKey : undefined}>
                  {chunk}
                  {i < all.length - 1 ? ' ' : ''}
                </Text>
              ))}
            </Text>
          </View>
          <View style={styles.addressDivider} />
          <View style={styles.statusRow}>
            <StatusText tone={vm.status.tone} label={vm.status.label} />
            <Text style={t.type.meta}>{vm.lastTrade}</Text>
            {flow && flow.bars.length > 0 ? (
              <View style={styles.desktopFlow}>
                <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
                  <FlowStrip flow={flow} height={16} bar={3} gap={1.5} />
                </View>
                <PressureBar flow={flow} width={64} />
              </View>
            ) : null}
          </View>
          {vm.freshness ? <Text style={styles.freshness}>{vm.freshness}</Text> : null}
        </View>
        )}

        <View style={[styles.controls, desktop && styles.controlsDesktop]}>
          {vm.syncDetail ? (
            <Text style={[t.type.small, vm.syncDetail.isError && { color: t.palette.downText }]}>
              {vm.syncDetail.text}
              {vm.syncDetail.isError ? (
                <Text style={styles.inlineLink} onPress={actions.retrySync}>
                  {'  '}Retry now
                </Text>
              ) : null}
            </Text>
          ) : null}
          <AlertRuleRow rule={vm.rule} onPress={actions.openAlertRule} />
          <View style={styles.filters}>
            <View style={styles.search}>
              <Icon name="search" size={18} color={t.palette.muted} />
              <TextInput
                value={filters.coin}
                onChangeText={filters.setCoin}
                placeholder="Symbol, e.g. BTC"
                placeholderTextColor={t.palette.faint}
                selectionColor={t.palette.brand}
                autoCapitalize="characters"
                autoCorrect={false}
                spellCheck={false}
                maxLength={20}
                returnKeyType="search"
                clearButtonMode="while-editing"
                style={styles.input}
                accessibilityLabel="Filter by symbol"
              />
            </View>
            <SideSegmented value={filters.side} onChange={filters.setSide} />
          </View>
          <SymbolSuggestions symbols={filters.suggestions} current={filters.coin} onPick={filters.setCoin} />
        </View>
      </View>

      <View style={[styles.tapeWrap, desktop && styles.tapeWrapDesktop]}>
        <View style={[styles.countBar, desktop && styles.countBarDesktop]}>
          {desktop ? <Text style={styles.tapeTitle}>Trade tape</Text> : null}
          <Text style={t.type.small}>{vm.countText}</Text>
        </View>
        {desktop ? <TradeTableHeader /> : null}
        {vm.historyBanner ? <Banner tone="bad" text={vm.historyBanner} action={{ label: 'Retry', onPress: actions.retryHistory }} /> : null}
        <View style={{ flex: 1 }}>
          <FlatList
            ref={listRef}
            data={rows}
            keyExtractor={(r) => (isGap(r) ? r.id : r.key)}
            renderItem={renderItem}
            getItemLayout={(_, index) => ({ length: rowHeight, offset: rowHeight * index, index })}
            initialNumToRender={20}
            maxToRenderPerBatch={20}
            windowSize={11}
            removeClippedSubviews={Platform.OS === 'android'}
            onScroll={onScroll}
            scrollEventThrottle={64}
            keyboardDismissMode="on-drag"
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={<FeedEmpty view={vm.empty} onRetry={actions.retryHistory} />}
            ListFooterComponent={vm.footer ? <FeedFooter view={vm.footer} onLoadOlder={actions.loadOlder} /> : undefined}
            contentContainerStyle={{ paddingBottom: desktop ? space.md : insets.bottom + 16, flexGrow: rows.length === 0 ? 1 : undefined }}
          />
          {newCount > 0 ? (
            <Pressable onPress={jumpToLatest} style={styles.newPill} accessibilityRole="button" accessibilityLabel={`${newCount} new trades. Jump to latest`}>
              <Text style={styles.newPillText}>
                ↑ {newCount.toLocaleString()} new trade{newCount === 1 ? '' : 's'}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </View>
  );
}

function FeedEmpty({ view, onRetry }: { view: WalletFeedViewModel['empty']; onRetry: () => void }) {
  if (view.kind === 'loading') return <CenterMessage loading title={view.title} />;
  if (view.kind === 'message') return <CenterMessage title={view.title} body={view.body} />;
  return (
    <CenterMessage title={view.title} body={view.body ?? undefined}>
      <Button title="Try again" onPress={onRetry} style={{ marginTop: 12 }} />
    </CenterMessage>
  );
}

function FeedFooter({ view, onLoadOlder }: { view: NonNullable<WalletFeedViewModel['footer']>; onLoadOlder: () => void }) {
  const t = useTheme();
  const styles = useStyles();
  if (view.kind === 'loading') return <ActivityIndicator style={styles.footer} />;
  if (view.kind === 'note') return <Text style={[styles.footer, styles.footerText]}>{view.text}</Text>;
  return (
    <View style={styles.footer}>
      {view.error ? <Text style={[styles.footerText, !view.disabled && { color: t.palette.downText }]}>{view.error}</Text> : null}
      <Button title={view.title} kind="secondary" onPress={onLoadOlder} disabled={view.disabled} />
    </View>
  );
}

/** The wallet's alert rule as a tappable row, so setting or editing an alert is visible on the feed. */
function AlertRuleRow({ rule, onPress }: { rule: RuleSummary & { action: string }; onPress: () => void }) {
  const t = useTheme();
  const styles = useStyles();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        styles.ruleRow,
        rule.kind === 'on' && styles.ruleRowOn,
        (pressed || hovered) && styles.ruleRowPressed,
      ]}
      accessibilityRole="button"
      accessibilityLabel={`${rule.text}. ${rule.action}`}
    >
      <View style={[styles.ruleMark, rule.kind === 'on' ? styles.ruleMarkOn : rule.kind === 'paused' ? styles.ruleMarkPaused : null]} />
      <View style={styles.ruleBody}>
        <Text style={[styles.ruleText, rule.kind === 'none' && { color: t.palette.fg2 }]} numberOfLines={1}>
          {rule.text}
        </Text>
      </View>
      <Text style={styles.ruleAction}>{rule.action}</Text>
      <Chevron color={t.palette.muted} />
    </Pressable>
  );
}

/**
 * The wallet's most-traded symbols as one-tap filters (recognition over recall): no need to
 * remember or type a ticker. Tapping the active one clears the filter.
 */
function SymbolSuggestions({ symbols, current, onPick }: { symbols: readonly string[]; current: string; onPick: (coin: string) => void }) {
  const styles = useStyles();
  if (symbols.length < 2) return null;
  const active = current.trim().toUpperCase();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.suggestions}>
      <Text style={styles.suggestionsLabel}>Most traded</Text>
      {symbols.map((coin) => {
        const on = active === coin;
        return (
          <Pressable
            key={coin}
            onPress={() => onPick(on ? '' : coin)}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            accessibilityLabel={on ? `Clear ${coin} filter` : `Show only ${coin}`}
            hitSlop={4}
            style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
              styles.symbolChip,
              on && styles.symbolChipOn,
              (pressed || hovered) && !on && styles.symbolChipPressed,
            ]}
          >
            <Text style={[styles.symbolChipText, on && styles.symbolChipTextOn]}>{coin}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** Copies the full address; the label flips to "Copied" for a moment so the tap is confirmed. */
function CopyButton({ value }: { value: string }) {
  const t = useTheme();
  const styles = useStyles();
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const id = setTimeout(() => setCopied(false), 1600);
    return () => clearTimeout(id);
  }, [copied]);
  const copy = useCallback(() => {
    Clipboard.setStringAsync(value).then(
      () => setCopied(true),
      () => setCopied(false),
    );
  }, [value]);
  return (
    <Pressable
      onPress={copy}
      hitSlop={8}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [styles.copy, (pressed || hovered) && styles.copyPressed]}
      accessibilityRole="button"
      accessibilityLabel={copied ? 'Wallet address copied' : 'Copy wallet address'}
    >
      <Icon name={copied ? 'check' : 'copy'} size={15} color={copied ? t.palette.upText : t.palette.fg2} />
      <Text style={[styles.copyText, copied && { color: t.palette.upText }]}>{copied ? 'Copied' : 'Copy'}</Text>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => {
  const p = t.palette;
  return {
    screenDesktop: { maxWidth: 1440, width: '100%', alignSelf: 'center' },
    header: { paddingHorizontal: space.lg, paddingTop: space.md, paddingBottom: space.md, gap: space.sm, backgroundColor: p.bg },
    headerDesktop: { flexDirection: 'row', alignItems: 'stretch', gap: space.lg, paddingHorizontal: space.xl, paddingTop: space.xl, paddingBottom: space.lg },
    addressPanel: { ...t.common.panel, paddingHorizontal: space.md, paddingTop: 10, paddingBottom: space.md, gap: 6 },
    addressPanelDesktop: { flex: 1.15, minWidth: 0, paddingHorizontal: space.lg, paddingVertical: space.md, justifyContent: 'space-between' },
    controls: { gap: space.sm },
    controlsDesktop: { ...t.common.panel, flex: 1, minWidth: 0, padding: space.md, justifyContent: 'center' },
    addressHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 28 },
    addressBox: {
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: radius.md,
      backgroundColor: p.board,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
    },
    addressText: { fontFamily: font.mono, fontSize: 13, lineHeight: 19, color: p.fg2, fontVariant: ['tabular-nums'] },
    addressKey: { color: p.fg, fontWeight: '500' },
    desktopFlow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginLeft: 'auto' },
    suggestions: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 2 },
    suggestionsLabel: { fontFamily: font.sans, fontSize: 12, color: p.muted, marginRight: 2 },
    symbolChip: {
      height: 28,
      paddingHorizontal: 10,
      borderRadius: radius.pill,
      justifyContent: 'center',
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
      backgroundColor: p.surface,
    },
    symbolChipOn: { backgroundColor: p.fg, borderColor: p.fg },
    symbolChipPressed: { backgroundColor: p.board },
    symbolChipText: { fontFamily: font.mono, fontSize: 12, fontWeight: '500', color: p.fg2 },
    symbolChipTextOn: { color: p.bg },
    addressDivider: { ...t.common.divider, marginVertical: 4 },
    copy: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      height: 28,
      paddingHorizontal: 10,
      borderRadius: radius.pill,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
    },
    copyPressed: { backgroundColor: p.board },
    copyText: { fontFamily: font.sans, fontSize: 13, fontWeight: '500', color: p.fg2 },
    statusRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, flexWrap: 'wrap' },
    freshness: { fontFamily: font.sans, fontSize: 12, lineHeight: 16, fontWeight: '500', color: t.warnText },
    inlineLink: { color: p.fg, fontWeight: '600', textDecorationLine: 'underline' },
    ruleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      minHeight: 46,
      paddingLeft: space.md,
      paddingRight: space.md,
      borderRadius: radius.md,
      backgroundColor: p.board,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
    },
    ruleRowOn: { borderColor: p.brand, backgroundColor: p.accentTint },
    ruleRowPressed: { backgroundColor: p.raised },
    ruleMark: { width: 8, height: 8, borderRadius: 4, borderWidth: 1.5, borderColor: p.muted },
    ruleMarkOn: { backgroundColor: p.brand, borderColor: p.brand },
    ruleMarkPaused: { borderColor: p.muted, borderStyle: 'dashed' },
    ruleBody: { flex: 1, minWidth: 0 },
    ruleText: { fontFamily: font.sans, fontSize: 14.5, lineHeight: 20, fontWeight: '500', color: p.fg },
    ruleAction: { fontFamily: font.sans, fontSize: 13.5, fontWeight: '600', color: p.accentText },
    filters: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
    search: {
      flex: 1,
      minWidth: 0,
      height: 40,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingLeft: 10,
      borderRadius: radius.md,
      backgroundColor: p.board,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
    },
    input: {
      flex: 1,
      minWidth: 0,
      height: 40,
      paddingRight: space.md,
      paddingVertical: 0,
      fontFamily: font.mono,
      fontSize: 14,
      color: p.fg,
    },
    tapeWrap: { flex: 1 },
    tapeWrapDesktop: { ...t.common.panel, flex: 1, marginHorizontal: space.xl, marginBottom: space.xl, overflow: 'hidden' },
    countBar: {
      paddingHorizontal: space.lg,
      paddingVertical: 7,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
      backgroundColor: p.bg,
    },
    countBarDesktop: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: space.xl,
      paddingVertical: 11,
      borderTopWidth: 0,
      borderBottomWidth: 0,
      backgroundColor: p.surface,
    },
    tapeTitle: { fontFamily: font.sans, fontSize: 18, lineHeight: 24, fontWeight: '400', color: p.fg },
    footer: { padding: space.lg, gap: space.sm, alignItems: 'center' },
    footerText: { fontFamily: font.sans, fontSize: 12, lineHeight: 16, color: p.muted, textAlign: 'center' },
    newPill: {
      position: 'absolute',
      top: 10,
      alignSelf: 'center',
      backgroundColor: p.brand,
      borderRadius: radius.pill,
      paddingHorizontal: 14,
      paddingVertical: 8,
      shadowColor: p.shadow,
      shadowOpacity: t.scheme === 'dark' ? 0.4 : 0.18,
      shadowRadius: 6,
      shadowOffset: { width: 0, height: 2 },
      elevation: 4,
    },
    newPillText: { fontFamily: font.sans, color: p.onBrand, fontWeight: '600', fontSize: 13 },
  };
});
