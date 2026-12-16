import { fmtCompact, fmtPct, fmtPrice, fmtUsd } from '@wallet-monitor/core/saas/format';
import { LIVE_ADDRESSES, useAccountStates, useLiveTape } from '@wallet-monitor/core/saas/live';
import { CANDLE_RANGES, type CandleRange, useCandles, useFundingHistory, useL2Book, useMarket } from '@wallet-monitor/core/saas/market';
import { useWorkspace } from '@wallet-monitor/core/saas/workspace';
import { useNow } from '@wallet-monitor/core/state/hooks';
import { formatAgo } from '@wallet-monitor/core/shared/format';
import { findWallet } from '@wallet-monitor/core/domain/config';
import { assetInfo, displaySymbol } from '@wallet-monitor/core/trade/assets';
import { useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { SideTag } from '../components';
import { Badge, Delta } from '../ds/Badge';
import { Button } from '../ds/Button';
import { BarChart, CandleChart, useFillHeight } from '../ds/charts';
import { EmptyState, Skeleton, SkeletonRows } from '../ds/Feedback';
import { useToast } from '../ds/Overlay';
import { Card, KeyValue, PageHeader, Split } from '../ds/Surface';
import { Cell, DataTable } from '../ds/Table';
import { Pills } from '../ds/Tabs';
import { useTheme } from '../ThemeProvider';
import { Page, useNav } from './Page';
import { OrderBookCard } from './OrderBook';
import { CoinGlyph, Money, SideBadge, WalletIdentity } from './parts';

const RANGE_OPTIONS = (Object.keys(CANDLE_RANGES) as CandleRange[]).map((r) => ({ value: r, label: r }));

/** One market: candles, contract stats, which live wallets hold it, and their latest fills in it. */
export default function MarketDetail() {
  const t = useTheme();
  const nav = useNav();
  const toast = useToast();
  const now = useNow();
  const { state, ws } = useWorkspace();
  const { coin: raw } = useLocalSearchParams<{ coin: string }>();
  const coin = decodeURIComponent(typeof raw === 'string' ? raw : '');
  const { market, loading, error } = useMarket(coin);
  const [range, setRange] = useState<CandleRange>('1W');
  const candles = useCandles(market ? coin : undefined, range);
  const book = useL2Book(market ? coin : undefined);
  const funding = useFundingHistory(market ? coin : undefined);
  const accounts = useAccountStates(LIVE_ADDRESSES);
  const { fills } = useLiveTape(500);
  // The positions table beside it sets the row's height; the funding bars take the extra.
  const fundingChart = useFillHeight(160);

  const quickCoins = useMemo(
    () => [...new Set([coin, ...state.favoriteMarkets, 'BTC', 'ETH', 'SOL', 'HYPE'].filter(Boolean))].slice(0, 8),
    [coin, state.favoriteMarkets],
  );
  const pinned = state.favoriteMarkets.includes(coin);

  if (!market && !loading) {
    return (
      <Page>
        <EmptyState icon="markets" title={error ? 'Couldn’t load markets' : `No market called “${coin}”`} body={error ?? 'It may have been delisted, or the ticker is mistyped.'} action={{ label: 'All markets', href: nav.href('/markets') }} />
      </Page>
    );
  }

  const holders = LIVE_ADDRESSES.flatMap((a) => {
    const p = accounts.data?.[a.toLowerCase()]?.positions.find((x) => x.coin === coin);
    return p ? [{ address: a, p }] : [];
  });
  const coinFills = fills.filter((f) => f.coin === coin).slice(0, 12);
  const k = candles.data ?? [];
  const hi = k.length ? Math.max(...k.map((c) => c.h)) : NaN;
  const lo = k.length ? Math.min(...k.map((c) => c.l)) : NaN;
  const fundingBars = (funding.data ?? []).slice(-48).map((f) => ({ t: f.t, v: f.rate }));
  const avgFunding = funding.data?.length ? funding.data.reduce((s, f) => s + f.rate, 0) / funding.data.length : null;

  return (
    <Page>
      <PageHeader
        eyebrow="Markets"
        title={`${displaySymbol(coin)}-PERP`}
        description={assetInfo(coin).cls === 'crypto' ? undefined : `${assetInfo(coin).name} · ${assetInfo(coin).kind} perpetual, trading 24/7 on a builder-deployed Hyperliquid venue.`}
        actions={
          <>
            <Button label="All markets" variant="ghost" icon="chevronLeft" href={nav.href('/markets')} />
            <Button
              label={pinned ? 'Pinned' : 'Pin'}
              icon={pinned ? 'starFill' : 'star'}
              variant="secondary"
              onPress={() => {
                ws.toggleFavoriteMarket(coin);
                toast.show({ title: pinned ? `Unpinned ${coin}` : `Pinned ${coin}` });
              }}
            />
            <Button label="Alert on this market" icon="bell" variant="secondary" href={nav.href(`/alerts/new?coin=${encodeURIComponent(coin)}`)} />
            <Button label={`Trade ${displaySymbol(coin)}`} icon="trade" href={nav.href(`/trade/${encodeURIComponent(coin)}`)} />
          </>
        }
      />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
        <Pills
          size="sm"
          scrollable
          value={coin}
          onChange={(c) => nav.go(`/markets/${encodeURIComponent(c)}`)}
          options={quickCoins.map((c) => ({ value: c, label: displaySymbol(c) }))}
          accessibilityLabel="Switch market"
        />
      </View>
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
          <CoinGlyph coin={displaySymbol(coin)} size={44} />
          {market ? (
            <View style={{ gap: 4 }}>
              <Text style={[t.type.figureLarge, { fontSize: 32, lineHeight: 38 }]}>{fmtPrice(market.markPx)}</Text>
              <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                <Delta value={market.change24h} />
                <Text style={t.type.meta}>24h · oracle {fmtPrice(market.oraclePx)}</Text>
              </View>
            </View>
          ) : (
            <Skeleton w={200} h={40} />
          )}
          <View style={{ flex: 1 }} />
          <Pills options={RANGE_OPTIONS} value={range} onChange={setRange} accessibilityLabel="Chart range" />
        </View>
        <View style={{ marginTop: 16 }}>
          {candles.error && !candles.data ? (
            <EmptyState compact icon="warning" title="Couldn’t load candles" body={candles.error} action={{ label: 'Retry', onPress: candles.refetch }} />
          ) : k.length ? (
            <CandleChart candles={k} label={`${coin} price, ${range}`} format={(v) => fmtPrice(v)} />
          ) : (
            <Skeleton h={340} r={12} />
          )}
        </View>
      </Card>

      <Split ratio={[1, 2]}>
        <Card title="Contract">
          {market ? (
            <View>
              <KeyValue label="Mark price" value={fmtPrice(market.markPx)} mono />
              <KeyValue label={`${range} high / low`} value={`${fmtPrice(hi)} / ${fmtPrice(lo)}`} mono />
              <KeyValue label="24h volume" value={`$${fmtCompact(market.volume24h)}`} mono />
              <KeyValue label="Open interest" value={`$${fmtCompact(market.openInterest)}`} mono />
              <KeyValue label="Funding (1h)" value={fmtPct(market.funding, { dp: 4, sign: true })} mono />
              <KeyValue label="Funding APR" value={fmtPct(market.funding * 24 * 365, { dp: 1, sign: true })} mono />
              <KeyValue label="Premium" value={fmtPct(market.premium, { dp: 3, sign: true })} mono />
              <KeyValue label="Max leverage" value={`${market.maxLeverage}×`} mono />
            </View>
          ) : (
            <SkeletonRows rows={6} height={22} />
          )}
        </Card>
        <OrderBookCard coin={coin} book={book.data} error={book.error} onRetry={book.refetch} />
      </Split>

      <Split ratio={[1, 1]}>
        <Card
          title="Funding history · 48h"
          subtitle={avgFunding !== null ? `7d avg ${fmtPct(avgFunding, { dp: 4, sign: true })}/hr (${fmtPct(avgFunding * 24 * 365, { dp: 1, sign: true })} APR)` : 'Hourly funding rate'}
        >
          <View {...fundingChart.box}>
            {funding.error && !funding.data ? (
              <EmptyState compact icon="warning" title="Couldn’t load funding" body={funding.error} action={{ label: 'Retry', onPress: funding.refetch }} />
            ) : fundingBars.length > 0 ? (
              <BarChart data={fundingBars} height={fundingChart.height} format={(v) => fmtPct(v, { dp: 4, sign: true })} label={`${coin} hourly funding rate`} />
            ) : (
              <Skeleton h={fundingChart.height} r={12} />
            )}
          </View>
        </Card>
        <Card title="Live desk positions" subtitle={`Who on your live desk holds ${displaySymbol(coin)} right now`} padded={false}>
          {!accounts.data ? (
            <View style={{ padding: 20 }}>
              <SkeletonRows rows={3} height={36} />
            </View>
          ) : (
            <DataTable
              rows={holders}
              keyOf={(h) => h.address}
              onRowPress={(h) => nav.go(`/wallets/${h.address}`)}
              empty={<EmptyState compact icon="layers" title={`No live wallet holds ${displaySymbol(coin)}`} body="Positions update every 30 seconds." />}
              columns={[
                { key: 'w', header: 'Wallet', flex: 1.4, render: (h) => <WalletIdentity address={h.address} name={findWallet(h.address)?.label} size={26} /> },
                { key: 's', header: 'Side', width: 64, render: (h) => <SideBadge side={h.p.side} /> },
                { key: 'v', header: 'Value', align: 'right', render: (h) => <Cell mono strong>{fmtUsd(h.p.positionValue, { compact: true })}</Cell> },
                { key: 'e', header: 'Entry', align: 'right', hideBelow: 'md', render: (h) => <Cell mono>{fmtPrice(h.p.entryPx)}</Cell> },
                { key: 'u', header: 'uPnL', align: 'right', render: (h) => <Money value={h.p.unrealizedPnl} compact /> },
              ]}
            />
          )}
        </Card>
      </Split>

      <Card title={`Latest ${displaySymbol(coin)} fills from the live desk`} padded={false} action={<Badge label="Live" tone="up" dot />}>
        {coinFills.length === 0 ? (
          <EmptyState compact icon="bolt" title="No recent fills in this market" body="New trades by the live desk appear here as they happen." />
        ) : (
          <DataTable
            rows={coinFills}
            keyOf={(f) => `${f.address}${f.key}`}
            onRowPress={(f) => nav.go(`/wallets/${f.address}`)}
            dense
            columns={[
              { key: 's', header: 'Side', width: 60, render: (f) => <SideTag side={f.side} /> },
              { key: 'w', header: 'Wallet', render: (f) => <WalletIdentity address={f.address} size={22} /> },
              { key: 'p', header: 'Size @ price', align: 'right', render: (f) => <Cell mono>{`${f.sz} @ ${fmtPrice(Number(f.px))}`}</Cell> },
              { key: 'n', header: 'Notional', align: 'right', render: (f) => <Cell mono strong>{f.notionalText}</Cell> },
              { key: 't', header: 'When', align: 'right', hideBelow: 'sm', render: (f) => <Cell mono muted>{formatAgo(f.time, now)}</Cell> },
            ]}
          />
        )}
      </Card>
    </Page>
  );
}
