import { fmtCompact, fmtNum, fmtPct, fmtPrice, fmtUsd } from '@wallet-monitor/core/saas/format';
import { useUniverse } from '@wallet-monitor/core/saas/market';
import { ASSET_CLASSES, ASSET_CLASS_LABEL, type AssetClass, type AssetKind, assetInfo, displaySymbol } from '@wallet-monitor/core/trade/assets';
import { useMarks } from '@wallet-monitor/core/trade/engine';
import { type FillReason, type PaperPosition, type Side, liquidationPx, roe, summarize } from '@wallet-monitor/core/trade/paper';
import { usePaper } from '@wallet-monitor/core/trade/store';
import { useNow } from '@wallet-monitor/core/state/hooks';
import { formatAgo } from '@wallet-monitor/core/shared/format';
import React, { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Icon } from '../../components';
import { Badge, type BadgeTone, Delta } from '../../ds/Badge';
import { Button } from '../../ds/Button';
import { Callout, EmptyState } from '../../ds/Feedback';
import { RadioCards, TextField } from '../../ds/Field';
import { Dialog, Menu, useToast } from '../../ds/Overlay';
import { Card, KeyValue } from '../../ds/Surface';
import { Cell, DataTable } from '../../ds/Table';
import { Pills, Tabs } from '../../ds/Tabs';
import { font, radius, space } from '../../theme';
import { useBreakpoint } from '../../responsive';
import { useTheme } from '../../ThemeProvider';
import { CoinGlyph, Money } from '../parts';

type PressState = { pressed: boolean; hovered?: boolean; focused?: boolean };

/** Solid fill behind white text for "Long": a deeper green than the chart's, so labels clear 4.5:1. */
export const LONG_SOLID = '#25803f';

const focusRing = (color: string) => ({ outlineStyle: 'solid', outlineWidth: 2, outlineColor: color, outlineOffset: 2 }) as object;

// ------------------------------------------------------------------ identity

const KIND_TONE: Readonly<Record<AssetKind, BadgeTone>> = { Crypto: 'neutral', Stock: 'violet', Index: 'brand', ETF: 'brand', Commodity: 'warn', FX: 'up' };

export function AssetBadge({ coin }: { coin: string }) {
  const a = assetInfo(coin);
  return <Badge label={a.kind} tone={KIND_TONE[a.kind]} />;
}

/** Glyph, ticker and full name: how a market is named everywhere in the trade screens. */
export function MarketTitle({ coin, size = 28, badge = true }: { coin: string; size?: number; badge?: boolean }) {
  const t = useTheme();
  const a = assetInfo(coin);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 0 }}>
      <CoinGlyph coin={a.symbol} size={size} />
      <View style={{ minWidth: 0, flexShrink: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Text style={[t.type.label, { color: t.palette.fg, fontWeight: '600' }]} numberOfLines={1}>
            {a.symbol}
          </Text>
          {badge && a.cls !== 'crypto' ? <AssetBadge coin={coin} /> : null}
        </View>
        <Text style={t.type.small} numberOfLines={1}>
          {a.name}
        </Text>
      </View>
    </View>
  );
}

/** "Paper" marker on anything that moves simulated money. Honest by default. */
export function PaperBadge() {
  return <Badge label="Paper account" tone="warn" icon="info" />;
}

// ------------------------------------------------------------------ ticket controls

/** Long / short as one radio group with filled, colour-coded choices (and words, not just colour). */
export function SideToggle({ value, onChange }: { value: Side; onChange: (s: Side) => void }) {
  const t = useTheme();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="Direction" style={{ flexDirection: 'row', gap: 4, padding: 3, borderRadius: radius.md, backgroundColor: t.palette.board }}>
      {(['long', 'short'] as const).map((s) => {
        const sel = value === s;
        const solid = s === 'long' ? LONG_SOLID : t.palette.downSolid;
        return (
          <Pressable
            key={s}
            onPress={() => onChange(s)}
            accessibilityRole="radio"
            accessibilityState={{ checked: sel }}
            aria-checked={sel}
            style={({ hovered, focused }: PressState) => [
              { flex: 1, height: 36, borderRadius: radius.md - 2, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6 },
              sel ? { backgroundColor: solid } : hovered ? { backgroundColor: t.palette.raised } : null,
              focused && focusRing(t.palette.brand),
            ]}
          >
            <Icon name={s === 'long' ? 'trendUp' : 'trendDown'} size={16} color={sel ? '#ffffff' : s === 'long' ? t.palette.upText : t.palette.downText} />
            <Text style={{ fontFamily: font.sans, fontSize: 14, fontWeight: '600', color: sel ? '#ffffff' : t.palette.fg2 }}>{s === 'long' ? 'Long' : 'Short'}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** The ticket's confirm button, in the colour of the side it sends. */
export function SideSubmit({ side, label, onPress, disabled }: { side: Side; label: string; onPress: () => void; disabled?: boolean }) {
  const t = useTheme();
  const solid = side === 'long' ? LONG_SOLID : t.palette.downSolid;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      style={({ hovered, pressed, focused }: PressState) => [
        { height: 44, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: solid },
        (hovered || pressed) && !disabled && { opacity: 0.9 },
        disabled && { opacity: 0.45 },
        focused && focusRing(t.palette.brand),
      ]}
    >
      <Text style={{ fontFamily: font.sans, fontSize: 15, fontWeight: '600', color: '#ffffff' }}>{label}</Text>
    </Pressable>
  );
}

/** Seven steps at most, so the ladder fits the ticket without scrolling; the market's max is always last. */
const LEVELS = [1, 2, 3, 5, 10, 20, 50];

export function leverageOptions(max: number): number[] {
  const list = LEVELS.filter((x) => x < max);
  return [...list, max];
}

export function LeverageChips({ value, max, onChange }: { value: number; max: number; onChange: (v: number) => void }) {
  return (
    <Pills
      size="sm"
      full
      options={leverageOptions(max).map((x) => ({ value: String(x), label: `${x}×` }))}
      value={String(value)}
      onChange={(v) => onChange(Number(v))}
      accessibilityLabel="Leverage"
    />
  );
}

// ------------------------------------------------------------------ market picker

/** Every market on both venues, searchable and filtered by asset class, busiest first. */
export function MarketPicker({ open, onClose, onPick, current }: { open: boolean; onClose: () => void; onPick: (coin: string) => void; current?: string }) {
  const t = useTheme();
  const u = useUniverse();
  const [q, setQ] = useState('');
  const [cls, setCls] = useState<AssetClass | 'all'>('all');
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (u.data ?? [])
      .filter((m) => {
        const a = assetInfo(m.coin);
        if (cls !== 'all' && a.cls !== cls) return false;
        return !s || a.symbol.toLowerCase().includes(s) || a.name.toLowerCase().includes(s);
      })
      .sort((x, y) => y.volume24h - x.volume24h)
      .slice(0, 80);
  }, [u.data, q, cls]);

  return (
    <Dialog open={open} onClose={onClose} title="Choose a market" description="Crypto, US stocks, indices, commodities and FX. Every market is a perpetual that trades 24/7." width={600}>
      <View style={{ gap: space.md }}>
        <TextField size="sm" icon="search" placeholder="Search NVDA, gold, bitcoin…" value={q} onChangeText={setQ} autoFocus autoCapitalize="none" />
        <Pills
          size="sm"
          scrollable
          options={[{ value: 'all' as const, label: 'All' }, ...ASSET_CLASSES.map((c) => ({ value: c, label: ASSET_CLASS_LABEL[c] }))]}
          value={cls}
          onChange={setCls}
          accessibilityLabel="Asset class"
        />
        <View style={{ marginHorizontal: -space.sm }}>
          {!u.data ? (
            <Text style={[t.type.meta, { padding: space.md }]}>Loading markets…</Text>
          ) : rows.length === 0 ? (
            <EmptyState compact icon="search" title="No markets match" body="Try a ticker like TSLA, or a name like silver." />
          ) : (
            rows.map((m) => (
              <Pressable
                key={m.coin}
                onPress={() => {
                  onPick(m.coin);
                  onClose();
                }}
                accessibilityRole="button"
                accessibilityLabel={`${assetInfo(m.coin).symbol}, ${assetInfo(m.coin).name}, ${fmtPrice(m.markPx)}, ${fmtPct(m.change24h, { sign: true })}`}
                accessibilityState={{ selected: m.coin === current }}
                style={({ hovered, focused }: PressState) => [
                  { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.sm, paddingVertical: 8, borderRadius: radius.md },
                  (hovered || m.coin === current) && { backgroundColor: t.palette.board },
                  focused && focusRing(t.palette.brand),
                ]}
              >
                <View style={{ flex: 1, minWidth: 0 }}>
                  <MarketTitle coin={m.coin} size={28} />
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={[t.type.figure, { fontSize: 13.5 }]}>{fmtPrice(m.markPx)}</Text>
                  <Text style={t.type.figureMeta}>${fmtCompact(m.volume24h)} vol</Text>
                </View>
                <View style={{ width: 72, alignItems: 'flex-end' }}>
                  <Delta value={m.change24h} arrow={false} />
                </View>
              </Pressable>
            ))
          )}
        </View>
      </View>
    </Dialog>
  );
}

// ------------------------------------------------------------------ positions, orders, history

const REASON_LABEL: Readonly<Record<FillReason, string>> = {
  market: 'Market',
  limit: 'Limit',
  close: 'Close',
  'take-profit': 'Take profit',
  'stop-loss': 'Stop loss',
  liquidation: 'Liquidation',
  copy: 'Copy',
};
const REASON_TONE: Readonly<Record<FillReason, BadgeTone>> = {
  market: 'neutral',
  limit: 'neutral',
  close: 'neutral',
  'take-profit': 'up',
  'stop-loss': 'warn',
  liquidation: 'down',
  copy: 'violet',
};

function sizeText(size: number, coin?: string): string {
  const dp = size >= 1_000 ? 0 : size >= 100 ? 2 : size >= 1 ? 3 : 5;
  return coin ? `${fmtNum(size, dp)} ${displaySymbol(coin)}` : fmtNum(size, dp);
}

type PanelTab = 'positions' | 'orders' | 'history';

/**
 * The paper account's working set: open positions (close, partial close, TP/SL), resting
 * orders (cancel) and the trade history. Used by the terminal and the portfolio.
 */
export function PositionsPanel({ onOpenMarket, highlight, initialTab = 'positions' }: { onOpenMarket?: (coin: string) => void; highlight?: string; initialTab?: PanelTab }) {
  const t = useTheme();
  const toast = useToast();
  const now = useNow();
  const { atLeast } = useBreakpoint();
  const { state, paper } = usePaper();
  const { marks } = useMarks();
  const [tab, setTab] = useState<PanelTab>(initialTab);
  const [tpsl, setTpsl] = useState<PaperPosition | null>(null);
  const a = state.account;
  const s = summarize(a, marks);

  const close = (p: PaperPosition, fraction = 1) => {
    const px = marks[p.coin]?.px;
    if (!px) return toast.show({ title: 'No live price yet', body: 'Try again in a moment.', tone: 'bad' });
    const r = paper.close(p.id, px, fraction);
    toast.show(r.ok ? { title: r.message ?? 'Closed' } : { title: 'Couldn’t close', body: r.error, tone: 'bad' });
  };

  return (
    <Card padded={false}>
      <View style={{ paddingHorizontal: atLeast('sm') ? space.xl : space.lg, paddingTop: space.sm }}>
        <Tabs
          tabs={[
            { value: 'positions', label: 'Positions', count: a.positions.length },
            { value: 'orders', label: 'Open orders', count: a.orders.length },
            { value: 'history', label: 'Trade history' },
          ]}
          value={tab}
          onChange={setTab}
          accessibilityLabel="Account activity"
          trailing={
            tab === 'positions' && a.positions.length > 1 ? (
              <Button
                label="Close all"
                size="sm"
                variant="ghost"
                flush="end"
                style={{ alignSelf: 'center' }}
                onPress={() => {
                  const r = paper.closeAll(marks);
                  toast.show(r.ok ? { title: r.message ?? 'Closed' } : { title: 'Nothing closed', body: r.error, tone: 'bad' });
                }}
              />
            ) : null
          }
        />
      </View>

      {tab === 'positions' ? (
        <DataTable
          rows={a.positions}
          keyOf={(p) => p.id}
          onRowPress={onOpenMarket ? (p) => onOpenMarket(p.coin) : undefined}
          rowLabel={(p) => `${p.side} ${displaySymbol(p.coin)} ${p.leverage.toFixed(1)}×, open in terminal`}
          empty={<EmptyState compact icon="trade" title="No open positions" body="Open one from the ticket. Paper trades are free and price against live markets." />}
          columns={[
            {
              key: 'm',
              header: 'Market',
              flex: 1.8,
              render: (p) => (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minWidth: 0 }}>
                  <CoinGlyph coin={displaySymbol(p.coin)} size={24} />
                  <View style={{ minWidth: 0 }}>
                    <Text style={[t.type.label, { color: t.palette.fg, fontWeight: '600' }]} numberOfLines={1}>
                      {displaySymbol(p.coin)}
                      {highlight === p.coin ? ' •' : ''}
                    </Text>
                    <View style={{ flexDirection: 'row', gap: 4, alignItems: 'center' }}>
                      <Text style={[t.type.small, { color: p.side === 'long' ? t.palette.upText : t.palette.downText, fontWeight: '600' }]}>{p.side === 'long' ? 'Long' : 'Short'}</Text>
                      <Text style={t.type.small}>{`${p.leverage.toFixed(p.leverage % 1 ? 1 : 0)}×`}</Text>
                      {p.source.kind === 'copy' ? <Badge label="Copy" tone="violet" /> : null}
                    </View>
                  </View>
                </View>
              ),
            },
            {
              key: 's',
              header: 'Size',
              align: 'right',
              render: (p) => (
                <View style={{ alignItems: 'flex-end' }}>
                  <Cell mono>{sizeText(p.size)}</Cell>
                  <Text style={t.type.figureMeta}>{fmtUsd(p.size * (marks[p.coin]?.px ?? p.entryPx), { compact: true })}</Text>
                </View>
              ),
            },
            { key: 'e', header: 'Entry', align: 'right', hideBelow: 'sm', render: (p) => <Cell mono>{fmtPrice(p.entryPx)}</Cell> },
            { key: 'k', header: 'Mark', align: 'right', hideBelow: 'md', render: (p) => <Cell mono>{fmtPrice(marks[p.coin]?.px ?? NaN)}</Cell> },
            { key: 'l', header: 'Liq. price', align: 'right', hideBelow: 'md', render: (p) => <Cell mono color={t.palette.downText}>{fmtPrice(liquidationPx(p.side, p.entryPx, p.leverage, p.mmr))}</Cell> },
            {
              key: 'u',
              header: 'PnL (ROE)',
              align: 'right',
              render: (p) => {
                const px = marks[p.coin]?.px ?? p.entryPx;
                const pnl = p.side === 'long' ? p.size * (px - p.entryPx) : p.size * (p.entryPx - px);
                return (
                  <View style={{ alignItems: 'flex-end' }}>
                    <Money value={pnl} />
                    <Text style={[t.type.figureMeta, { color: pnl >= 0 ? t.palette.upText : t.palette.downText }]}>{fmtPct(roe(p, px), { sign: true, dp: 1 })}</Text>
                  </View>
                );
              },
            },
            {
              key: 'tp',
              header: 'TP / SL',
              align: 'right',
              hideBelow: 'lg',
              render: (p) => <Cell mono muted={p.takeProfit === null && p.stopLoss === null}>{`${p.takeProfit ? fmtPrice(p.takeProfit) : '—'} / ${p.stopLoss ? fmtPrice(p.stopLoss) : '—'}`}</Cell>,
            },
            {
              key: 'x',
              header: '',
              width: 102,
              align: 'right',
              interactive: true,
              render: (p) => (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
                  <Button label="Close" size="sm" variant="secondary" onPress={() => close(p)} accessibilityHint={`Closes the whole ${displaySymbol(p.coin)} position at market`} />
                  <Menu
                    width={210}
                    trigger={(open) => <Button label={`More actions for ${displaySymbol(p.coin)}`} icon="more" iconOnly size="sm" variant="ghost" onPress={open} />}
                    items={[
                      { label: 'Close half', icon: 'percent', onPress: () => close(p, 0.5) },
                      { label: 'Take profit / stop loss', icon: 'target', onPress: () => setTpsl(p) },
                      ...(onOpenMarket ? [{ label: 'Open in terminal', icon: 'trade' as const, onPress: () => onOpenMarket(p.coin) }] : []),
                    ]}
                  />
                </View>
              ),
            },
          ]}
        />
      ) : tab === 'orders' ? (
        <DataTable
          rows={a.orders}
          keyOf={(o) => o.id}
          empty={<EmptyState compact icon="list" title="No open orders" body="Limit orders rest here until the market reaches your price." />}
          columns={[
            { key: 'm', header: 'Market', flex: 1.3, render: (o) => <MarketTitle coin={o.coin} size={24} badge={false} /> },
            { key: 's', header: 'Side', width: 52, render: (o) => <Text style={[t.type.label, { color: o.side === 'long' ? t.palette.upText : t.palette.downText, fontWeight: '600' }]}>{o.side === 'long' ? 'Buy' : 'Sell'}</Text> },
            { key: 'z', header: 'Size', align: 'right', hideBelow: 'sm', render: (o) => <Cell mono>{sizeText(o.size, o.coin)}</Cell> },
            { key: 'p', header: 'Limit', align: 'right', render: (o) => <Cell mono strong>{fmtPrice(o.limitPx)}</Cell> },
            { key: 'g', header: 'Margin', align: 'right', hideBelow: 'sm', render: (o) => <Cell mono>{`${fmtUsd(o.margin)} · ${o.leverage}×`}</Cell> },
            {
              key: 'd',
              header: 'Distance',
              align: 'right',
              hideBelow: 'md',
              render: (o) => {
                const m = marks[o.coin]?.px;
                return <Cell mono muted>{m ? fmtPct(o.limitPx / m - 1, { sign: true }) : '—'}</Cell>;
              },
            },
            { key: 't', header: 'Placed', align: 'right', hideBelow: 'lg', render: (o) => <Cell mono muted>{formatAgo(o.createdAt, now)}</Cell> },
            {
              key: 'x',
              header: '',
              width: 78,
              align: 'right',
              interactive: true,
              render: (o) => (
                <Button
                  label="Cancel"
                  size="sm"
                  variant="ghost"
                  flush="end"
                  onPress={() => {
                    const r = paper.cancelOrder(o.id);
                    toast.show(r.ok ? { title: 'Order cancelled' } : { title: 'Couldn’t cancel', body: r.error, tone: 'bad' });
                  }}
                />
              ),
            },
          ]}
        />
      ) : (
        <DataTable
          rows={a.fills.slice(0, 100)}
          keyOf={(f) => f.id}
          dense
          onRowPress={onOpenMarket ? (f) => onOpenMarket(f.coin) : undefined}
          rowLabel={(f) => `${f.dir} ${f.side} ${displaySymbol(f.coin)}`}
          empty={<EmptyState compact icon="history" title="No trades yet" body="Every fill, including take-profits, stops and copies, lands here." />}
          columns={[
            { key: 't', header: 'When', width: 92, render: (f) => <Cell mono muted>{formatAgo(f.at, now)}</Cell> },
            { key: 'm', header: 'Market', render: (f) => <Cell strong>{displaySymbol(f.coin)}</Cell> },
            {
              key: 'd',
              header: 'Action',
              render: (f) => (
                <Text style={[t.type.label, { color: f.side === 'long' ? t.palette.upText : t.palette.downText }]}>
                  {`${f.dir === 'open' ? 'Open' : 'Close'} ${f.side}`}
                </Text>
              ),
            },
            { key: 'z', header: 'Size', align: 'right', hideBelow: 'sm', render: (f) => <Cell mono>{sizeText(f.size, f.coin)}</Cell> },
            { key: 'p', header: 'Price', align: 'right', render: (f) => <Cell mono>{fmtPrice(f.px)}</Cell> },
            { key: 'n', header: 'Realized', align: 'right', render: (f) => (f.dir === 'close' ? <Money value={f.pnl} /> : <Cell mono muted>—</Cell>) },
            { key: 'r', header: 'Type', align: 'right', hideBelow: 'md', render: (f) => <Badge label={REASON_LABEL[f.reason]} tone={REASON_TONE[f.reason]} /> },
          ]}
        />
      )}
      {tab === 'positions' && a.positions.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.lg, paddingHorizontal: space.xl, paddingVertical: space.md, borderTopWidth: 1, borderColor: t.palette.line }}>
          <Text style={t.type.figureMeta}>Margin in use {fmtUsd(s.marginUsed)}</Text>
          <Text style={t.type.figureMeta}>Exposure {fmtUsd(s.notional, { compact: true })}</Text>
          <Text style={[t.type.figureMeta, { color: s.unrealized >= 0 ? t.palette.upText : t.palette.downText }]}>Unrealized {fmtUsd(s.unrealized, { sign: true })}</Text>
        </View>
      ) : null}
      <TpSlDialog position={tpsl} mark={tpsl ? (marks[tpsl.coin]?.px ?? tpsl.entryPx) : 0} onClose={() => setTpsl(null)} />
    </Card>
  );
}

function TpSlDialog({ position, mark, onClose }: { position: PaperPosition | null; mark: number; onClose: () => void }) {
  const t = useTheme();
  const toast = useToast();
  const { paper } = usePaper();
  const [tp, setTp] = useState('');
  const [sl, setSl] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [forId, setForId] = useState<string | null>(null);
  // Re-seed the fields when a different position opens the dialog (derived, not an effect).
  if (position && position.id !== forId) {
    setForId(position.id);
    setTp(position.takeProfit ? String(position.takeProfit) : '');
    setSl(position.stopLoss ? String(position.stopLoss) : '');
    setError(null);
  }
  if (!position) return null;
  const long = position.side === 'long';
  const at = (pct: number) => String(Number((position.entryPx * (1 + (long ? pct : -pct))).toPrecision(6)));
  const parse = (v: string) => (v.trim() === '' ? null : Number(v));
  const save = () => {
    const tpv = parse(tp);
    const slv = parse(sl);
    if ((tpv !== null && !(tpv > 0)) || (slv !== null && !(slv > 0))) return setError('Prices must be numbers above zero.');
    const r = paper.setTpSl(position.id, tpv, slv, mark);
    if (!r.ok) return setError(r.error);
    toast.show({ title: r.message ?? 'Saved' });
    onClose();
  };
  return (
    <Dialog
      open={!!position}
      onClose={onClose}
      title={`Take profit / stop loss · ${displaySymbol(position.coin)}`}
      description={`${long ? 'Long' : 'Short'} from ${fmtPrice(position.entryPx)}, now ${fmtPrice(mark)}. Each closes the whole position when the mark reaches it.`}
      footer={
        <>
          <Button label="Cancel" variant="ghost" onPress={onClose} />
          <Button label="Save" onPress={save} />
        </>
      }
    >
      <View style={{ gap: space.lg }}>
        <View style={{ gap: 6 }}>
          <TextField label="Take profit" value={tp} onChangeText={setTp} inputMode="decimal" mono placeholder="No take profit" hint={`${long ? 'Above' : 'Below'} ${fmtPrice(mark)}`} />
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {[0.05, 0.1, 0.2].map((p) => (
              <Button key={p} label={`${long ? '+' : '−'}${p * 100}%`} size="sm" variant="subtle" onPress={() => setTp(at(p))} />
            ))}
          </View>
        </View>
        <View style={{ gap: 6 }}>
          <TextField label="Stop loss" value={sl} onChangeText={setSl} inputMode="decimal" mono placeholder="No stop loss" hint={`${long ? 'Below' : 'Above'} ${fmtPrice(mark)}, before liquidation at ${fmtPrice(liquidationPx(position.side, position.entryPx, position.leverage, position.mmr))}`} />
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {[0.02, 0.05, 0.1].map((p) => (
              <Button key={p} label={`${long ? '−' : '+'}${p * 100}%`} size="sm" variant="subtle" onPress={() => setSl(at(-p))} />
            ))}
          </View>
        </View>
        {error ? <Text style={[t.type.meta, { color: t.palette.downText }]}>{error}</Text> : null}
      </View>
    </Dialog>
  );
}

// ------------------------------------------------------------------ funds

type Method = 'bank' | 'card' | 'usdc';
const METHODS: readonly { value: Method; label: string; description: string; icon: 'bank' | 'card' | 'coins' }[] = [
  { value: 'bank', label: 'Bank transfer', description: 'Simulated instant transfer', icon: 'bank' },
  { value: 'card', label: 'Debit card', description: 'Simulated card top-up', icon: 'card' },
  { value: 'usdc', label: 'USDC', description: 'Simulated deposit from a wallet', icon: 'coins' },
];
const AMOUNTS = [1_000, 5_000, 10_000, 25_000];

/**
 * Add or withdraw paper funds. Modelled on a real funding flow (amount, method, what arrives and
 * when) so the habit transfers, but it only moves a simulated balance and says so.
 */
export function FundsDialog({ open, mode, onClose }: { open: boolean; mode: 'deposit' | 'withdraw'; onClose: () => void }) {
  const t = useTheme();
  const toast = useToast();
  const { state, paper } = usePaper();
  const { marks } = useMarks();
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<Method>('bank');
  const [error, setError] = useState<string | null>(null);
  const available = summarize(state.account, marks).available;
  const value = Number(amount.replace(/[,$\s]/g, ''));
  const valid = value > 0 && Number.isFinite(value);
  const deposit = mode === 'deposit';

  const submit = () => {
    if (!valid) return setError('Enter an amount above zero.');
    const r = deposit ? paper.deposit(value, METHODS.find((m) => m.value === method)?.label ?? 'Bank transfer') : paper.withdraw(value);
    if (!r.ok) return setError(r.error);
    toast.show({ title: r.message ?? 'Done' });
    setAmount('');
    setError(null);
    onClose();
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={deposit ? 'Add paper funds' : 'Withdraw paper funds'}
      description={deposit ? 'Top up the simulated balance you trade with.' : `${fmtUsd(available)} is free; the rest backs open positions and orders.`}
      footer={
        <>
          <Button label="Cancel" variant="ghost" onPress={onClose} />
          <Button label={valid ? `${deposit ? 'Add' : 'Withdraw'} ${fmtUsd(value)}` : deposit ? 'Add funds' : 'Withdraw'} onPress={submit} disabled={!valid} />
        </>
      }
    >
      <View style={{ gap: space.lg }}>
        <View style={{ gap: space.sm }}>
          <TextField
            label="Amount (USDC)"
            value={amount}
            onChangeText={(v) => {
              setAmount(v);
              setError(null);
            }}
            inputMode="decimal"
            mono
            placeholder="0.00"
            error={error}
            autoFocus
          />
          <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
            {deposit
              ? AMOUNTS.map((a) => <Button key={a} label={fmtUsd(a, { dp: 0 })} size="sm" variant="subtle" onPress={() => setAmount(String(a))} />)
              : [0.25, 0.5, 1].map((f) => <Button key={f} label={f === 1 ? 'Max' : `${f * 100}%`} size="sm" variant="subtle" onPress={() => setAmount((Math.floor(available * f * 100) / 100).toFixed(2))} />)}
          </View>
        </View>
        {deposit ? <RadioCards options={METHODS} value={method} onChange={setMethod} accessibilityLabel="Funding method" /> : null}
        <View style={{ borderRadius: radius.lg, backgroundColor: t.palette.board, paddingHorizontal: space.lg, paddingVertical: space.xs }}>
          <KeyValue label={deposit ? 'You add' : 'You receive'} value={valid ? fmtUsd(value) : '—'} mono />
          <KeyValue label="Fee" value="$0.00" mono />
          <KeyValue label="Arrives" value="Instantly" />
        </View>
        <Callout tone="idle" title="Simulated money" body="Wake never holds or moves real funds. Paper balances let you practise against live prices without risk." />
      </View>
    </Dialog>
  );
}
