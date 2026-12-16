import { fmtCompact, fmtPrice, shortAddr } from '@wallet-monitor/core/saas/format';
import { type TapeFill, useLiveTape } from '@wallet-monitor/core/saas/live';
import { useWorkspace } from '@wallet-monitor/core/saas/workspace';
import { useNow } from '@wallet-monitor/core/state/hooks';
import { formatAgo, formatDateTime, formatTime } from '@wallet-monitor/core/shared/format';
import React, { memo, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SideTag } from '../components';
import { Badge } from '../ds/Badge';
import { Button } from '../ds/Button';
import { EmptyState } from '../ds/Feedback';
import { TextField } from '../ds/Field';
import { Dialog, useToast } from '../ds/Overlay';
import { KeyValue, PageHeader } from '../ds/Surface';
import { Pills } from '../ds/Tabs';
import { Spoken } from '../ds/VisuallyHidden';
import { EntranceFlash } from '../motion';
import { useBreakpoint } from '../responsive';
import { makeStyles, useTheme } from '../ThemeProvider';
import { radius, sideTint, space } from '../theme';
import { FixedPage, useNav } from './Page';
import { CoinGlyph, CopyButton, Money, downloadCsv, walletName } from './parts';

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
  const toast = useToast();
  const now = useNow();
  const { state } = useWorkspace();
  const { fills, wallets } = useLiveTape(500);
  const [who, setWho] = useState<string>('all');
  const [side, setSide] = useState<'all' | 'B' | 'A'>('all');
  const [min, setMin] = useState<MinSize>('0');
  const [coin, setCoin] = useState('');
  const [frozen, setFrozen] = useState<readonly TapeFill[] | null>(null);
  const [inspect, setInspect] = useState<TapeFill | null>(null);
  const { atLeast } = useBreakpoint();
  const compact = state.prefs.density === 'compact';

  const topCoins = useMemo(() => {
    const counts = new Map<string, number>();
    for (const f of fills) counts.set(f.coin, (counts.get(f.coin) ?? 0) + 1);
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([c]) => c);
  }, [fills]);

  const { shown, pending } = useMemo(() => {
    const q = coin.trim().toUpperCase();
    const keep = (f: TapeFill) =>
      (who === 'all' || f.address === who) &&
      (side === 'all' || f.side === side) &&
      f.usd >= Number(min) &&
      (!q || f.coin.toUpperCase().includes(q));
    const since = frozen?.[0]?.time ?? 0;
    return {
      shown: (frozen ?? fills).filter(keep),
      pending: frozen ? fills.filter((f) => f.time > since && keep(f)).length : 0,
    };
  }, [frozen, fills, who, side, min, coin]);
  const buyUsd = shown.reduce((s, f) => s + (f.side === 'B' ? f.usd : 0), 0);
  const sellUsd = shown.reduce((s, f) => s + (f.side === 'A' ? f.usd : 0), 0);

  const exportCsv = () => {
    const ok = downloadCsv(
      `wake-live-tape-${new Date().toISOString().slice(0, 10)}.csv`,
      ['time_utc', 'wallet', 'address', 'coin', 'side', 'size', 'price', 'notional_usd', 'direction', 'closed_pnl', 'fee', 'hash'],
      shown.map((f) => [
        new Date(f.time).toISOString(),
        walletName(f.address, state.walletAliases),
        f.address,
        f.coin,
        f.side === 'B' ? 'buy' : 'sell',
        f.sz,
        f.px,
        f.usd.toFixed(2),
        f.dir,
        f.closedPnl,
        f.fee,
        f.hash,
      ]),
    );
    toast.show({ title: ok ? `Exported ${shown.length} fills` : 'Export is available on web' });
  };

  return (
    <FixedPage>
      <PageHeader
        eyebrow="Monitor"
        title="Live tape"
        description="Fills from the live desk as Hyperliquid reports them. Filter by wallet, market, side or size; click any row to inspect."
        actions={
          <>
            <Button label="Export CSV" icon="download" variant="secondary" disabled={shown.length === 0} onPress={exportCsv} />
            <Button label={frozen ? `Resume${pending ? ` · ${pending} new` : ''}` : 'Pause'} icon={frozen ? 'play' : 'pause'} variant={frozen ? 'primary' : 'secondary'} onPress={() => setFrozen(frozen ? null : fills)} />
          </>
        }
      />
      <View style={styles.filters}>
        <TextField size="sm" value={coin} onChangeText={setCoin} placeholder="Filter coin (e.g. BTC)" icon="search" autoCapitalize="characters" style={{ width: atLeast('sm') ? 200 : '100%' }} />
        <Pills size="sm" scrollable options={[{ value: 'all', label: 'All wallets' }, ...wallets.map((w) => ({ value: w.address, label: walletName(w.address, state.walletAliases) }))]} value={who} onChange={setWho} accessibilityLabel="Wallet" />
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
      {topCoins.length > 0 ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: space.sm }}>
          <Text style={t.type.small}>Active coins:</Text>
          {topCoins.map((c) => {
            const on = coin.trim().toUpperCase() === c;
            return <Button key={c} label={c} size="sm" variant={on ? 'primary' : 'subtle'} onPress={() => setCoin(on ? '' : c)} />;
          })}
          {coin ? <Button label="Clear" size="sm" variant="ghost" onPress={() => setCoin('')} /> : null}
        </View>
      ) : null}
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
          renderItem={({ item }) => (
            <TapeRow
              f={item}
              displayName={walletName(item.address, state.walletAliases)}
              now={now}
              wide={atLeast('md')}
              compact={compact}
              onPress={() => setInspect(item)}
            />
          )}
          initialNumToRender={30}
          windowSize={9}
          ListEmptyComponent={<EmptyState icon="bolt" title={fills.length ? 'No fills match these filters' : 'Waiting for the first fills…'} body={fills.length ? 'Loosen a filter to see more of the tape.' : 'The live desk loads recent history, then streams new trades as they happen.'} />}
        />
      </View>
      <Dialog
        open={!!inspect}
        onClose={() => setInspect(null)}
        title={inspect ? `${inspect.coin} ${inspect.side === 'B' ? 'Buy' : 'Sell'} · ${inspect.notionalText}` : ''}
        description={inspect ? `${walletName(inspect.address, state.walletAliases)} · ${formatDateTime(inspect.time, now)}` : undefined}
        footer={
          inspect ? (
            <>
              <Button label="Close" variant="ghost" onPress={() => setInspect(null)} />
              <Button
                label={`${inspect.coin} market`}
                variant="secondary"
                icon="markets"
                onPress={() => {
                  const targetCoin = inspect.coin;
                  setInspect(null);
                  nav.go(`/markets/${encodeURIComponent(targetCoin)}`);
                }}
              />
              <Button
                label="Open wallet"
                icon="wallet"
                onPress={() => {
                  const addr = inspect.address;
                  setInspect(null);
                  nav.go(`/wallets/${addr}`);
                }}
              />
            </>
          ) : null
        }
      >
        {inspect ? (
          <View style={{ gap: 4 }}>
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
              <SideTag side={inspect.side} />
              {inspect.dir ? <Badge label={inspect.dir} /> : null}
              {inspect.liquidation ? <Badge label="Liquidation" tone="down" /> : null}
              {inspect.crossed ? <Badge label="Taker" tone="brand" /> : <Badge label="Maker" />}
            </View>
            <KeyValue label="Wallet" value={`${walletName(inspect.address, state.walletAliases)} (${shortAddr(inspect.address)})`} />
            <KeyValue label="Size" value={`${inspect.sz} ${inspect.coin}`} mono />
            <KeyValue label="Execution price" value={fmtPrice(Number(inspect.px))} mono />
            <KeyValue label="Notional (size × price)" value={inspect.notionalText} mono />
            {Number(inspect.closedPnl) !== 0 ? (
              <KeyValue label="Closed PnL">
                <Money value={Number(inspect.closedPnl)} size={13} strong />
              </KeyValue>
            ) : null}
            {inspect.fee ? <KeyValue label="Fee" value={`${inspect.fee} ${inspect.feeToken || 'USDC'}`} mono /> : null}
            <KeyValue label="Tx hash">
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Text style={t.type.figureMeta}>{shortAddr(inspect.hash, 8, 6)}</Text>
                <CopyButton value={inspect.hash} what="Tx hash" label="" />
              </View>
            </KeyValue>
          </View>
        ) : null}
      </Dialog>
    </FixedPage>
  );
}

const TapeRow = memo(function TapeRow({ f, displayName, now, wide, compact, onPress }: { f: TapeFill; displayName: string; now: number; wide: boolean; compact: boolean; onPress: () => void }) {
  const t = useTheme();
  const styles = useStyles();
  const fresh = now - f.time < 20_000;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ hovered }: PressState) => [styles.row, compact && { height: 40 }, hovered && { backgroundColor: t.palette.board }]}
    >
      {fresh ? <EntranceFlash color={sideTint(t.palette, f.side)} /> : null}
      <Spoken text={`${displayName} ${f.side === 'B' ? 'bought' : 'sold'} ${f.sz} ${f.coin} for ${f.notionalText} at ${formatTime(f.time)}`} style={styles.rowBody}>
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
              {displayName}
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
                {f.coin} · {displayName}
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
  filters: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm, marginBottom: space.md },
  summary: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginBottom: space.md, flexWrap: 'wrap' },
  table: { flex: 1, overflow: 'hidden', borderBottomLeftRadius: 0, borderBottomRightRadius: 0, borderRadius: radius.lg },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.lg, paddingHorizontal: space.xl, height: 36, backgroundColor: t.palette.board, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.palette.border },
  th: { ...t.type.section, fontSize: 10.5 },
  rowBody: { flex: 1, alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', gap: space.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.lg, paddingHorizontal: space.xl, height: 48, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.palette.line, overflow: 'hidden' },
}));
