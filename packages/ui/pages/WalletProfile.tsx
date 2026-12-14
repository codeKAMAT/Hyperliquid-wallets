import { findWallet, isAddress } from '@wallet-monitor/core/domain/config';
import { fmtCompact, fmtDay, fmtPct, fmtPrice, fmtUsd } from '@wallet-monitor/core/saas/format';
import type { PortfolioWindow } from '@wallet-monitor/core/saas/info';
import { findLeader } from '@wallet-monitor/core/saas/leaderboard';
import { activityGrid, dailyDeltas, volumeByCoin } from '@wallet-monitor/core/saas/live';
import { useAccountState, usePortfolio, useRecentFills } from '@wallet-monitor/core/saas/market';
import { useWorkspace } from '@wallet-monitor/core/saas/workspace';
import { useNow, useStore } from '@wallet-monitor/core/state/hooks';
import { useSession } from '@wallet-monitor/core/state/SessionProvider';
import { formatAgo, formatDateTime } from '@wallet-monitor/core/shared/format';
import { addressChunks } from '@wallet-monitor/core/viewmodels/presenters';
import { useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SideTag } from '../components';
import { AddressAvatar, Badge } from '../ds/Badge';
import { Button } from '../ds/Button';
import { AreaChart, BarChart, Donut, Heatmap } from '../ds/charts';
import { EmptyState, Skeleton, SkeletonRows, Stat } from '../ds/Feedback';
import { TextField } from '../ds/Field';
import { Menu, useToast } from '../ds/Overlay';
import { Card, Grid } from '../ds/Surface';
import { Cell, DataTable } from '../ds/Table';
import { Pills, Tabs } from '../ds/Tabs';
import { useBreakpoint } from '../responsive';
import { seriesColors, space } from '../theme';
import { useTheme } from '../ThemeProvider';
import { WalletFeed } from '../WalletFeed';
import { Split } from './Dashboard';
import { Page, useNav } from './Page';
import { CoinGlyph, CopyButton, Money, SideBadge, walletName } from './parts';

type Tab = 'overview' | 'positions' | 'trades' | 'activity' | 'notes';
const RANGES: readonly { value: PortfolioWindow; label: string }[] = [
  { value: 'day', label: '24h' },
  { value: 'week', label: '7d' },
  { value: 'month', label: '30d' },
  { value: 'allTime', label: 'All' },
];

/**
 * Any wallet's profile. Live-desk wallets stream their trades over WebSocket; every other
 * address (leaderboard, pasted) gets the same page from REST: positions, PnL, fills, notes.
 */
export default function WalletProfile() {
  const { address: raw } = useLocalSearchParams<{ address: string }>();
  const address = (typeof raw === 'string' ? raw : '').toLowerCase();
  const nav = useNav();
  if (!isAddress(address)) {
    return (
      <Page>
        <EmptyState icon="warning" title="That isn’t a wallet address" body="Wallet links look like /wallets/0x followed by 40 hex characters." action={{ label: 'Discover traders', href: nav.href('/discover') }} />
      </Page>
    );
  }
  return <Profile key={address} address={address} />;
}

function Profile({ address }: { address: string }) {
  const t = useTheme();
  const nav = useNav();
  const toast = useToast();
  const { atLeast } = useBreakpoint();
  const live = findWallet(address);
  const leader = findLeader(address);
  const name = walletName(address);
  const [tab, setTab] = useState<Tab>('overview');
  const acct = useAccountState(address);
  const pf = usePortfolio(address);
  const { state, ws } = useWorkspace();
  const session = useSession();
  const rules = useStore(session.alerts.state).rules;
  const lists = state.watchlists.filter((w) => !w.live);
  const inLists = state.watchlists.filter((w) => w.addresses.includes(address));
  const a = acct.data;
  const upnl = a?.positions.reduce((s, p) => s + p.unrealizedPnl, 0) ?? 0;
  const lev = a && a.accountValue > 0 ? a.totalNotional / a.accountValue : 0;
  const pnl30 = pf.data?.month.pnl.at(-1)?.v;
  const pnlAll = pf.data?.allTime.pnl.at(-1)?.v;
  const rule = rules[address];

  const header = (
    <View style={{ gap: space.lg }}>
      <View style={{ flexDirection: atLeast('md') ? 'row' : 'column', gap: space.lg, alignItems: atLeast('md') ? 'center' : 'flex-start' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, flex: 1, minWidth: 0 }}>
          <AddressAvatar address={address} size={52} />
          <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <Text style={t.type.h2} accessibilityRole="header" numberOfLines={1}>
                {name}
              </Text>
              {live ? <Badge label="Live stream" tone="up" dot /> : <Badge label="REST · 20s" tone="neutral" />}
              {leader ? <Badge label={`Leaderboard #${leader.rank}`} tone="warn" icon="star" /> : null}
              {inLists.filter((l) => !l.live).map((l) => (
                <Badge key={l.id} label={l.name} tone="brand" icon="bookmark" />
              ))}
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
              {/* Full address, chunked for comparison; copy always copies it unbroken. */}
              <Text style={[t.type.figureMeta, { fontSize: 13 }]} selectable accessibilityLabel={`Wallet address ${address}`}>
                {addressChunks(address).map((c, i, all) => (
                  <Text key={i} style={i === 1 || i === all.length - 1 ? { color: t.palette.fg } : undefined}>
                    {c}
                    {i < all.length - 1 ? ' ' : ''}
                  </Text>
                ))}
              </Text>
              <CopyButton value={address} />
            </View>
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          <Menu
            trigger={(open) => <Button label={inLists.some((l) => !l.live) ? 'In watchlist' : 'Add to watchlist'} icon="bookmark" variant="secondary" onPress={open} />}
            items={lists.map((l) => ({
              label: `${l.addresses.includes(address) ? '✓ ' : ''}${l.name}`,
              icon: 'bookmark' as const,
              onPress: () => {
                const had = l.addresses.includes(address);
                ws.toggleInWatchlist(l.id, address);
                toast.show({ title: had ? `Removed from ${l.name}` : `Added to ${l.name}` });
              },
            }))}
          />
          {live ? <Button label={rule ? `Alert ≥ $${fmtCompact(Number(rule.threshold))}` : 'Set alert'} icon="bell" variant="secondary" href={nav.href(`/wallets/${address}/alert`)} /> : null}
          <Button label="Compare" icon="compare" variant="secondary" href={nav.href(`/compare?w=${address}`)} />
        </View>
      </View>
      <Grid cols={5} min={2} gap="md">
        <Card>
          <Stat label="Account value" value={a ? fmtUsd(a.accountValue, { compact: true }) : '—'} loading={!a && !acct.error} />
        </Card>
        <Card>
          <Stat label="Unrealized PnL" value={a ? fmtUsd(upnl, { compact: true, sign: true }) : '—'} tone={upnl > 0 ? 'up' : upnl < 0 ? 'down' : undefined} loading={!a && !acct.error} />
        </Card>
        <Card>
          <Stat label="Leverage" value={a ? `${lev.toFixed(2)}×` : '—'} caption={a ? `$${fmtCompact(a.marginUsed)} margin` : undefined} loading={!a && !acct.error} />
        </Card>
        <Card>
          <Stat label="30d PnL" value={pnl30 !== undefined ? fmtUsd(pnl30, { compact: true, sign: true }) : '—'} tone={pnl30 && pnl30 > 0 ? 'up' : pnl30 && pnl30 < 0 ? 'down' : undefined} loading={!pf.data && !pf.error} />
        </Card>
        <Card>
          <Stat label="All-time PnL" value={pnlAll !== undefined ? fmtUsd(pnlAll, { compact: true, sign: true }) : '—'} caption={pf.data ? `$${fmtCompact(pf.data.allTime.volume)} volume` : undefined} loading={!pf.data && !pf.error} />
        </Card>
      </Grid>
      <Tabs
        value={tab}
        onChange={setTab}
        accessibilityLabel="Wallet sections"
        tabs={[
          { value: 'overview', label: 'Overview', icon: 'overview' },
          { value: 'positions', label: 'Positions', icon: 'layers', count: a?.positions.length },
          { value: 'trades', label: live ? 'Live trades' : 'Trades', icon: live ? 'bolt' : 'list' },
          { value: 'activity', label: 'Activity', icon: 'pulse' },
          { value: 'notes', label: 'Notes', icon: 'note', count: state.notes[address] ? 1 : undefined },
        ]}
      />
    </View>
  );

  // The live tape owns its own scrolling list, so it sits under a fixed header.
  if (tab === 'trades' && live) {
    return (
      <View style={t.common.screen}>
        <ScrollView style={{ flexGrow: 0, maxHeight: '45%' }} contentContainerStyle={{ padding: atLeast('lg') ? space.xxl : space.lg, paddingBottom: 0, maxWidth: 1240 + 64, width: '100%', alignSelf: 'center' }}>
          {header}
        </ScrollView>
        <View style={{ flex: 1, maxWidth: 1240 + 64, width: '100%', alignSelf: 'center' }}>
          <WalletFeed wallet={live} embedded />
        </View>
      </View>
    );
  }

  return (
    <Page onRefresh={acct.refetch} refreshing={acct.loading && !!acct.data}>
      {header}
      {acct.error && !a ? <EmptyState icon="warning" title="Couldn’t load this wallet" body={acct.error} action={{ label: 'Retry', onPress: acct.refetch }} /> : null}
      {tab === 'overview' ? <OverviewTab address={address} /> : null}
      {tab === 'positions' ? <PositionsTab address={address} /> : null}
      {tab === 'trades' ? <RestTradesTab address={address} /> : null}
      {tab === 'activity' ? <ActivityTab address={address} /> : null}
      {tab === 'notes' ? <NotesTab address={address} /> : null}
    </Page>
  );
}

function OverviewTab({ address }: { address: string }) {
  const t = useTheme();
  const [range, setRange] = useState<PortfolioWindow>('month');
  const pf = usePortfolio(address);
  const acct = useAccountState(address);
  const s = pf.data?.[range];
  const daily = useMemo(() => (pf.data ? dailyDeltas(pf.data.month.pnl).slice(-30) : []), [pf.data]);
  const colors = seriesColors(t.palette);
  const positions = acct.data?.positions ?? [];
  const slices = positions.slice(0, 6).map((p, i) => ({ label: `${p.coin} ${p.side === 'long' ? 'L' : 'S'}`, value: p.positionValue, color: colors[i % colors.length] }));
  return (
    <>
      <Card title="Performance" action={<Pills size="sm" options={RANGES} value={range} onChange={setRange} accessibilityLabel="Range" />}>
        {pf.error && !pf.data ? (
          <EmptyState compact icon="warning" title="No portfolio history" body={pf.error} action={{ label: 'Retry', onPress: pf.refetch }} />
        ) : !s ? (
          <Skeleton h={260} r={12} />
        ) : (
          <Split ratio={[1, 1]}>
            <View style={{ gap: 6 }}>
              <Text style={t.type.section}>Account value</Text>
              <AreaChart data={s.equity} label="Account value" timeFormat={range === 'day' ? 'hour' : 'day'} />
            </View>
            <View style={{ gap: 6 }}>
              <Text style={t.type.section}>Cumulative PnL</Text>
              <AreaChart data={s.pnl} signed label="Cumulative PnL" timeFormat={range === 'day' ? 'hour' : 'day'} />
            </View>
          </Split>
        )}
      </Card>
      <Split ratio={[3, 2]}>
        <Card title="Daily PnL · 30 days" subtitle={daily.length ? `${daily.filter((d) => d.v > 0).length} green days of ${daily.length}` : undefined}>
          {daily.length ? <BarChart data={daily} label="Daily PnL" /> : <Skeleton h={160} r={12} />}
        </Card>
        <Card title="Position mix" subtitle="Share of open notional">
          {!acct.data ? <Skeleton h={150} w={150} r={75} /> : slices.length ? <Donut slices={slices} size={140} center={`${positions.length}`} centerLabel="open" /> : <EmptyState compact icon="layers" title="Flat" body="No open perp positions right now." />}
        </Card>
      </Split>
    </>
  );
}

function PositionsTab({ address }: { address: string }) {
  const t = useTheme();
  const nav = useNav();
  const acct = useAccountState(address);
  const now = useNow();
  if (!acct.data) return <SkeletonRows rows={5} />;
  const a = acct.data;
  return (
    <Card title="Open positions" subtitle={`Updated ${formatAgo(acct.updatedAt, now)} · refreshes every 20s`} padded={false}>
      <DataTable
        rows={a.positions}
        keyOf={(p) => p.coin}
        onRowPress={(p) => nav.go(`/markets/${encodeURIComponent(p.coin)}`)}
        empty={<EmptyState compact icon="layers" title="No open positions" body="This wallet is flat in perps right now." />}
        columns={[
          {
            key: 'c',
            header: 'Market',
            flex: 1.2,
            render: (p) => (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <CoinGlyph coin={p.coin} size={24} />
                <Text style={[t.type.label, { color: t.palette.fg, fontWeight: '600' }]}>{p.coin}</Text>
              </View>
            ),
          },
          { key: 's', header: 'Side', width: 64, render: (p) => <SideBadge side={p.side} /> },
          { key: 'z', header: 'Size', align: 'right', hideBelow: 'md', render: (p) => <Cell mono>{Math.abs(p.size).toLocaleString('en-US', { maximumFractionDigits: 4 })}</Cell> },
          { key: 'v', header: 'Value', align: 'right', render: (p) => <Cell mono strong>{fmtUsd(p.positionValue, { compact: true })}</Cell> },
          { key: 'e', header: 'Entry', align: 'right', hideBelow: 'sm', render: (p) => <Cell mono>{fmtPrice(p.entryPx)}</Cell> },
          { key: 'u', header: 'uPnL · ROE', align: 'right', render: (p) => (
              <View style={{ alignItems: 'flex-end' }}>
                <Money value={p.unrealizedPnl} compact />
                <Text style={t.type.figureMeta}>{fmtPct(p.roe, { sign: true })}</Text>
              </View>
            ) },
          { key: 'l', header: 'Liq. price', align: 'right', hideBelow: 'lg', render: (p) => <Cell mono muted>{p.liquidationPx ? fmtPrice(p.liquidationPx) : '—'}</Cell> },
          { key: 'x', header: 'Lev.', align: 'right', hideBelow: 'md', width: 70, render: (p) => <Cell mono>{`${p.leverage}× ${p.leverageType === 'cross' ? 'X' : 'I'}`}</Cell> },
          { key: 'f', header: 'Funding', align: 'right', hideBelow: 'xl', render: (p) => <Money value={-p.fundingSinceOpen} compact /> },
        ]}
      />
    </Card>
  );
}

function RestTradesTab({ address }: { address: string }) {
  const q = useRecentFills(address);
  const now = useNow();
  const [limit, setLimit] = useState(50);
  if (q.error && !q.data) return <EmptyState icon="warning" title="Couldn’t load trades" body={q.error} action={{ label: 'Retry', onPress: q.refetch }} />;
  if (!q.data) return <SkeletonRows rows={8} />;
  return (
    <Card title="Recent trades" subtitle={`Latest ${q.data.length.toLocaleString()} fills (aggregated by time) · not streamed live`} padded={false}>
      <DataTable
        rows={q.data.slice(0, limit)}
        keyOf={(f) => f.key}
        dense
        empty={<EmptyState compact icon="list" title="No perp trades" body="This wallet has no recent perp fills." />}
        columns={[
          { key: 's', header: 'Side', width: 60, render: (f) => <SideTag side={f.side} /> },
          { key: 'c', header: 'Market', render: (f) => <Cell strong>{f.coin}</Cell> },
          { key: 'd', header: 'Direction', hideBelow: 'md', render: (f) => <Cell muted>{f.dir}</Cell> },
          { key: 'p', header: 'Size @ price', align: 'right', hideBelow: 'sm', render: (f) => <Cell mono>{`${f.sz} @ ${fmtPrice(Number(f.px))}`}</Cell> },
          { key: 'n', header: 'Notional', align: 'right', render: (f) => <Cell mono strong>{f.notionalText}</Cell> },
          { key: 'r', header: 'Closed PnL', align: 'right', hideBelow: 'lg', render: (f) => (Number(f.closedPnl) ? <Money value={Number(f.closedPnl)} compact /> : <Cell muted>—</Cell>) },
          { key: 't', header: 'Time', align: 'right', render: (f) => <Cell mono muted>{formatDateTime(f.time, now)}</Cell> },
        ]}
      />
      {q.data.length > limit ? (
        <View style={{ padding: 16, alignItems: 'center' }}>
          <Button label="Show 50 more" variant="secondary" onPress={() => setLimit((l) => l + 50)} />
        </View>
      ) : null}
    </Card>
  );
}

function ActivityTab({ address }: { address: string }) {
  const t = useTheme();
  const q = useRecentFills(address);
  const grid = useMemo(() => activityGrid(q.data ?? []), [q.data]);
  const coins = useMemo(() => volumeByCoin(q.data ?? []).slice(0, 8), [q.data]);
  const maxUsd = coins[0]?.usd ?? 1;
  if (!q.data) return q.error ? <EmptyState icon="warning" title="Couldn’t load activity" body={q.error} /> : <SkeletonRows rows={6} />;
  const first = q.data.at(-1);
  return (
    <Split ratio={[3, 2]}>
      <Card title="When this wallet trades" subtitle={first ? `${q.data.length.toLocaleString()} fills since ${fmtDay(first.time)}, your local time` : undefined}>
        <Heatmap grid={grid} label="Fills by weekday and hour" />
      </Card>
      <Card title="Most traded" subtitle="Notional by market, same period">
        <View style={{ gap: 10 }}>
          {coins.map((c) => (
            <View key={c.coin} style={{ gap: 4 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={[t.type.label, { color: t.palette.fg }]}>{c.coin}</Text>
                <Text style={t.type.figureMeta}>
                  ${fmtCompact(c.usd)} · {c.count} fills
                </Text>
              </View>
              <View style={{ height: 6, borderRadius: 3, backgroundColor: t.palette.board }}>
                <View style={{ width: `${(c.usd / maxUsd) * 100}%`, height: 6, borderRadius: 3, backgroundColor: t.palette.brand }} />
              </View>
            </View>
          ))}
        </View>
      </Card>
    </Split>
  );
}

function NotesTab({ address }: { address: string }) {
  const t = useTheme();
  const { state, ws } = useWorkspace();
  const toast = useToast();
  const note = state.notes[address];
  const [text, setText] = useState(note?.text ?? '');
  const now = useNow();
  const dirty = text !== (note?.text ?? '');
  return (
    <Card title="Team notes" subtitle="Shared with everyone in the workspace. Markdown is kept as plain text.">
      <View style={{ gap: 12 }}>
        <TextField value={text} onChangeText={setText} multiline rows={8} placeholder="Thesis, size patterns, what to watch for… e.g. “Scales into SOL shorts before unlocks; alert ≥ $250K.”" />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Button
            label="Save note"
            disabled={!dirty}
            onPress={() => {
              ws.setNote(address, text);
              toast.show({ title: text.trim() ? 'Note saved' : 'Note removed' });
            }}
          />
          {dirty ? <Button label="Discard" variant="ghost" onPress={() => setText(note?.text ?? '')} /> : null}
          <Text style={t.type.small}>{note ? `Last edited by ${note.author} · ${formatAgo(note.updatedAt, now)}` : 'No note yet'}</Text>
        </View>
      </View>
    </Card>
  );
}
