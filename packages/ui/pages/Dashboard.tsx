import { WALLETS, isAddress } from '@wallet-monitor/core/domain/config';
import { fmtCompact, fmtPct, fmtPrice, fmtUsd, shortAddr } from '@wallet-monitor/core/saas/format';
import type { PortfolioWindow } from '@wallet-monitor/core/saas/info';
import { LEADERBOARD, leaderName } from '@wallet-monitor/core/saas/leaderboard';
import { LIVE_ADDRESSES, aggregateExposure, aggregatePortfolioSeries, useAccountStates, useLiveTape, usePortfolios } from '@wallet-monitor/core/saas/live';
import { useMarkets, usePortfolio } from '@wallet-monitor/core/saas/market';
import { useWorkspace } from '@wallet-monitor/core/saas/workspace';
import { useNow, useStore } from '@wallet-monitor/core/state/hooks';
import { useSession } from '@wallet-monitor/core/state/SessionProvider';
import { formatAgo } from '@wallet-monitor/core/shared/format';
import React, { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Icon, SideTag } from '../components';
import { Badge, Delta } from '../ds/Badge';
import { Button } from '../ds/Button';
import { TextField } from '../ds/Field';
import { Dialog } from '../ds/Overlay';
import { PressableLink } from '../ds/PressableLink';
import { VisuallyHidden } from '../ds/VisuallyHidden';
import { AreaChart, Donut, useFillHeight } from '../ds/charts';
import { EmptyState, Skeleton, SkeletonRows, Stat } from '../ds/Feedback';
import { Card, CardFill, Grid, PageHeader } from '../ds/Surface';
import { Pills } from '../ds/Tabs';
import { useBreakpoint } from '../responsive';
import { radius, seriesColors, space } from '../theme';
import { useTheme } from '../ThemeProvider';
import { Page, useNav } from './Page';
import { CoinGlyph, Money, SourceNote, WalletIdentity, walletName } from './parts';

type PressState = { pressed: boolean; hovered?: boolean };

const METRICS: readonly { value: 'pnl' | 'equity'; label: string }[] = [
  { value: 'pnl', label: 'PnL' },
  { value: 'equity', label: 'Equity' },
];

const RANGES: readonly { value: PortfolioWindow; label: string }[] = [
  { value: 'day', label: '24h' },
  { value: 'week', label: '7d' },
  { value: 'month', label: '30d' },
  { value: 'allTime', label: 'All' },
];

function greeting(now: number): string {
  const h = new Date(now).getHours();
  return h < 5 ? 'Up late' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

/** Split row: two columns on wide screens, stacked on narrow ones. */
export function Split({ children, ratio = [2, 1] }: { children: [React.ReactNode, React.ReactNode]; ratio?: [number, number] }) {
  const { atLeast } = useBreakpoint();
  if (!atLeast('lg')) return <View style={{ gap: 20 }}>{children}</View>;
  return (
    <View style={{ flexDirection: 'row', gap: 20, alignItems: 'stretch' }}>
      <View style={{ flex: ratio[0], minWidth: 0 }}>
        <CardFill.Provider value>{children[0]}</CardFill.Provider>
      </View>
      <View style={{ flex: ratio[1], minWidth: 0 }}>
        <CardFill.Provider value>{children[1]}</CardFill.Provider>
      </View>
    </View>
  );
}

export default function Dashboard() {
  const t = useTheme();
  const nav = useNav();
  const now = useNow();
  const { state } = useWorkspace();
  const accounts = useAccountStates(LIVE_ADDRESSES);
  const session = useSession();
  const alerts = useStore(session.alerts.state);

  const list = LIVE_ADDRESSES.map((a) => accounts.data?.[a.toLowerCase()] ?? null);
  const equity = list.reduce((s, a) => s + (a?.accountValue ?? 0), 0);
  const upnl = list.reduce((s, a) => s + (a?.positions.reduce((x, p) => x + p.unrealizedPnl, 0) ?? 0), 0);
  const positions = list.reduce((s, a) => s + (a?.positions.length ?? 0), 0);
  const gross = list.reduce((s, a) => s + (a?.totalNotional ?? 0), 0);
  const alerts24 = alerts.inbox.filter((a) => now - a.createdAt < 86_400_000).length;
  const rules = Object.values(alerts.rules).filter((r) => r.enabled).length;
  const loading = !accounts.data;
  const firstName = state.user.name.split(' ')[0];
  const [lookupOpen, setLookupOpen] = useState(false);
  const [lookupAddr, setLookupAddr] = useState('');
  const lookupValid = isAddress(lookupAddr.trim().toLowerCase());

  return (
    <Page onRefresh={accounts.refetch} refreshing={accounts.loading && !!accounts.data}>
      <PageHeader
        eyebrow={new Date(now).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}
        title={`${greeting(now)}, ${firstName}`}
        description={`${WALLETS.length} wallets streaming live for ${state.workspace.name}. Figures below come straight from Hyperliquid.`}
        actions={
          <>
            <Button label="Look up address" icon="search" variant="secondary" onPress={() => setLookupOpen(true)} />
            <Button label="Live tape" icon="bolt" variant="secondary" href={nav.href('/live')} />
            <Button label="New alert rule" icon="add" href={nav.href('/alerts/new')} />
          </>
        }
      />

      <Grid cols={4} min={2}>
        <Card>
          <Stat label="Live desk equity" icon="wallet" value={fmtUsd(equity, { compact: true })} caption={`${WALLETS.length} accounts`} loading={loading} />
        </Card>
        <Card>
          <Stat label="Unrealized PnL" icon="trendUp" value={fmtUsd(upnl, { compact: true, sign: true })} tone={upnl > 0 ? 'up' : upnl < 0 ? 'down' : undefined} caption={equity ? `${fmtPct(upnl / equity, { sign: true })} of equity` : undefined} loading={loading} />
        </Card>
        <Card>
          <Stat label="Open positions" icon="layers" value={String(positions)} caption={`$${fmtCompact(gross)} gross notional`} loading={loading} />
        </Card>
        <Card>
          <Stat label="Alerts · 24h" icon="bell" value={String(alerts24)} caption={`${rules} active rule${rules === 1 ? '' : 's'}`} />
        </Card>
      </Grid>

      <Split>
        <EquityCard />
        <ExposureCard accounts={list} loading={loading} />
      </Split>

      <Split ratio={[3, 2]}>
        <ActivityCard />
        <MoversCard />
      </Split>

      <Split ratio={[3, 2]}>
        <LeadersCard />
        <Card title="Alert coverage" subtitle="Click any wallet to configure its live alert rule" action={<Button label="Manage" size="sm" variant="ghost" flush="end" href={nav.href('/alerts/rules')} />} padded={false}>
          <View>
            {WALLETS.map((w, idx) => {
              const r = alerts.rules[w.address];
              const ruleLabel = r
                ? `${r.enabled ? '' : 'Paused · '}${r.kind === 'flip' ? 'Flip' : `≥ $${fmtCompact(Number(r.threshold))}`}${r.coin ? ` · ${r.coin}` : ''}`
                : 'Set alert';
              return (
                <PressableLink
                  key={w.address}
                  href={nav.href(`/wallets/${w.address}/alert`)}
                  accessibilityRole="link"
                  style={({ hovered }: PressState) => ({
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    paddingHorizontal: 24,
                    paddingVertical: 12,
                    borderTopWidth: idx ? 1 : 0,
                    borderTopColor: t.palette.line,
                    backgroundColor: hovered ? t.palette.board : 'transparent',
                  })}
                >
                  <WalletIdentity address={w.address} size={26} />
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Badge label={ruleLabel} tone={r ? (r.enabled ? 'up' : 'neutral') : 'brand'} dot={!!r?.enabled} />
                    <Icon name="chevronRight" size={15} color={t.palette.muted} />
                  </View>
                </PressableLink>
              );
            })}
          </View>
        </Card>
      </Split>
      <SourceNote text={`Positions refresh every 30s${accounts.updatedAt ? ` · updated ${formatAgo(accounts.updatedAt, now)}` : ''}. Trades stream over WebSocket.`} />
      <Dialog
        open={lookupOpen}
        onClose={() => setLookupOpen(false)}
        title="Look up any Hyperliquid wallet"
        description="Paste any 0x address to inspect live positions, historical PnL, fills and activity — or pick a top trader."
        footer={
          <>
            <Button label="Cancel" variant="ghost" onPress={() => setLookupOpen(false)} />
            <Button
              label="Open wallet"
              disabled={!lookupValid}
              onPress={() => {
                const target = lookupAddr.trim().toLowerCase();
                setLookupOpen(false);
                setLookupAddr('');
                nav.go(`/wallets/${target}`);
              }}
            />
          </>
        }
      >
        <TextField
          label="Wallet address"
          value={lookupAddr}
          onChangeText={setLookupAddr}
          mono
          placeholder="0x…"
          autoCapitalize="none"
          error={lookupAddr && !lookupValid ? 'Addresses are 0x followed by 40 hex characters.' : null}
          autoFocus
        />
        <Text style={t.type.section}>Quick picks · top 30d PnL</Text>
        <View style={{ gap: 8 }}>
          {LEADERBOARD.rows.slice(0, 4).map((r) => (
            <Pressable
              key={r.address}
              onPress={() => {
                setLookupOpen(false);
                nav.go(`/wallets/${r.address}`);
              }}
              accessibilityRole="button"
              style={({ hovered }: PressState) => ({
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: 10,
                borderRadius: radius.md,
                borderWidth: 1,
                borderColor: t.palette.border,
                backgroundColor: hovered ? t.palette.board : t.palette.surface,
              })}
            >
              <WalletIdentity address={r.address} name={leaderName(r)} size={28} sub={`#${r.rank} · ${shortAddr(r.address)}`} />
              <Money value={r.pnl.month} compact strong />
            </Pressable>
          ))}
        </View>
      </Dialog>
    </Page>
  );
}

/**
 * Performance per wallet (or combined across the whole live desk). PnL is the default because
 * account value moves with deposits and withdrawals.
 */
function EquityCard() {
  const t = useTheme();
  const nav = useNav();
  const { state } = useWorkspace();
  const [who, setWho] = useState<'all' | string>('all');
  const [range, setRange] = useState<PortfolioWindow>('week');
  const [metric, setMetric] = useState<'pnl' | 'equity'>('pnl');
  // The exposure card beside this one usually sets the row's height; the chart takes the extra.
  const chart = useFillHeight(220);
  const singlePf = usePortfolio(who !== 'all' ? who : undefined);
  const deskPf = usePortfolios(who === 'all' ? LIVE_ADDRESSES : []);
  const points = useMemo(() => {
    if (who === 'all') return aggregatePortfolioSeries(deskPf.data ?? {}, LIVE_ADDRESSES, range, metric);
    return singlePf.data?.[range]?.[metric];
  }, [who, deskPf.data, singlePf.data, range, metric]);
  const ready = who === 'all' ? !!deskPf.data && (points?.length ?? 0) > 1 : !!singlePf.data?.[range];
  const err = who === 'all' ? deskPf.error : singlePf.error;
  const retry = who === 'all' ? deskPf.refetch : singlePf.refetch;
  const first = points?.[0]?.v ?? 0;
  const last = points?.[points.length - 1]?.v ?? 0;
  const pnl = metric === 'pnl';
  const windowLabel = RANGES.find((r) => r.value === range)?.label ?? '';
  const walletOptions = [
    { value: 'all', label: 'All desk' },
    ...WALLETS.map((w) => ({ value: w.address, label: walletName(w.address, state.walletAliases) })),
  ];
  return (
    <Card
      title="Performance"
      subtitle={pnl ? 'Trading PnL over the window, unaffected by deposits and withdrawals' : 'Account value, including deposits and withdrawals'}
      action={<Pills size="sm" options={RANGES} value={range} onChange={setRange} accessibilityLabel="Range" />}
      style={{ flex: 1 }}
    >
      <View style={{ gap: 14, flexGrow: 1 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'space-between' }}>
          <Pills size="sm" scrollable options={walletOptions} value={who} onChange={setWho} accessibilityLabel="Wallet" />
          <Pills size="sm" options={METRICS} value={metric} onChange={setMetric} accessibilityLabel="Metric" />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
          {ready ? <TextFigure value={fmtUsd(last, { compact: true, sign: pnl })} color={pnl ? (last > 0 ? t.palette.upText : last < 0 ? t.palette.downText : undefined) : undefined} /> : <Skeleton w={140} h={28} />}
          {ready ? pnl ? <Text style={t.type.meta}>over {windowLabel}{who === 'all' ? ' · combined' : ''}</Text> : <Delta value={first ? last / first - 1 : 0} /> : null}
          {who !== 'all' ? (
            <View style={{ marginLeft: 'auto' }}>
              <Button label="Open wallet" size="sm" variant="ghost" iconRight="arrowRight" href={nav.href(`/wallets/${who}`)} />
            </View>
          ) : null}
        </View>
        <View {...chart.box}>
          {err && !ready ? (
            <EmptyState compact icon="warning" title="Couldn’t load history" body={err} action={{ label: 'Retry', onPress: retry }} />
          ) : points && points.length > 1 ? (
            <AreaChart data={points} height={chart.height} signed={pnl} label={pnl ? 'Trading PnL' : 'Account value'} timeFormat={range === 'day' ? 'hour' : 'day'} />
          ) : (
            <Skeleton h={chart.height} r={12} />
          )}
        </View>
      </View>
    </Card>
  );
}

function TextFigure({ value, color }: { value: string; color?: string }) {
  const t = useTheme();
  return <Text style={[t.type.figureLarge, color ? { color } : null]}>{value}</Text>;
}

function ExposureCard({ accounts, loading }: { accounts: Parameters<typeof aggregateExposure>[0]; loading: boolean }) {
  const t = useTheme();
  const nav = useNav();
  const exp = useMemo(() => aggregateExposure(accounts), [accounts]);
  const colors = seriesColors(t.palette);
  const top = exp.slice(0, 5);
  const rest = exp.slice(5).reduce((s, e) => s + e.gross, 0);
  const slices = [...top.map((e, i) => ({ label: e.coin, value: e.gross, color: colors[i % colors.length] })), ...(rest > 0 ? [{ label: 'Other', value: rest, color: t.palette.faint }] : [])];
  const gross = exp.reduce((s, e) => s + e.gross, 0);
  return (
    <Card title="Exposure by market" subtitle="Gross notional across the live desk" style={{ flex: 1 }}>
      {loading ? (
        <Skeleton h={160} r={80} w={160} />
      ) : exp.length === 0 ? (
        <EmptyState compact icon="layers" title="No open positions" body="None of the live wallets hold a perp position right now." />
      ) : (
        <View style={{ gap: 16 }}>
          <Donut slices={slices} center={`$${fmtCompact(gross)}`} centerLabel="gross" size={150} />
          <View style={{ gap: 10 }}>
            {top.slice(0, 4).map((e) => {
              const longPct = e.gross > 0 ? (e.long / e.gross) * 100 : 0;
              return (
                <PressableLink key={e.coin} href={nav.href(`/markets/${encodeURIComponent(e.coin)}`)} accessibilityRole="link" style={({ hovered }: PressState) => ({ gap: 5, padding: 6, borderRadius: 8, backgroundColor: hovered ? t.palette.board : 'transparent' })}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <CoinGlyph coin={e.coin} size={22} />
                    <Text style={[t.type.label, { flex: 1, color: t.palette.fg }]}>{e.coin}</Text>
                    <Text style={[t.type.figureMeta, { color: e.net >= 0 ? t.palette.upText : t.palette.downText }]}>net {e.net >= 0 ? 'long' : 'short'} ${fmtCompact(Math.abs(e.net))}</Text>
                  </View>
                  <View style={{ height: 4, borderRadius: 2, backgroundColor: t.palette.downTint, flexDirection: 'row', overflow: 'hidden' }}>
                    <View style={{ width: `${longPct}%`, backgroundColor: t.palette.up }} />
                    <View style={{ width: `${100 - longPct}%`, backgroundColor: t.palette.down }} />
                  </View>
                </PressableLink>
              );
            })}
          </View>
        </View>
      )}
    </Card>
  );
}

function ActivityCard() {
  const t = useTheme();
  const nav = useNav();
  const now = useNow();
  const { state } = useWorkspace();
  const { fills } = useLiveTape(60);
  return (
    <Card title="Latest trades" subtitle="Every fill from the live desk, newest first" action={<Button label="Open tape" size="sm" variant="ghost" flush="end" iconRight="arrowRight" href={nav.href('/live')} />} padded={false} style={{ flex: 1 }}>
      {fills.length === 0 ? (
        <View style={{ padding: 20 }}>
          <SkeletonRows rows={6} height={36} />
        </View>
      ) : (
        <View style={{ paddingBottom: space.md }}>
          {fills.slice(0, 8).map((f) => {
            const who = walletName(f.address, state.walletAliases);
            return (
              <PressableLink
                key={`${f.address}${f.key}`}
                href={nav.href(`/wallets/${f.address}`)}
                style={({ hovered }: PressState) => ({ paddingHorizontal: 24, paddingVertical: 10, backgroundColor: hovered ? t.palette.board : 'transparent' })}
              >
                {/* One spoken sentence instead of a run of cells; the visual row is hidden from AT. */}
                <VisuallyHidden>{`${who} ${f.side === 'B' ? 'bought' : 'sold'} ${f.coin} ${f.notionalText}, ${formatAgo(f.time, now)}`}</VisuallyHidden>
                <View aria-hidden style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <SideTag side={f.side} />
                  <CoinGlyph coin={f.coin} size={24} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[t.type.label, { color: t.palette.fg }]} numberOfLines={1}>
                      {f.coin} <Text style={t.type.meta}>· {who}</Text>
                    </Text>
                    <Text style={t.type.figureMeta} numberOfLines={1}>
                      {f.sz} @ {fmtPrice(Number(f.px))}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={t.type.figure}>{f.notionalText}</Text>
                    <Text style={t.type.figureMeta}>{formatAgo(f.time, now)}</Text>
                  </View>
                </View>
              </PressableLink>
            );
          })}
        </View>
      )}
    </Card>
  );
}

function MoversCard() {
  const t = useTheme();
  const nav = useNav();
  const q = useMarkets();
  const [mode, setMode] = useState<'gainers' | 'losers'>('gainers');
  const rows = useMemo(() => {
    const liquid = (q.data ?? []).filter((m) => m.volume24h > 2_000_000);
    return liquid.sort((a, b) => (mode === 'gainers' ? b.change24h - a.change24h : a.change24h - b.change24h)).slice(0, 8);
  }, [q.data, mode]);
  return (
    <Card
      title="Top movers"
      subtitle="24h change, markets with > $2M volume"
      action={
        <Pills
          size="sm"
          options={[
            { value: 'gainers', label: 'Gainers' },
            { value: 'losers', label: 'Losers' },
          ]}
          value={mode}
          onChange={setMode}
        />
      }
      style={{ flex: 1 }}
    >
      {!q.data ? (
        <SkeletonRows rows={8} height={30} />
      ) : (
        <View style={{ gap: 4, flexGrow: 1, justifyContent: 'space-between' }}>
          {rows.map((m) => (
            <Pressable
              key={m.coin}
              onPress={() => nav.go(`/markets/${encodeURIComponent(m.coin)}`)}
              accessibilityRole="link"
              style={({ hovered }: PressState) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 7, paddingHorizontal: 6, borderRadius: 8, backgroundColor: hovered ? t.palette.board : 'transparent' })}
            >
              <CoinGlyph coin={m.coin} size={24} />
              <Text style={[t.type.label, { color: t.palette.fg, flex: 1 }]}>{m.coin}</Text>
              <Text style={t.type.figureMeta}>{fmtPrice(m.markPx)}</Text>
              <View style={{ width: 84, alignItems: 'flex-end' }}>
                <Delta value={m.change24h} />
              </View>
            </Pressable>
          ))}
        </View>
      )}
    </Card>
  );
}

function LeadersCard() {
  const t = useTheme();
  const nav = useNav();
  const rows = LEADERBOARD.rows.slice(0, 5);
  return (
    <Card title="Smart money this month" subtitle="Top Hyperliquid accounts by 30-day PnL" action={<Button label="Discover" size="sm" variant="ghost" flush="end" iconRight="arrowRight" href={nav.href('/discover')} />} style={{ flex: 1 }}>
      <View style={{ gap: 6, flexGrow: 1, justifyContent: 'space-between' }}>
        {rows.map((r) => (
          <Pressable
            key={r.address}
            onPress={() => nav.go(`/wallets/${r.address}`)}
            accessibilityRole="link"
            style={({ hovered }: PressState) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6, paddingHorizontal: 6, borderRadius: 8, backgroundColor: hovered ? t.palette.board : 'transparent' })}
          >
            <Text style={[t.type.figureMeta, { width: 22 }]}>#{r.rank}</Text>
            <View style={{ flex: 1, minWidth: 0 }}>
              <WalletIdentity address={r.address} name={leaderName(r)} size={28} sub={`$${fmtCompact(r.accountValue)} equity`} />
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Money value={r.pnl.month} compact strong />
              <Text style={t.type.figureMeta}>{fmtPct(r.roi.month, { sign: true })} ROI</Text>
            </View>
          </Pressable>
        ))}
      </View>
    </Card>
  );
}
