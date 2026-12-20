import { fmtCompact, fmtPct, fmtPrice, fmtUsd } from '@wallet-monitor/core/saas/format';
import type { CandleInterval, L2Book, Market } from '@wallet-monitor/core/saas/info';
import { LIVE_ADDRESSES, useAccountStates } from '@wallet-monitor/core/saas/live';
import { useIntervalCandles, useL2Book, useMarket } from '@wallet-monitor/core/saas/market';
import { useWorkspace } from '@wallet-monitor/core/saas/workspace';
import { useNow, useSecondTicker } from '@wallet-monitor/core/state/hooks';
import { assetInfo, displaySymbol, hasMarketHours, usSession } from '@wallet-monitor/core/trade/assets';
import { useMarks } from '@wallet-monitor/core/trade/engine';
import { type Side, fillForNotional, liquidationPx, quoteTicket, summarize } from '@wallet-monitor/core/trade/paper';
import { usePaper } from '@wallet-monitor/core/trade/store';
import { findWallet } from '@wallet-monitor/core/domain/config';
import { useLocalSearchParams } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Icon } from '../../components';
import { Badge, Delta } from '../../ds/Badge';
import { Button, TextLink } from '../../ds/Button';
import { CandleChart, type PriceLine, useFillHeight } from '../../ds/charts';
import { Callout, EmptyState, Skeleton } from '../../ds/Feedback';
import { Checkbox, TextField } from '../../ds/Field';
import { useToast } from '../../ds/Overlay';
import { VisuallyHidden } from '../../ds/VisuallyHidden';
import { Card, Split } from '../../ds/Surface';
import { Cell, DataTable } from '../../ds/Table';
import { Pills } from '../../ds/Tabs';
import { AnimatedNumber, SignalWave, wakeTag } from '../../motion';
import { useBreakpoint } from '../../responsive';
import { radius, space } from '../../theme';
import { useTheme } from '../../ThemeProvider';
import { OrderBookCard } from '../OrderBook';
import { Page, useNav } from '../Page';
import { Money, SideBadge, WalletIdentity } from '../parts';
import { FundsDialog, LeverageChips, MarketPicker, MarketTitle, PaperBadge, PositionsPanel, SideSubmit, SideToggle } from './parts';

type PressState = { pressed: boolean; hovered?: boolean; focused?: boolean };

const INTERVALS: readonly { value: CandleInterval; label: string }[] = [
  { value: '1m', label: '1m' },
  { value: '5m', label: '5m' },
  { value: '15m', label: '15m' },
  { value: '1h', label: '1H' },
  { value: '4h', label: '4H' },
  { value: '1d', label: '1D' },
];

const QUICK = ['BTC', 'ETH', 'SOL', 'HYPE', 'xyz:NVDA', 'xyz:TSLA', 'xyz:GOLD', 'xyz:SP500'];

/**
 * The trade terminal: one market's live chart, contract stats and depth beside an order ticket
 * that trades the paper account. Every number on the ticket is computed before it is sent
 * (margin, size, fill price from the live book, liquidation), so nothing is a surprise.
 */
export default function Trade() {
  const t = useTheme();
  const nav = useNav();
  const { atLeast } = useBreakpoint();
  const { coin: raw } = useLocalSearchParams<{ coin: string }>();
  const coin = decodeURIComponent(typeof raw === 'string' && raw ? raw : 'BTC');
  const { state, paper } = usePaper();
  const ws = useWorkspace();
  const { market, loading, error } = useMarket(coin);
  const [interval, setInterval_] = useState<CandleInterval>('1h');
  const candles = useIntervalCandles(market ? coin : undefined, interval);
  const book = useL2Book(market ? coin : undefined);
  const [picker, setPicker] = useState(false);
  const [funds, setFunds] = useState(false);
  const [preset, setPreset] = useState<{ px: number; n: number } | null>(null);
  const a = assetInfo(coin);
  // The ticket beside it sets the row's height; the chart takes whatever is left.
  const chart = useFillHeight(atLeast('lg') ? 400 : 320);

  useEffect(() => {
    if (market) paper.setLastCoin(coin);
  }, [coin, market, paper]);

  const quick = useMemo(() => {
    const favs = ws.state.favoriteMarkets.filter((f) => !f.includes(':'));
    return [...new Set([coin, ...QUICK, ...favs])].slice(0, 10);
  }, [coin, ws.state.favoriteMarkets]);

  const lines = useMemo<PriceLine[]>(() => {
    const out: PriceLine[] = [];
    for (const p of state.account.positions.filter((x) => x.coin === coin)) {
      out.push({ price: p.entryPx, label: `${p.side === 'long' ? 'Long' : 'Short'} entry`, color: t.palette.brand });
      out.push({ price: liquidationPx(p.side, p.entryPx, p.leverage, p.mmr), label: 'Liq.', color: t.palette.downText });
      if (p.takeProfit) out.push({ price: p.takeProfit, label: 'TP', color: t.palette.upText });
      if (p.stopLoss) out.push({ price: p.stopLoss, label: 'SL', color: t.palette.gold });
    }
    for (const o of state.account.orders.filter((x) => x.coin === coin)) out.push({ price: o.limitPx, label: `Limit ${o.side === 'long' ? 'buy' : 'sell'}`, color: t.palette.violet });
    return out;
  }, [state.account.positions, state.account.orders, coin, t.palette]);

  if (!market && !loading) {
    return (
      <Page>
        <EmptyState
          icon="trade"
          title={error ? 'Couldn’t load markets' : `No market called “${displaySymbol(coin)}”`}
          body={error ?? 'It may have been delisted, or the ticker is mistyped.'}
          action={{ label: 'Choose a market', onPress: () => setPicker(true) }}
          secondary={{ label: 'Trade BTC', href: nav.href('/trade/BTC') }}
        />
        <MarketPicker open={picker} onClose={() => setPicker(false)} onPick={(c) => nav.replace(`/trade/${encodeURIComponent(c)}`)} current={coin} />
      </Page>
    );
  }

  const k = candles.data ?? [];

  return (
    <Page width={1360}>
      <View style={{ gap: space.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.lg, flexWrap: 'wrap' }}>
          <Pressable
            onPress={() => setPicker(true)}
            accessibilityRole="button"
            style={({ hovered, focused }: PressState) => [
              { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6, paddingLeft: 6, paddingRight: 10, marginLeft: -6, borderRadius: radius.lg },
              hovered && { backgroundColor: t.palette.board },
              focused && ({ outlineStyle: 'solid', outlineWidth: 2, outlineColor: t.palette.brand } as object),
            ]}
          >
            <MarketTitle coin={coin} size={40} />
            {/* Name built from the visible text (WCAG 2.5.3), plus what the button does. */}
            <VisuallyHidden>. Change market</VisuallyHidden>
            <Icon name="chevronDown" size={18} color={t.palette.muted} />
          </Pressable>
          {market ? (
            <View style={{ gap: 2 }}>
              <AnimatedNumber
                value={market.markPx}
                format={(v) => fmtPrice(v)}
                style={[t.type.figureLarge, { fontSize: 28, lineHeight: 34 }]}
                accessibilityLabel={`Mark price ${fmtPrice(market.markPx)}`}
              />
              <Delta value={market.change24h} />
            </View>
          ) : (
            <Skeleton w={160} h={40} />
          )}
          <View style={{ flex: 1 }} />
          <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
            {hasMarketHours(coin) ? (
              <SessionBadge />
            ) : (
              <Badge label="Trades 24/7" tone="neutral" icon="clock" />
            )}
            <PaperBadge />
          </View>
        </View>
        {market ? <StatsStrip market={market} /> : null}
        <Pills size="sm" scrollable value={coin} onChange={(c) => nav.replace(`/trade/${encodeURIComponent(c)}`)} options={quick.map((c) => ({ value: c, label: displaySymbol(c) }))} accessibilityLabel="Switch market" />
      </View>

      <Split ratio={[2.3, 1]}>
        <Card padded={false}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md, paddingHorizontal: space.xl, paddingTop: space.lg, flexWrap: 'wrap' }}>
            <Text style={[t.type.title]} accessibilityRole="header">
              {`${a.symbol} chart`}
            </Text>
            <Pills size="sm" scrollable options={INTERVALS} value={interval} onChange={setInterval_} accessibilityLabel="Candle interval" />
          </View>
          <View style={{ flexGrow: 1, paddingHorizontal: space.xl, paddingTop: space.md, paddingBottom: space.lg }}>
            <View {...chart.box}>
              {candles.error && !candles.data ? (
                <EmptyState compact icon="warning" title="Couldn’t load candles" body={candles.error} action={{ label: 'Retry', onPress: candles.refetch }} />
              ) : k.length ? (
                <CandleChart candles={k} height={chart.height} label={`${a.symbol} price, ${interval} candles`} format={(v) => fmtPrice(v)} lines={lines} />
              ) : (
                <Skeleton h={chart.height} r={12} />
              )}
            </View>
          </View>
        </Card>
        {market ? (
          <OrderTicket key={coin} coin={coin} market={market} book={book.data} preset={preset} onAddFunds={() => setFunds(true)} />
        ) : (
          <Card title="Order ticket">
            <Skeleton h={380} r={12} />
          </Card>
        )}
      </Split>

      <Split ratio={[2.3, 1]}>
        <PositionsPanel
          highlight={coin}
          onOpenMarket={(c) => {
            if (c !== coin) nav.replace(`/trade/${encodeURIComponent(c)}`);
          }}
        />
        <OrderBookCard coin={coin} book={book.data} error={book.error} onRetry={book.refetch} depth={8} title="Order book" onPickPrice={(px) => setPreset((p) => ({ px, n: (p?.n ?? 0) + 1 }))} />
      </Split>

      <SmartMoneyCard coin={coin} />

      <MarketPicker open={picker} onClose={() => setPicker(false)} onPick={(c) => nav.replace(`/trade/${encodeURIComponent(c)}`)} current={coin} />
      <FundsDialog open={funds} mode="deposit" onClose={() => setFunds(false)} />
    </Page>
  );
}

function SessionBadge() {
  const s = usSession(useNow());
  return <Badge label={s.label} tone={s.phase === 'regular' ? 'up' : s.phase === 'closed' ? 'neutral' : 'warn'} dot />;
}

/** Minutes and seconds to the next hourly funding payment. */
function FundingCountdown() {
  const now = useSecondTicker(true);
  const left = 3_600_000 - (now % 3_600_000);
  const m = Math.floor(left / 60_000);
  const s = Math.floor((left % 60_000) / 1000);
  return <>{`${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`}</>;
}

function StatsStrip({ market }: { market: Market }) {
  const t = useTheme();
  const item = (label: string, value: React.ReactNode, color?: string) => (
    <View style={{ gap: 2, minWidth: 96 }} accessible role="group">
      <Text style={t.type.section}>{label}</Text>
      <Text style={[t.type.figure, { fontSize: 13.5 }, color ? { color } : null]}>{value}</Text>
    </View>
  );
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space.xl, rowGap: space.md, paddingVertical: space.md, paddingHorizontal: space.lg, borderRadius: radius.lg, backgroundColor: t.palette.board }}>
      {item('Oracle', fmtPrice(market.oraclePx))}
      {item('24h volume', `$${fmtCompact(market.volume24h)}`)}
      {item('Open interest', `$${fmtCompact(market.openInterest)}`)}
      {item('Funding / 1h', fmtPct(market.funding, { dp: 4, sign: true }), market.funding >= 0 ? t.palette.upText : t.palette.downText)}
      {item('Next funding', <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><SignalWave color={t.palette.brand} height={10} /><Text style={[t.type.figure, { fontSize: 13.5 }]}><FundingCountdown /></Text></View>)}
      {item('Max leverage', `${market.maxLeverage}×${market.onlyIsolated ? ' · isolated' : ''}`)}
    </View>
  );
}

// ------------------------------------------------------------------ ticket

const parseNum = (v: string) => Number(v.replace(/[,$\s]/g, ''));

function OrderTicket({ coin, market, book, preset, onAddFunds }: { coin: string; market: Market; book: L2Book | undefined; preset: { px: number; n: number } | null; onAddFunds: () => void }) {
  const t = useTheme();
  const toast = useToast();
  const { state, paper } = usePaper();
  const { marks } = useMarks();
  const [type, setType] = useState<'market' | 'limit'>('market');
  const [side, setSide] = useState<Side>('long');
  const [amount, setAmount] = useState('250');
  const [lev, setLev] = useState(Math.min(5, market.maxLeverage));
  const [limitPx, setLimitPx] = useState('');
  const [protect, setProtect] = useState(false);
  const [tp, setTp] = useState('');
  const [sl, setSl] = useState('');
  const [touched, setTouched] = useState(false);
  const [presetN, setPresetN] = useState(0);
  // A tap on a book level switches to a limit at that price (derived from props, not an effect).
  if (preset && preset.n !== presetN) {
    setPresetN(preset.n);
    setType('limit');
    setLimitPx(String(preset.px));
    setSide(preset.px < market.markPx ? 'long' : 'short');
  }

  const symbol = displaySymbol(coin);
  const s = summarize(state.account, marks);
  const margin = parseNum(amount);
  const levels = side === 'long' ? book?.asks : book?.bids;
  const fill = type === 'market' && margin > 0 ? fillForNotional(levels ?? [], margin * lev) : null;
  const px = type === 'limit' ? parseNum(limitPx) : (fill?.avgPx ?? market.markPx);
  const q = quoteTicket({ side, margin, leverage: lev, mark: market.markPx, maxLeverage: market.maxLeverage, funding: market.funding, fillPx: px > 0 ? px : undefined });
  const tpv = protect && tp.trim() ? parseNum(tp) : null;
  const slv = protect && sl.trim() ? parseNum(sl) : null;

  let problem: string | null = null;
  if (!(margin > 0)) problem = 'Enter an amount.';
  else if (margin < 1) problem = 'Minimum margin is $1.';
  else if (margin > s.available + 1e-6) problem = `Only ${fmtUsd(s.available)} is available.`;
  else if (type === 'limit' && !(px > 0)) problem = 'Enter a limit price.';
  else if (type === 'limit' && (side === 'long' ? px >= market.markPx : px <= market.markPx)) problem = `A ${side === 'long' ? 'buy' : 'sell'} limit sits ${side === 'long' ? 'below' : 'above'} the price (${fmtPrice(market.markPx)}).`;
  else if (tpv !== null && q && (side === 'long' ? tpv <= q.entryPx : tpv >= q.entryPx)) problem = `Take profit must be ${side === 'long' ? 'above' : 'below'} entry.`;
  else if (slv !== null && q && (side === 'long' ? slv >= q.entryPx || slv <= q.liquidationPx : slv <= q.entryPx || slv >= q.liquidationPx))
    problem = `Stop loss must sit between entry and liquidation (${fmtPrice(q.liquidationPx)}).`;

  const liqDistance = q ? Math.abs(q.entryPx - q.liquidationPx) / q.entryPx : 0;

  const submit = () => {
    setTouched(true);
    if (problem || !q) return;
    const r =
      type === 'market'
        ? paper.marketOrder({ coin, side, margin, leverage: lev, fillPx: q.entryPx, maxLeverage: market.maxLeverage, takeProfit: tpv, stopLoss: slv })
        : paper.limitOrder({ coin, side, margin, leverage: lev, limitPx: px, maxLeverage: market.maxLeverage, mark: market.markPx, takeProfit: tpv, stopLoss: slv });
    if (r.ok) {
      toast.show({ title: r.message ?? 'Order placed', body: type === 'market' ? `Margin ${fmtUsd(margin)} · position ${fmtUsd(q.notional)}` : 'It rests until the price reaches your limit.' });
      setTouched(false);
    } else toast.show({ title: 'Order not placed', body: r.error, tone: 'bad' });
  };

  return (
    <Card title="Order ticket" subtitle="Paper trading · zero fees" action={<Pills size="sm" options={[{ value: 'market', label: 'Market' }, { value: 'limit', label: 'Limit' }]} value={type} onChange={setType} accessibilityLabel="Order type" />}>
      <View style={{ gap: space.lg }}>
        <SideToggle value={side} onChange={setSide} />

        {/* Balance, then the field: 12 between them so "Available" doesn't read as the field's label. */}
        <View style={{ gap: space.md }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={t.type.label}>Available</Text>
            <View style={{ flexDirection: 'row', gap: space.sm, alignItems: 'center' }}>
              <Text style={[t.type.figure, { fontSize: 13 }]}>{fmtUsd(s.available)}</Text>
              <TextLink label="Add funds" onPress={onAddFunds} size={13} />
            </View>
          </View>
          <TextField
            label="Margin (USDC)"
            value={amount}
            onChangeText={setAmount}
            inputMode="decimal"
            mono
            error={touched ? problem : null}
            suffix={<Text style={t.type.figureMeta}>USDC</Text>}
          />
          <View style={{ flexDirection: 'row', gap: 6, marginTop: -space.xs }}>
            {[0.1, 0.25, 0.5, 1].map((f) => (
              <Button key={f} label={f === 1 ? 'Max' : `${f * 100}%`} size="sm" variant="subtle" style={{ flex: 1 }} onPress={() => setAmount((Math.floor(s.available * f * 100) / 100).toFixed(2))} />
            ))}
          </View>
        </View>

        <View style={{ gap: space.sm }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <Text style={t.type.label}>Leverage</Text>
            <Text style={t.type.figureMeta}>{`up to ${market.maxLeverage}× · isolated`}</Text>
          </View>
          <LeverageChips value={lev} max={market.maxLeverage} onChange={setLev} />
        </View>

        {type === 'limit' ? (
          <TextField
            label="Limit price"
            value={limitPx}
            onChangeText={setLimitPx}
            inputMode="decimal"
            mono
            hint={`Mark ${fmtPrice(market.markPx)}. Tap a level in the order book to fill this in.`}
            suffix={<Button label="Mid" size="sm" variant="ghost" onPress={() => setLimitPx(String(book?.mid ?? market.markPx))} />}
          />
        ) : null}

        <Checkbox checked={protect} onChange={setProtect} label="Take profit / stop loss" description="Closes the position automatically at either price." />
        {protect ? (
          <View style={{ flexDirection: 'row', gap: space.sm }}>
            <TextField label="Take profit" value={tp} onChangeText={setTp} inputMode="decimal" mono placeholder="Optional" style={{ flex: 1 }} />
            <TextField label="Stop loss" value={sl} onChangeText={setSl} inputMode="decimal" mono placeholder="Optional" style={{ flex: 1 }} />
          </View>
        ) : null}

        {q ? <LiquidationTrack side={side} entry={q.entryPx} liq={q.liquidationPx} distance={liqDistance} tp={tpv} sl={slv} /> : null}

        <View style={{ borderRadius: radius.lg, backgroundColor: t.palette.board, paddingHorizontal: space.lg, paddingVertical: space.sm }}>
          <SummaryRow label="Position value" value={q ? fmtUsd(q.notional) : '—'} />
          <SummaryRow label="Size" value={q ? `${q.size.toPrecision(5)} ${symbol}` : '—'} />
          <SummaryRow label={type === 'market' ? 'Est. fill price' : 'Entry (limit)'} value={q ? fmtPrice(q.entryPx) : '—'} />
          {type === 'market' ? <SummaryRow label="Price impact" value={q ? fmtPct(Math.max(0, q.impact), { dp: 3 }) : '—'} /> : null}
          <SummaryRow label="Liquidation price" value={q ? fmtPrice(q.liquidationPx) : '—'} color={t.palette.downText} />
          <SummaryRow label="Funding, next 8h" value={q ? fmtUsd(-q.funding8h, { sign: true }) : '—'} />
          <SummaryRow label="Fees" value="$0.00" />
        </View>

        {q && (lev >= 20 || liqDistance < 0.05) ? (
          <Callout tone="warn" title={`A ${fmtPct(liqDistance, { dp: 1 })} move against you liquidates this`} body="High leverage magnifies losses as much as gains. A stop loss closes the position before liquidation." />
        ) : null}

        <SideSubmit side={side} onPress={submit} disabled={touched && !!problem} label={`${type === 'limit' ? 'Place limit · ' : ''}${side === 'long' ? 'Long' : 'Short'} ${symbol} ${lev}×`} />
        <Text style={[t.type.small, { textAlign: 'center' }]}>Simulated against live Hyperliquid prices. Not investment advice.</Text>
      </View>
    </Card>
  );
}

/** Visual risk bar inside the order ticket showing entry vs liquidation buffer dynamically. */
function LiquidationTrack({ side, entry, liq, distance, tp, sl }: { side: Side; entry: number; liq: number; distance: number; tp: number | null; sl: number | null }) {
  const t = useTheme();
  const safePct = Math.min(92, Math.max(8, Math.round(distance * 100 * 1.4)));
  const dangerPct = 100 - safePct;
  const riskTone = distance < 0.05 ? t.palette.downText : distance < 0.12 ? t.palette.gold : t.palette.upText;
  return (
    <View style={{ gap: 6, padding: space.md, borderRadius: radius.md, backgroundColor: t.palette.board, borderWidth: 1, borderColor: t.palette.line }} accessible accessibilityLabel={`Liquidation buffer ${fmtPct(distance, { dp: 1 })} from entry`}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={t.type.section}>Liquidation buffer</Text>
        <Text style={[t.type.figureMeta, { color: riskTone, fontWeight: '600' }]}>{`${fmtPct(distance, { dp: 1 })} away`}</Text>
      </View>
      <View style={{ height: 6, borderRadius: 3, backgroundColor: t.palette.raised, flexDirection: 'row', overflow: 'hidden' }}>
        {side === 'long' ? (
          <>
            <View {...wakeTag('bar-fill')} style={{ width: `${dangerPct}%`, backgroundColor: t.palette.downTint }} />
            <View {...wakeTag('bar-fill')} style={{ width: `${safePct}%`, backgroundColor: riskTone }} />
          </>
        ) : (
          <>
            <View {...wakeTag('bar-fill')} style={{ width: `${safePct}%`, backgroundColor: riskTone }} />
            <View {...wakeTag('bar-fill')} style={{ width: `${dangerPct}%`, backgroundColor: t.palette.downTint }} />
          </>
        )}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 6 }}>
        <Text style={t.type.small} numberOfLines={1}>
          {side === 'long' ? `Liq ${fmtPrice(liq)}` : `Entry ${fmtPrice(entry)}`}
        </Text>
        {sl || tp ? (
          <Text style={[t.type.small, { color: t.palette.accentText }]} numberOfLines={1}>
            {sl ? `SL ${fmtPrice(sl)}` : ''}{sl && tp ? ' · ' : ''}{tp ? `TP ${fmtPrice(tp)}` : ''}
          </Text>
        ) : null}
        <Text style={t.type.small} numberOfLines={1}>
          {side === 'long' ? `Entry ${fmtPrice(entry)}` : `Liq ${fmtPrice(liq)}`}
        </Text>
      </View>
    </View>
  );
}

/** One line of the ticket's pre-trade summary: label left, figure right, tight rhythm. */
function SummaryRow({ label, value, color }: { label: string; value: string; color?: string }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.md, paddingVertical: 5 }}>
      <Text style={t.type.meta}>{label}</Text>
      <Text style={[t.type.figure, { fontSize: 13 }, color ? { color } : null]} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

// ------------------------------------------------------------------ smart money

/** Who on the live desk holds this market, and which way the desk leans by notional. */
function SmartMoneyCard({ coin }: { coin: string }) {
  const t = useTheme();
  const nav = useNav();
  const crypto = assetInfo(coin).cls === 'crypto';
  const accounts = useAccountStates(crypto ? LIVE_ADDRESSES : []);
  const holders = LIVE_ADDRESSES.flatMap((addr) => {
    const p = accounts.data?.[addr.toLowerCase()]?.positions.find((x) => x.coin === coin);
    return p ? [{ address: addr, p }] : [];
  });
  const longUsd = holders.filter((h) => h.p.side === 'long').reduce((s, h) => s + h.p.positionValue, 0);
  const shortUsd = holders.filter((h) => h.p.side === 'short').reduce((s, h) => s + h.p.positionValue, 0);
  const total = longUsd + shortUsd;
  const longShare = total > 0 ? longUsd / total : 0.5;

  return (
    <Card
      title={`Smart money on ${displaySymbol(coin)}`}
      subtitle="Your live desk’s open positions in this market, and which way it leans"
      action={<Button label="Copy a trader" icon="copyTrade" size="sm" variant="secondary" href={nav.href('/copy')} />}
      padded={false}
    >
      {!crypto ? (
        <EmptyState compact icon="info" title="The live desk trades crypto" body="Equity positions on builder venues are not part of wallet tracking yet. Copy trading and the terminal work for every market." />
      ) : !accounts.data ? (
        <View style={{ padding: space.xl }}>
          <Skeleton h={80} r={12} />
        </View>
      ) : holders.length === 0 ? (
        <EmptyState compact icon="layers" title={`No live-desk wallet holds ${displaySymbol(coin)}`} body="Positions refresh every 30 seconds." />
      ) : (
        <View>
          <View style={{ paddingHorizontal: space.xl, paddingBottom: space.md, gap: 8 }} accessible accessibilityLabel={`Desk is ${fmtPct(longShare, { dp: 0 })} long by notional: ${fmtUsd(longUsd, { compact: true })} long, ${fmtUsd(shortUsd, { compact: true })} short.`}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={[t.type.figureMeta, { color: t.palette.upText }]}>{`Long ${fmtPct(longShare, { dp: 0 })} · ${fmtUsd(longUsd, { compact: true })}`}</Text>
              <Text style={[t.type.figureMeta, { color: t.palette.downText }]}>{`${fmtUsd(shortUsd, { compact: true })} · ${fmtPct(1 - longShare, { dp: 0 })} Short`}</Text>
            </View>
            <View style={{ height: 8, borderRadius: 4, overflow: 'hidden', flexDirection: 'row', backgroundColor: t.palette.downTint }}>
              <View {...wakeTag('bar-fill')} style={{ width: `${longShare * 100}%`, backgroundColor: t.palette.up }} />
            </View>
          </View>
          <DataTable
            rows={holders}
            keyOf={(h) => h.address}
            onRowPress={(h) => nav.go(`/wallets/${h.address}`)}
            columns={[
              { key: 'w', header: 'Wallet', flex: 1.5, render: (h) => <WalletIdentity address={h.address} name={findWallet(h.address)?.label} size={26} /> },
              { key: 's', header: 'Side', width: 70, render: (h) => <SideBadge side={h.p.side} /> },
              { key: 'v', header: 'Value', align: 'right', render: (h) => <Cell mono strong>{fmtUsd(h.p.positionValue, { compact: true })}</Cell> },
              { key: 'e', header: 'Entry', align: 'right', hideBelow: 'md', render: (h) => <Cell mono>{fmtPrice(h.p.entryPx)}</Cell> },
              { key: 'l', header: 'Leverage', align: 'right', hideBelow: 'sm', render: (h) => <Cell mono>{`${h.p.leverage}×`}</Cell> },
              { key: 'u', header: 'uPnL', align: 'right', render: (h) => <Money value={h.p.unrealizedPnl} compact /> },
            ]}
          />
        </View>
      )}
      {hasMarketHours(coin) ? (
        <View style={{ padding: space.xl, paddingTop: space.md }}>
          <SessionCallout />
        </View>
      ) : null}
    </Card>
  );
}

function SessionCallout() {
  const s = usSession(useNow());
  return (
    <Callout
      tone={s.phase === 'regular' ? 'ok' : 'idle'}
      icon="clock"
      title={`${s.label}. This perp trades 24/7.`}
      body={`${s.hint} Regular US hours are 9:30–16:00 New York time, Monday to Friday.`}
    />
  );
}
