import { WALLETS, isAddress } from '@wallet-monitor/core/domain/config';
import { fmtCompact, fmtPct, fmtUsd } from '@wallet-monitor/core/saas/format';
import type { PortfolioWindow } from '@wallet-monitor/core/saas/info';
import { LEADERBOARD, leaderName } from '@wallet-monitor/core/saas/leaderboard';
import { maxDrawdown, returnSeries, useAccountStates, usePortfolios } from '@wallet-monitor/core/saas/live';
import { useWorkspace } from '@wallet-monitor/core/saas/workspace';
import { useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Icon } from '../components';
import { AddressAvatar } from '../ds/Badge';
import { Button } from '../ds/Button';
import { LinesChart } from '../ds/charts';
import { EmptyState, Skeleton } from '../ds/Feedback';
import { TextField } from '../ds/Field';
import { Dialog } from '../ds/Overlay';
import { Card, PageHeader } from '../ds/Surface';
import { Pills } from '../ds/Tabs';
import { useBreakpoint } from '../responsive';
import { useTheme } from '../ThemeProvider';
import { radius, seriesColors } from '../theme';
import { Page, useNav } from './Page';
import { WalletIdentity, walletName } from './parts';

const MAX = 4;
const RANGES: readonly { value: PortfolioWindow; label: string }[] = [
  { value: 'week', label: '7d' },
  { value: 'month', label: '30d' },
  { value: 'allTime', label: 'All-time' },
];

/** Up to four wallets side by side: return curves on one axis, then the numbers in a grid. */
export default function Compare() {
  const t = useTheme();
  const nav = useNav();
  const { atLeast } = useBreakpoint();
  const padX = atLeast('sm') ? 24 : 16;
  const { state } = useWorkspace();
  const params = useLocalSearchParams<{ w?: string }>();
  const initial = useMemo(() => {
    const fromLink = (typeof params.w === 'string' ? params.w.split(',') : []).map((a) => a.toLowerCase()).filter(isAddress);
    const seed = [...fromLink, ...WALLETS.map((w) => w.address), LEADERBOARD.rows[0]?.address].filter((a): a is string => !!a);
    return [...new Set(seed)].slice(0, 3);
  }, [params.w]);
  const [picked, setPicked] = useState<string[]>(initial);
  const [range, setRange] = useState<PortfolioWindow>('month');
  const [addOpen, setAddOpen] = useState(false);
  const [search, setSearch] = useState('');
  const pf = usePortfolios(picked);
  const acct = useAccountStates(picked, 60_000);
  const colors = seriesColors(t.palette);

  const series = picked.map((a, i) => {
    const p = pf.data?.[a]?.[range];
    return { label: walletName(a, state.walletAliases), color: colors[i % colors.length], data: p ? returnSeries(p.equity, p.pnl) : [] };
  });

  const add = (a: string) => setPicked((cur) => (cur.includes(a) || cur.length >= MAX ? cur : [...cur, a]));
  const remove = (a: string) => setPicked((cur) => cur.filter((x) => x !== a));
  const q = search.trim().toLowerCase();
  const validAddr = isAddress(q);
  const candidates = [
    ...WALLETS.map((w) => ({ address: w.address, name: walletName(w.address, state.walletAliases), hint: 'Live desk' })),
    ...LEADERBOARD.rows.map((r) => ({ address: r.address, name: state.walletAliases[r.address] ?? leaderName(r), hint: `#${r.rank} · $${fmtCompact(r.accountValue)}` })),
  ]
    .filter((c) => !picked.includes(c.address) && (!q || c.name.toLowerCase().includes(q) || c.address.includes(q)))
    .slice(0, 10);

  const metrics: { label: string; value: (a: string) => string; tone?: (a: string) => number }[] = [
    { label: 'Account value', value: (a) => (acct.data?.[a] ? fmtUsd(acct.data[a]!.accountValue, { compact: true }) : '—') },
    {
      label: 'Unrealized PnL',
      value: (a) => (acct.data?.[a] ? fmtUsd(acct.data[a]!.positions.reduce((s, p) => s + p.unrealizedPnl, 0), { compact: true, sign: true }) : '—'),
      tone: (a) => acct.data?.[a]?.positions.reduce((s, p) => s + p.unrealizedPnl, 0) ?? 0,
    },
    { label: 'Leverage', value: (a) => (acct.data?.[a] && acct.data[a]!.accountValue > 0 ? `${(acct.data[a]!.totalNotional / acct.data[a]!.accountValue).toFixed(2)}×` : '—') },
    { label: 'Open positions', value: (a) => (acct.data?.[a] ? String(acct.data[a]!.positions.length) : '—') },
    { label: `PnL · ${RANGES.find((r) => r.value === range)?.label}`, value: (a) => fmtOr(pf.data?.[a]?.[range].pnl.at(-1)?.v, (v) => fmtUsd(v, { compact: true, sign: true })), tone: (a) => pf.data?.[a]?.[range].pnl.at(-1)?.v ?? 0 },
    { label: 'Return', value: (a) => fmtOr(series[picked.indexOf(a)]?.data.at(-1)?.v, (v) => fmtPct(v / 100, { sign: true })), tone: (a) => series[picked.indexOf(a)]?.data.at(-1)?.v ?? 0 },
    { label: 'Max drawdown', value: (a) => fmtOr(pf.data?.[a] ? maxDrawdown(pf.data[a]![range].equity) : undefined, (v) => `−${(v * 100).toFixed(1)}%`) },
    { label: 'Volume', value: (a) => fmtOr(pf.data?.[a]?.[range].volume, (v) => `$${fmtCompact(v)}`) },
  ];

  const shared = useMemo(() => {
    const by = new Map<string, { address: string; side: 'long' | 'short' }[]>();
    for (const a of picked) for (const p of acct.data?.[a]?.positions ?? []) by.set(p.coin, [...(by.get(p.coin) ?? []), { address: a, side: p.side }]);
    return [...by.entries()].filter(([, v]) => v.length > 1).sort((x, y) => y[1].length - x[1].length);
  }, [acct.data, picked]);

  return (
    <Page>
      <PageHeader eyebrow="Research" title="Compare wallets" description="Returns are PnL over equity at the start of the window, so deposits and withdrawals don’t look like gains." actions={<Pills options={RANGES} value={range} onChange={setRange} accessibilityLabel="Range" />} />

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        {picked.map((a, i) => (
          <View key={a} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 6, paddingRight: 4, paddingVertical: 4, borderRadius: radius.pill, borderWidth: 1.5, borderColor: colors[i % colors.length], backgroundColor: t.palette.surface }}>
            <AddressAvatar address={a} size={22} />
            <Pressable onPress={() => nav.go(`/wallets/${a}`)} accessibilityRole="link">
              <Text style={[t.type.label, { color: t.palette.fg }]}>{walletName(a, state.walletAliases)}</Text>
            </Pressable>
            <Pressable onPress={() => remove(a)} accessibilityRole="button" accessibilityLabel={`Remove ${walletName(a, state.walletAliases)}`} hitSlop={6} style={{ padding: 4 }}>
              <Icon name="close" size={14} color={t.palette.muted} />
            </Pressable>
          </View>
        ))}
        {picked.length < MAX ? (
          <Button label="Add wallet" icon="add" size="sm" variant="secondary" onPress={() => setAddOpen(true)} />
        ) : (
          <Text style={t.type.small}>Up to {MAX} wallets</Text>
        )}
      </View>

      {picked.length === 0 ? (
        <EmptyState icon="compare" title="Pick wallets to compare" body="Add live-desk wallets, leaderboard traders, or paste any address." />
      ) : (
        <>
          <Card title="Return over time" subtitle="Cumulative PnL ÷ starting equity">
            {pf.data ? <LinesChart series={series} label="Return comparison" /> : <Skeleton h={260} r={12} />}
          </Card>
          <Card title="Side by side" padded={false}>
            <ScrollView horizontal={!atLeast('sm')} showsHorizontalScrollIndicator={false} focusable={!atLeast('sm')} role={!atLeast('sm') ? 'region' : undefined} aria-label={!atLeast('sm') ? 'Side by side comparison' : undefined}>
              <View style={{ minWidth: atLeast('sm') ? '100%' : Math.max(420, 140 + picked.length * 90) }}>
                <View style={{ flexDirection: 'row', gap: 12, paddingHorizontal: padX, paddingVertical: 10, backgroundColor: t.palette.board }}>
                  <Text style={[t.type.section, { flex: 1.2 }]}>Metric</Text>
                  {picked.map((a, i) => (
                    <View key={a} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 6, minWidth: 0 }}>
                      <View style={{ width: 8, height: 8, borderRadius: 4, flexShrink: 0, backgroundColor: colors[i % colors.length] }} />
                      <Text style={[t.type.section, { color: t.palette.fg }]} numberOfLines={1}>
                        {walletName(a, state.walletAliases)}
                      </Text>
                    </View>
                  ))}
                </View>
                {metrics.map((m) => (
                  <View key={m.label} style={{ flexDirection: 'row', gap: 12, paddingHorizontal: padX, paddingVertical: 12, borderTopWidth: 1, borderTopColor: t.palette.line }}>
                    <Text style={[t.type.meta, { flex: 1.2 }]}>{m.label}</Text>
                    {picked.map((a) => {
                      const v = m.tone?.(a) ?? 0;
                      return (
                        <Text key={a} style={[t.type.figure, { flex: 1, textAlign: 'right', fontSize: 14, color: m.tone ? (v > 0 ? t.palette.upText : v < 0 ? t.palette.downText : t.palette.fg) : t.palette.fg }]} numberOfLines={1}>
                          {m.value(a)}
                        </Text>
                      );
                    })}
                  </View>
                ))}
              </View>
            </ScrollView>
          </Card>
          <Card title="Overlapping positions" subtitle="Markets held by two or more of these wallets right now">
            {shared.length === 0 ? (
              <Text style={t.type.meta}>{acct.data ? 'No overlap — these wallets hold different markets.' : 'Loading positions…'}</Text>
            ) : (
              <View style={{ gap: 10 }}>
                {shared.map(([coin, holders]) => {
                  const longs = holders.filter((h) => h.side === 'long').length;
                  return (
                    <View key={coin} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                      <Text style={[t.type.label, { width: 80, color: t.palette.fg }]}>{coin}</Text>
                      <Text style={[t.type.meta, { flex: 1 }]} numberOfLines={1}>
                        {holders.map((h) => `${walletName(h.address, state.walletAliases)} ${h.side === 'long' ? '▲' : '▼'}`).join(' · ')}
                      </Text>
                      <Text style={[t.type.figureMeta, { color: longs === holders.length ? t.palette.upText : longs === 0 ? t.palette.downText : t.palette.gold }]}>{longs === holders.length ? 'All long' : longs === 0 ? 'All short' : 'Split'}</Text>
                    </View>
                  );
                })}
              </View>
            )}
          </Card>
        </>
      )}

      <Dialog
        open={addOpen}
        onClose={() => (setAddOpen(false), setSearch(''))}
        title="Add wallet to compare"
        description="Search the live desk or 240 ranked traders, or paste any 0x address."
        footer={
          <>
            <Button label="Close" variant="ghost" onPress={() => (setAddOpen(false), setSearch(''))} />
            {validAddr ? (
              <Button
                label="Add address"
                onPress={() => {
                  add(q);
                  setSearch('');
                  setAddOpen(false);
                }}
              />
            ) : null}
          </>
        }
      >
        <TextField label="Search or paste address" value={search} onChangeText={setSearch} icon="search" autoCapitalize="none" placeholder="Trader name or 0x…" autoFocus />
        <View style={{ gap: 8 }}>
          {candidates.map((c) => (
            <View key={c.address} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <WalletIdentity address={c.address} name={c.name} size={28} sub={c.hint} />
              <Button
                label="Add"
                size="sm"
                variant="secondary"
                icon="add"
                onPress={() => {
                  add(c.address);
                  setSearch('');
                  setAddOpen(false);
                }}
              />
            </View>
          ))}
        </View>
      </Dialog>
    </Page>
  );
}

function fmtOr(v: number | undefined, f: (v: number) => string): string {
  return v === undefined || !Number.isFinite(v) ? '—' : f(v);
}
