import { fmtCompact, fmtPct, fmtPrice } from '@wallet-monitor/core/saas/format';
import type { Market } from '@wallet-monitor/core/saas/info';
import { useUniverse } from '@wallet-monitor/core/saas/market';
import { ASSET_CLASSES, ASSET_CLASS_LABEL, type AssetClass, assetInfo, displaySymbol } from '@wallet-monitor/core/trade/assets';
import { useWorkspace } from '@wallet-monitor/core/saas/workspace';
import { useNow } from '@wallet-monitor/core/state/hooks';
import { formatAgo } from '@wallet-monitor/core/shared/format';
import React, { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Icon } from '../components';
import { Badge, Delta } from '../ds/Badge';
import { Button } from '../ds/Button';
import { EmptyState, Stat } from '../ds/Feedback';
import { TextField } from '../ds/Field';
import { useToast } from '../ds/Overlay';
import { Card, Grid, PageHeader } from '../ds/Surface';
import { Cell, DataTable, type SortState } from '../ds/Table';
import { Pills } from '../ds/Tabs';
import { space } from '../theme';
import { useTheme } from '../ThemeProvider';
import { Page, useNav } from './Page';
import { CoinGlyph, SourceNote } from './parts';

type View_ = 'all' | 'pinned' | 'gainers' | 'losers' | 'funding';
const PAGE = 40;

/** The headline market for each asset class, shown in the fourth stat. */
const BENCHMARK: Readonly<Record<AssetClass | 'all', string>> = { all: 'BTC', crypto: 'BTC', stock: 'xyz:NVDA', index: 'xyz:SP500', commodity: 'xyz:GOLD', fx: 'xyz:EUR' };

/**
 * Every listed perp, crypto and equities venues together, with live price, 24h change, volume,
 * open interest and funding, filterable by asset class.
 */
export default function Markets() {
  const t = useTheme();
  const nav = useNav();
  const toast = useToast();
  const now = useNow();
  const q = useUniverse();
  const { state, ws } = useWorkspace();
  const [query, setQuery] = useState('');
  const [view, setView] = useState<View_>('all');
  const [cls, setCls] = useState<AssetClass | 'all'>('all');
  const [sort, setSort] = useState<SortState>({ key: 'volume', dir: 'desc' });
  const [limit, setLimit] = useState(PAGE);

  const rows = useMemo(() => {
    const s = query.trim().toUpperCase();
    let list = (q.data ?? []).filter((m) => {
      const a = assetInfo(m.coin);
      if (cls !== 'all' && a.cls !== cls) return false;
      return !s || a.symbol.toUpperCase().includes(s) || a.name.toUpperCase().includes(s);
    });
    if (view === 'pinned') list = list.filter((m) => state.favoriteMarkets.includes(m.coin));
    if (view === 'gainers') list = list.filter((m) => m.change24h > 0 && m.volume24h > 500_000);
    if (view === 'losers') list = list.filter((m) => m.change24h < 0 && m.volume24h > 500_000);
    const key: Record<string, (m: Market) => number> = {
      volume: (m) => m.volume24h,
      change: (m) => (view === 'losers' ? -m.change24h : m.change24h),
      oi: (m) => m.openInterest,
      funding: (m) => Math.abs(m.funding),
      price: (m) => m.markPx,
    };
    const k = view === 'gainers' || view === 'losers' ? 'change' : view === 'funding' ? 'funding' : sort.key;
    const f = key[k] ?? key.volume;
    return list.sort((a, b) => (sort.dir === 'desc' || (view !== 'all' && view !== 'pinned') ? f(b) - f(a) : f(a) - f(b)));
  }, [q.data, query, view, sort, state.favoriteMarkets, cls]);

  const all = (q.data ?? []).filter((m) => cls === 'all' || assetInfo(m.coin).cls === cls);
  const bench = (q.data ?? []).find((m) => m.coin === BENCHMARK[cls]);
  const vol = all.reduce((s, m) => s + m.volume24h, 0);
  const oi = all.reduce((s, m) => s + m.openInterest, 0);
  const up = all.filter((m) => m.change24h > 0).length;

  return (
    <Page>
      <PageHeader
        eyebrow="Research"
        title="Markets"
        description="Every Hyperliquid perpetual: crypto, plus US stocks, indices, commodities and FX on builder-deployed venues. Refreshed every 15 seconds; funding is the hourly rate and APR annualises it."
        actions={<Button label="Open the terminal" icon="trade" href={nav.href('/trade')} />}
      />
      <Pills
        scrollable
        options={[{ value: 'all' as const, label: 'All markets' }, ...ASSET_CLASSES.map((c) => ({ value: c, label: ASSET_CLASS_LABEL[c] }))]}
        value={cls}
        onChange={(c) => {
          setCls(c);
          setLimit(PAGE);
        }}
        accessibilityLabel="Asset class"
      />
      <Grid cols={4} min={2} stagger>
        <Card>
          <Stat label="24h volume" icon="pulse" value={`$${fmtCompact(vol)}`} numeric={{ value: vol, format: (v) => `$${fmtCompact(v)}` }} loading={!q.data} />
        </Card>
        <Card>
          <Stat label="Open interest" icon="layers" value={`$${fmtCompact(oi)}`} numeric={{ value: oi, format: (v) => `$${fmtCompact(v)}` }} loading={!q.data} />
        </Card>
        <Card>
          <Stat label="Markets" icon="markets" value={String(all.length)} numeric={{ value: all.length, format: (v) => String(Math.round(v)) }} caption={`${up} up · ${all.length - up} down`} loading={!q.data} />
        </Card>
        <Card tone="brand">
          <Stat label={assetInfo(BENCHMARK[cls]).name} icon="trendUp" value={fmtPrice(bench?.markPx ?? NaN)} numeric={bench ? { value: bench.markPx, format: (v) => fmtPrice(v) } : undefined} delta={bench?.change24h} loading={!q.data} />
        </Card>
      </Grid>

      <Card padded={false}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, alignItems: 'center', paddingHorizontal: space.xl, paddingVertical: space.lg }}>
          <TextField size="sm" value={query} onChangeText={setQuery} placeholder="Search tickers or names" icon="search" autoCapitalize="characters" style={{ flex: 1, minWidth: 200, maxWidth: 320 }} />
          <Pills
            size="sm"
            scrollable
            options={[
              { value: 'all', label: 'All' },
              { value: 'pinned', label: `Pinned (${state.favoriteMarkets.length})` },
              { value: 'gainers', label: 'Gainers' },
              { value: 'losers', label: 'Losers' },
              { value: 'funding', label: 'Extreme funding' },
            ]}
            value={view}
            onChange={(v) => {
              setView(v);
              setLimit(PAGE);
            }}
            accessibilityLabel="Market view"
          />
        </View>
        {q.error && !q.data ? (
          <EmptyState icon="warning" title="Couldn’t load markets" body={q.error} action={{ label: 'Retry', onPress: q.refetch }} />
        ) : (
          <DataTable
            loading={!q.data && 10}
            rows={rows.slice(0, limit)}
            keyOf={(m) => m.coin}
            onRowPress={(m) => nav.go(`/markets/${encodeURIComponent(m.coin)}`)}
            rowLabel={(m) => `${assetInfo(m.coin).symbol}, ${assetInfo(m.coin).name}, ${fmtPrice(m.markPx)}, ${fmtPct(m.change24h, { sign: true })} in 24 hours`}
            sort={view === 'all' || view === 'pinned' ? sort : undefined}
            onSort={(key) => setSort((s) => ({ key, dir: s.key === key && s.dir === 'desc' ? 'asc' : 'desc' }))}
            empty={<EmptyState compact icon="search" title="No markets match" body={view === 'pinned' ? 'Star any market to pin it here.' : 'Try a different ticker.'} />}
            columns={[
              {
                key: 'coin',
                header: 'Market',
                flex: 1.4,
                render: (m) => (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 0 }}>
                    <CoinGlyph coin={displaySymbol(m.coin)} size={26} />
                    <View style={{ minWidth: 0, flexShrink: 1 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Text style={[t.type.label, { color: t.palette.fg, fontWeight: '600' }]}>{displaySymbol(m.coin)}</Text>
                        {m.dex ? <Badge label={assetInfo(m.coin).kind} tone={assetInfo(m.coin).cls === 'stock' ? 'violet' : assetInfo(m.coin).cls === 'commodity' ? 'warn' : 'brand'} /> : null}
                      </View>
                      <Text style={t.type.small} numberOfLines={1}>{`${m.dex ? `${assetInfo(m.coin).name} · ` : ''}up to ${m.maxLeverage}×`}</Text>
                    </View>
                  </View>
                ),
              },
              { key: 'price', header: 'Price', align: 'right', sortable: true, render: (m) => <Cell mono strong>{fmtPrice(m.markPx)}</Cell> },
              { key: 'change', header: '24h', align: 'right', sortable: true, render: (m) => <Delta value={m.change24h} arrow={false} /> },
              { key: 'volume', header: 'Volume 24h', align: 'right', sortable: true, hideBelow: 'sm', render: (m) => <Cell mono>${fmtCompact(m.volume24h)}</Cell> },
              { key: 'oi', header: 'Open interest', align: 'right', sortable: true, hideBelow: 'md', render: (m) => <Cell mono>${fmtCompact(m.openInterest)}</Cell> },
              {
                key: 'funding',
                header: 'Funding · APR',
                align: 'right',
                sortable: true,
                hideBelow: 'lg',
                render: (m) => (
                  <View style={{ alignItems: 'flex-end' }}>
                    <Cell mono color={m.funding >= 0 ? t.palette.upText : t.palette.downText}>
                      {fmtPct(m.funding, { dp: 4, sign: true })}
                    </Cell>
                    <Text style={t.type.figureMeta}>{fmtPct(m.funding * 24 * 365, { dp: 1, sign: true })}</Text>
                  </View>
                ),
              },
              {
                key: 'pin',
                header: '',
                width: 44,
                align: 'right',
                interactive: true,
                render: (m) => {
                  const pinned = state.favoriteMarkets.includes(m.coin);
                  return (
                    <Pressable
                      onPress={() => {
                        ws.toggleFavoriteMarket(m.coin);
                        toast.show({ title: pinned ? `Unpinned ${displaySymbol(m.coin)}` : `Pinned ${displaySymbol(m.coin)}` });
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={pinned ? `Unpin ${displaySymbol(m.coin)}` : `Pin ${displaySymbol(m.coin)}`}
                      hitSlop={8}
                      style={{ padding: 4 }}
                    >
                      <Icon name={pinned ? 'starFill' : 'star'} size={16} color={pinned ? t.palette.gold : t.palette.faint} />
                    </Pressable>
                  );
                },
              },
            ]}
          />
        )}
        {q.data && rows.length > limit ? (
          <View style={{ padding: 16, alignItems: 'center' }}>
            <Button label={`Show ${Math.min(PAGE, rows.length - limit)} more`} variant="secondary" onPress={() => setLimit((l) => l + PAGE)} />
          </View>
        ) : null}
      </Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <SourceNote text={`Source: Hyperliquid metaAndAssetCtxs, main and xyz venues${q.updatedAt ? ` · updated ${formatAgo(q.updatedAt, now)}` : ''}`} />
        {q.loading && q.data ? <Badge label="Refreshing" tone="neutral" /> : null}
      </View>
    </Page>
  );
}
