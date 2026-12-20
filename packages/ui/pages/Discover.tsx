import { fmtCompact, fmtDayYear, fmtPct } from '@wallet-monitor/core/saas/format';
import { LEADERBOARD, LEADER_WINDOWS, type LeaderRow, type LeaderSort, type LeaderWindow, WINDOW_LABEL, leaderName, rankLeaders } from '@wallet-monitor/core/saas/leaderboard';
import { useAccountStates } from '@wallet-monitor/core/saas/live';
import { useWorkspace } from '@wallet-monitor/core/saas/workspace';
import React, { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Badge } from '../ds/Badge';
import { Button } from '../ds/Button';
import { EmptyState } from '../ds/Feedback';
import { TextField } from '../ds/Field';
import { Menu, useToast } from '../ds/Overlay';
import { Card, Grid, PageHeader } from '../ds/Surface';
import { Cell, DataTable } from '../ds/Table';
import { Pills } from '../ds/Tabs';
import { Spoken } from '../ds/VisuallyHidden';
import { useBreakpoint } from '../responsive';
import { space } from '../theme';
import { useTheme } from '../ThemeProvider';
import { Page, useNav } from './Page';
import { Money, SourceNote, WalletIdentity } from './parts';

const PAGE = 25;
type Tier = 'all' | '1m' | '10m' | 'profitable';

/**
 * The leaderboard as a research tool: rank by PnL, ROI, volume or size over any window, then
 * open a wallet, drop it into a watchlist, or queue up to 4 traders to compare side by side.
 */
export default function Discover() {
  const t = useTheme();
  const nav = useNav();
  const { state } = useWorkspace();
  // On a phone the action column shrinks to one icon button, so PnL keeps its room.
  const roomy = useBreakpoint().atLeast('sm');
  const [window, setWindow] = useState<LeaderWindow>('month');
  const [sort, setSort] = useState<LeaderSort>('pnl');
  const [tier, setTier] = useState<Tier>('all');
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const [compareIds, setCompareIds] = useState<string[]>([]);

  const rows = useMemo(() => {
    const base = rankLeaders(LEADERBOARD.rows, window, sort, query);
    if (tier === '1m') return base.filter((r) => r.accountValue >= 1_000_000);
    if (tier === '10m') return base.filter((r) => r.accountValue >= 10_000_000);
    if (tier === 'profitable') return base.filter((r) => r.pnl[window] > 0);
    return base;
  }, [window, sort, query, tier]);
  const featured = rows.slice(0, 3);
  const live = useAccountStates(featured.map((r) => r.address), 60_000);

  const toggleCompare = (addr: string) =>
    setCompareIds((cur) => (cur.includes(addr) ? cur.filter((x) => x !== addr) : cur.length >= 4 ? cur : [...cur, addr]));

  return (
    <Page>
      <PageHeader
        eyebrow="Research"
        title="Discover traders"
        description={`The ${LEADERBOARD.rows.length} most profitable Hyperliquid accounts above $100K, ranked your way. Leaderboard snapshot from ${fmtDayYear(LEADERBOARD.takenAt)}; positions are live.`}
        actions={
          compareIds.length > 0 ? (
            <>
              <Button label="Clear" variant="ghost" onPress={() => setCompareIds([])} />
              <Button label={`Compare (${compareIds.length}/4)`} icon="compare" href={nav.href(`/compare?w=${compareIds.join(',')}`)} />
            </>
          ) : undefined
        }
      />
      <Grid cols={3} min={1} stagger>
        {featured.map((r, i) => {
          const acct = live.data?.[r.address];
          const display = state.walletAliases[r.address] ?? leaderName(r);
          return (
            <Card key={r.address} lift tone={i === 0 ? 'gold' : i === 1 ? 'brand' : 'default'}>
              <Pressable onPress={() => nav.go(`/wallets/${r.address}`)} accessibilityRole="link">
                <Spoken text={`${display}, number ${i + 1} by ${WINDOW_LABEL[window]} PnL`} style={{ gap: 14 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    <WalletIdentity address={r.address} name={display} size={36} />
                    <Badge label={`#${i + 1}`} tone={i === 0 ? 'warn' : 'neutral'} />
                  </View>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <View style={{ gap: 2 }}>
                      <Text style={t.type.section}>{WINDOW_LABEL[window]} PnL</Text>
                      <Money value={r.pnl[window]} compact size={18} strong />
                    </View>
                    <View style={{ gap: 2, alignItems: 'flex-end' }}>
                      <Text style={t.type.section}>ROI</Text>
                      <Text style={[t.type.figure, { color: r.roi[window] >= 0 ? t.palette.upText : t.palette.downText }]}>{fmtPct(r.roi[window], { sign: true })}</Text>
                    </View>
                  </View>
                  <Text style={t.type.meta} numberOfLines={1}>
                    {acct ? `${acct.positions.length} open positions · ${acct.positions.slice(0, 3).map((p) => `${p.side === 'long' ? '▲' : '▼'} ${p.coin}`).join('  ') || 'flat'}` : 'Loading live positions…'}
                  </Text>
                </Spoken>
              </Pressable>
            </Card>
          );
        })}
      </Grid>

      <Card padded={false}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, alignItems: 'center', paddingHorizontal: roomy ? space.xl : space.lg, paddingVertical: space.lg }}>
          <TextField size="sm" value={query} onChangeText={(v) => (setQuery(v), setLimit(PAGE))} placeholder="Search name or address" icon="search" style={{ flex: 1, minWidth: 180, maxWidth: 300 }} autoCapitalize="none" />
          <Pills size="sm" scrollable options={LEADER_WINDOWS.map((w) => ({ value: w, label: WINDOW_LABEL[w] }))} value={window} onChange={setWindow} accessibilityLabel="Window" />
          <Pills
            size="sm"
            scrollable
            options={[
              { value: 'pnl', label: 'PnL' },
              { value: 'roi', label: 'ROI' },
              { value: 'volume', label: 'Volume' },
              { value: 'accountValue', label: 'Equity' },
            ]}
            value={sort}
            onChange={setSort}
            accessibilityLabel="Rank by"
          />
          <Pills
            size="sm"
            scrollable
            options={[
              { value: 'all', label: 'All' },
              { value: '1m', label: '$1M+' },
              { value: '10m', label: '$10M+' },
              { value: 'profitable', label: 'Profitable' },
            ]}
            value={tier}
            onChange={(v) => (setTier(v), setLimit(PAGE))}
            accessibilityLabel="Equity filter"
          />
        </View>
        <DataTable
          rows={rows.slice(0, limit)}
          keyOf={(r) => r.address}
          onRowPress={(r) => nav.go(`/wallets/${r.address}`)}
          rowLabel={(r) => `${state.walletAliases[r.address] ?? leaderName(r)}, ${WINDOW_LABEL[window]} PnL ${fmtCompact(r.pnl[window])} dollars`}
          empty={<EmptyState compact icon="search" title="No traders match" body="Try loosening the equity filter or searching another address." />}
          columns={[
            { key: 'rank', header: '#', width: 36, render: (_, i) => <Cell mono muted>{i + 1}</Cell> },
            { key: 'who', header: 'Trader', flex: 2, render: (r) => <WalletIdentity address={r.address} name={state.walletAliases[r.address] ?? leaderName(r)} size={28} /> },
            { key: 'pnl', header: `PnL ${WINDOW_LABEL[window]}`, align: 'right', render: (r) => <Money value={r.pnl[window]} compact strong /> },
            { key: 'roi', header: 'ROI', align: 'right', hideBelow: 'sm', render: (r) => <Cell mono color={r.roi[window] >= 0 ? t.palette.upText : t.palette.downText}>{fmtPct(r.roi[window], { sign: true })}</Cell> },
            { key: 'vol', header: 'Volume', align: 'right', hideBelow: 'md', render: (r) => <Cell mono>${fmtCompact(r.volume[window])}</Cell> },
            { key: 'av', header: 'Equity', align: 'right', hideBelow: 'md', render: (r) => <Cell mono>${fmtCompact(r.accountValue)}</Cell> },
            {
              key: 'act',
              header: '',
              width: roomy ? 180 : 32,
              align: 'right',
              interactive: true,
              render: (r) => {
                if (!roomy) return <TrackButton row={r} compact />;
                const selected = compareIds.includes(r.address);
                return (
                  <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                    <Button
                      label={selected ? 'Added' : 'Compare'}
                      icon={selected ? 'check' : 'compare'}
                      iconOnly
                      size="sm"
                      variant={selected ? 'primary' : 'ghost'}
                      onPress={() => toggleCompare(r.address)}
                    />
                    <Button label={`Copy ${state.walletAliases[r.address] ?? leaderName(r)}`} icon="copyTrade" iconOnly size="sm" variant="ghost" href={nav.href(`/copy?leader=${r.address}`)} />
                    <TrackButton row={r} />
                  </View>
                );
              },
            },
          ]}
        />
        {rows.length > limit ? (
          <View style={{ padding: 16, alignItems: 'center' }}>
            <Button label={`Show more (${rows.length - limit} left)`} variant="secondary" onPress={() => setLimit((l) => l + PAGE)} />
          </View>
        ) : null}
      </Card>
      <SourceNote text="Rankings: Hyperliquid stats leaderboard (snapshot). Positions: live clearinghouseState." />
    </Page>
  );
}

/** "Track" adds the wallet to a watchlist; the menu lists every editable list. */
function TrackButton({ row, compact }: { row: LeaderRow; compact?: boolean }) {
  const { state, ws } = useWorkspace();
  const toast = useToast();
  const lists = state.watchlists.filter((w) => !w.live);
  const tracked = lists.filter((l) => l.addresses.includes(row.address));
  return (
    <Menu
      trigger={(open) => (
        <Button
          label={tracked.length ? 'Tracked' : 'Track'}
          icon={tracked.length ? 'check' : 'add'}
          iconOnly={compact}
          size="sm"
          variant={tracked.length ? 'subtle' : 'secondary'}
          onPress={open}
          // One width for both labels, so the compare buttons beside them stay in a column.
          style={compact ? undefined : { width: 100 }}
        />
      )}
      items={[
        ...lists.map((l) => ({
          label: `${l.addresses.includes(row.address) ? '✓ ' : ''}${l.name}`,
          icon: 'bookmark' as const,
          onPress: () => {
            const had = l.addresses.includes(row.address);
            ws.toggleInWatchlist(l.id, row.address);
            toast.show({ title: had ? `Removed from ${l.name}` : `Added to ${l.name}`, body: leaderName(row) });
          },
        })),
        'divider' as const,
        {
          label: 'New watchlist with this wallet',
          icon: 'add' as const,
          onPress: () => {
            ws.createWatchlist(`${leaderName(row)} & co`, 'Created from Discover', [row.address]);
            toast.show({ title: 'Watchlist created', body: leaderName(row) });
          },
        },
      ]}
    />
  );
}
