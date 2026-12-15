import { fmtCompact, fmtPrice } from '@wallet-monitor/core/saas/format';
import { type TapeFill, useLiveTape } from '@wallet-monitor/core/saas/live';
import { useNow } from '@wallet-monitor/core/state/hooks';
import { formatAgo, formatTime } from '@wallet-monitor/core/shared/format';
import React, { memo, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SideTag } from '../components';
import { Badge } from '../ds/Badge';
import { Button } from '../ds/Button';
import { EmptyState } from '../ds/Feedback';
import { PageHeader } from '../ds/Surface';
import { Pills } from '../ds/Tabs';
import { Spoken } from '../ds/VisuallyHidden';
import { EntranceFlash } from '../motion';
import { useBreakpoint } from '../responsive';
import { makeStyles, useTheme } from '../ThemeProvider';
import { radius, sideTint, space } from '../theme';
import { FixedPage, useNav } from './Page';
import { CoinGlyph } from './parts';

type PressState = { pressed: boolean; hovered?: boolean };
type MinSize = '0' | '10000' | '100000' | '1000000';

/**
 * Every fill from every streamed wallet in one tape. Pause freezes the list (new prints are
 * counted, not inserted) so a row never moves under the reader's eyes (change blindness).
 */
export default function LiveTape() {
  const t = useTheme();
  const styles = useStyles();
  const nav = useNav();
  const now = useNow();
  const { fills, wallets } = useLiveTape(500);
  const [who, setWho] = useState<string>('all');
  const [side, setSide] = useState<'all' | 'B' | 'A'>('all');
  const [min, setMin] = useState<MinSize>('0');
  const [frozen, setFrozen] = useState<readonly TapeFill[] | null>(null);
  const { atLeast } = useBreakpoint();

  const { shown, pending } = useMemo(() => {
    const keep = (f: TapeFill) => (who === 'all' || f.address === who) && (side === 'all' || f.side === side) && f.usd >= Number(min);
    const since = frozen?.[0]?.time ?? 0;
    return {
      shown: (frozen ?? fills).filter(keep),
      pending: frozen ? fills.filter((f) => f.time > since && keep(f)).length : 0,
    };
  }, [frozen, fills, who, side, min]);
  const buyUsd = shown.reduce((s, f) => s + (f.side === 'B' ? f.usd : 0), 0);
  const sellUsd = shown.reduce((s, f) => s + (f.side === 'A' ? f.usd : 0), 0);

  return (
    <FixedPage>
      <PageHeader
        title="Live tape"
        description="Fills from the live desk as Hyperliquid reports them. Filter by wallet, side or size; pause to read without rows moving."
        actions={<Button label={frozen ? `Resume${pending ? ` · ${pending} new` : ''}` : 'Pause'} icon={frozen ? 'play' : 'pause'} variant={frozen ? 'primary' : 'secondary'} onPress={() => setFrozen(frozen ? null : fills)} />}
      />
      <View style={styles.filters}>
        <Pills size="sm" options={[{ value: 'all', label: 'All wallets' }, ...wallets.map((w) => ({ value: w.address, label: w.label }))]} value={who} onChange={setWho} accessibilityLabel="Wallet" />
        <Pills
          size="sm"
          options={[
            { value: 'all', label: 'Both sides' },
            { value: 'B', label: 'Buys' },
            { value: 'A', label: 'Sells' },
          ]}
          value={side}
          onChange={setSide}
          accessibilityLabel="Side"
        />
        <Pills
          size="sm"
          options={[
            { value: '0', label: 'Any size' },
            { value: '10000', label: '≥ $10K' },
            { value: '100000', label: '≥ $100K' },
            { value: '1000000', label: '≥ $1M' },
          ]}
          value={min}
          onChange={setMin}
          accessibilityLabel="Minimum size"
        />
      </View>
      <View style={styles.summary}>
        <Badge label={frozen ? 'Paused' : 'Streaming'} tone={frozen ? 'warn' : 'up'} dot />
        <Text style={t.type.meta}>
          {shown.length} fills · <Text style={{ color: t.palette.upText }}>${fmtCompact(buyUsd)} bought</Text> · <Text style={{ color: t.palette.downText }}>${fmtCompact(sellUsd)} sold</Text>
        </Text>
      </View>
      <View style={[t.common.panel, styles.table]}>
        {atLeast('md') ? (
          <View style={styles.head}>
            <Text style={[styles.th, { width: 76 }]}>Time</Text>
            <Text style={[styles.th, { width: 56 }]}>Side</Text>
            <Text style={[styles.th, { flex: 1.2 }]}>Market</Text>
            <Text style={[styles.th, { flex: 1.2 }]}>Wallet</Text>
            <Text style={[styles.th, { flex: 1, textAlign: 'right' }]}>Size @ price</Text>
            <Text style={[styles.th, { flex: 1, textAlign: 'right' }]}>Notional</Text>
          </View>
        ) : null}
        <FlatList
          data={shown}
          keyExtractor={(f) => `${f.address}${f.key}`}
          renderItem={({ item }) => <TapeRow f={item} now={now} wide={atLeast('md')} onPress={() => nav.go(`/wallets/${item.address}`)} />}
          initialNumToRender={30}
          windowSize={9}
          ListEmptyComponent={<EmptyState icon="bolt" title={fills.length ? 'No fills match these filters' : 'Waiting for the first fills…'} body={fills.length ? 'Loosen a filter to see more of the tape.' : 'The live desk loads recent history, then streams new trades as they happen.'} />}
        />
      </View>
    </FixedPage>
  );
}

const TapeRow = memo(function TapeRow({ f, now, wide, onPress }: { f: TapeFill; now: number; wide: boolean; onPress: () => void }) {
  const t = useTheme();
  const styles = useStyles();
  const fresh = now - f.time < 20_000;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="link"
      style={({ hovered }: PressState) => [styles.row, hovered && { backgroundColor: t.palette.board }]}
    >
      {fresh ? <EntranceFlash color={sideTint(t.palette, f.side)} /> : null}
      <Spoken text={`${f.label} ${f.side === 'B' ? 'bought' : 'sold'} ${f.sz} ${f.coin} for ${f.notionalText} at ${formatTime(f.time)}`} style={styles.rowBody}>
        {wide ? (
          <>
            <Text style={[t.type.figureMeta, { width: 76 }]}>{formatTime(f.time)}</Text>
            <View style={{ width: 56 }}>
              <SideTag side={f.side} />
            </View>
            <View style={{ flex: 1.2, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <CoinGlyph coin={f.coin} size={22} />
              <Text style={[t.type.label, { color: t.palette.fg }]} numberOfLines={1}>
                {f.coin}
              </Text>
              {f.liquidation ? <Badge label="Liq" tone="down" /> : null}
            </View>
            <Text style={[t.type.label, { flex: 1.2 }]} numberOfLines={1}>
              {f.label}
            </Text>
            <Text style={[t.type.figureMeta, { flex: 1, textAlign: 'right' }]} numberOfLines={1}>
              {f.sz} @ {fmtPrice(Number(f.px))}
            </Text>
            <Text style={[t.type.figure, { flex: 1, textAlign: 'right', fontSize: 14 }]}>{f.notionalText}</Text>
          </>
        ) : (
          <>
            <SideTag side={f.side} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[t.type.label, { color: t.palette.fg }]} numberOfLines={1}>
                {f.coin} · {f.label}
              </Text>
              <Text style={t.type.figureMeta}>
                {f.sz} @ {fmtPrice(Number(f.px))}
              </Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={t.type.figure}>{f.notionalText}</Text>
              <Text style={t.type.figureMeta}>{formatAgo(f.time, now)}</Text>
            </View>
          </>
        )}
      </Spoken>
    </Pressable>
  );
});

const useStyles = makeStyles((t) => ({
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginBottom: space.md },
  summary: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginBottom: space.md, flexWrap: 'wrap' },
  table: { flex: 1, overflow: 'hidden', borderBottomLeftRadius: 0, borderBottomRightRadius: 0, borderRadius: radius.lg },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.lg, paddingHorizontal: space.xl, height: 36, backgroundColor: t.palette.board, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.palette.border },
  th: { ...t.type.section, fontSize: 10.5 },
  rowBody: { flex: 1, alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', gap: space.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.lg, paddingHorizontal: space.xl, height: 48, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.palette.line, overflow: 'hidden' },
}));
