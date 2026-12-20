import { fmtDay, fmtDayYear, fmtPct, fmtUsd } from '@wallet-monitor/core/saas/format';
import { ASSET_CLASS_LABEL, type AssetClass, assetInfo, displaySymbol } from '@wallet-monitor/core/trade/assets';
import { useMarks } from '@wallet-monitor/core/trade/engine';
import { type LedgerKind, statement, summarize } from '@wallet-monitor/core/trade/paper';
import { usePaper } from '@wallet-monitor/core/trade/store';
import { useNow } from '@wallet-monitor/core/state/hooks';
import { formatAgo } from '@wallet-monitor/core/shared/format';
import React, { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { Icon } from '../../components';
import { Badge } from '../../ds/Badge';
import { Button } from '../../ds/Button';
import { AreaChart, Donut, useFillHeight } from '../../ds/charts';
import { EmptyState, Stat } from '../../ds/Feedback';
import { Menu, useToast } from '../../ds/Overlay';
import { Card, Grid, KeyValue, PageHeader, Split } from '../../ds/Surface';
import { Cell, DataTable } from '../../ds/Table';
import { Pills } from '../../ds/Tabs';
import { wakeTag } from '../../motion';
import { confirmDestructive } from '../../confirm';
import { space } from '../../theme';
import { useTheme } from '../../ThemeProvider';
import { Page, useNav } from '../Page';
import { Money, downloadCsv } from '../parts';
import { FundsDialog, PaperBadge, PositionsPanel } from './parts';

const DAY = 86_400_000;
type Range = '1D' | '1W' | '1M' | 'ALL';
const RANGE_MS: Readonly<Record<Range, number>> = { '1D': DAY, '1W': 7 * DAY, '1M': 30 * DAY, ALL: Infinity };

type Period = 'month' | 'last' | 'fy' | 'all';

/** Indian financial year (April to March), since the workspace is set to Asia/Kolkata. */
function periodRange(p: Period, now: number): { from: number; to: number; label: string } {
  const d = new Date(now);
  if (p === 'month') return { from: new Date(d.getFullYear(), d.getMonth(), 1).getTime(), to: now + 1, label: d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) };
  if (p === 'last') {
    const from = new Date(d.getFullYear(), d.getMonth() - 1, 1);
    return { from: from.getTime(), to: new Date(d.getFullYear(), d.getMonth(), 1).getTime(), label: from.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) };
  }
  if (p === 'fy') {
    const startYear = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1;
    return { from: new Date(startYear, 3, 1).getTime(), to: now + 1, label: `FY ${startYear}–${String((startYear + 1) % 100).padStart(2, '0')}` };
  }
  return { from: 0, to: now + 1, label: 'All time' };
}

const LEDGER_LABEL: Readonly<Record<LedgerKind, string>> = { deposit: 'Deposit', withdrawal: 'Withdrawal', realized: 'Realized PnL', funding: 'Funding' };

/**
 * The paper account at a glance: equity and its curve, what is free to trade, where the
 * exposure sits, the positions themselves, and statements you can export.
 */
export default function Portfolio() {
  const t = useTheme();
  const nav = useNav();
  const toast = useToast();
  const now = useNow();
  const { state, paper } = usePaper();
  const { marks, ready } = useMarks();
  const [range, setRange] = useState<Range>('1M');
  const [period, setPeriod] = useState<Period>('month');
  const [funds, setFunds] = useState<'deposit' | 'withdraw' | null>(null);
  const chart = useFillHeight(240);
  const a = state.account;
  const s = summarize(a, marks);

  const curve = useMemo(() => {
    const since = now - RANGE_MS[range];
    const pts = a.equity.filter((p) => p.t >= since);
    return [...pts, { t: now, v: s.equity }];
  }, [a.equity, range, now, s.equity]);
  const dayAgo = useMemo(() => [...a.equity].reverse().find((p) => p.t <= now - DAY)?.v, [a.equity, now]);
  const dayChange = dayAgo ? s.equity / dayAgo - 1 : undefined;
  const totalReturn = s.deposited > 0 ? (s.equity - s.deposited) / s.deposited : 0;

  const allocation = useMemo(() => {
    const byClass = new Map<AssetClass, number>();
    for (const p of a.positions) {
      const cls = assetInfo(p.coin).cls;
      byClass.set(cls, (byClass.get(cls) ?? 0) + p.size * (marks[p.coin]?.px ?? p.entryPx));
    }
    const colors: Record<AssetClass, string> = { crypto: t.palette.brand, stock: t.palette.violet, index: t.palette.cyan, commodity: t.palette.gold, fx: t.palette.up };
    return [...byClass.entries()].sort((x, y) => y[1] - x[1]).map(([cls, v]) => ({ label: ASSET_CLASS_LABEL[cls], value: v, color: colors[cls] }));
  }, [a.positions, marks, t.palette]);
  const longUsd = a.positions.filter((p) => p.side === 'long').reduce((x, p) => x + p.size * (marks[p.coin]?.px ?? p.entryPx), 0);

  const pr = periodRange(period, now);
  const st = useMemo(() => statement(a, pr.from, pr.to), [a, pr.from, pr.to]);

  const exportStatement = () => {
    const rows = a.fills
      .filter((f) => f.at >= pr.from && f.at < pr.to)
      .map((f) => [new Date(f.at).toISOString(), displaySymbol(f.coin), assetInfo(f.coin).kind, f.dir, f.side, f.size, f.px, f.notional.toFixed(2), f.pnl.toFixed(2), f.funding.toFixed(4), f.fee.toFixed(2), f.reason]);
    const ok = downloadCsv(`wake-paper-statement-${pr.label.replace(/\W+/g, '-').toLowerCase()}.csv`, ['time_utc', 'market', 'kind', 'action', 'side', 'size', 'price', 'notional_usd', 'realized_pnl_usd', 'funding_usd', 'fee_usd', 'type'], rows);
    toast.show(ok ? { title: 'Statement downloaded', body: `${rows.length} fills · ${pr.label}` } : { title: 'Export works in the web app', tone: 'idle' });
  };

  const reset = async () => {
    const yes = await confirmDestructive({
      title: 'Reset the paper account?',
      message: 'Positions, orders, history and copies are cleared and you start again with $10,000. This cannot be undone.',
      confirmLabel: 'Reset account',
    });
    if (!yes) return;
    paper.reset();
    toast.show({ title: 'Paper account reset', body: 'Fresh $10,000 balance.' });
  };

  return (
    <Page>
      <PageHeader
        eyebrow="Trade"
        title="Portfolio"
        description="Your paper account, priced live against Hyperliquid. Practise with real markets and no real money."
        actions={
          <>
            <PaperBadge />
            <Button label="Withdraw" variant="secondary" icon="upload" onPress={() => setFunds('withdraw')} />
            <Button label="Add funds" icon="add" onPress={() => setFunds('deposit')} />
            <Menu
              trigger={(open) => <Button label="More portfolio actions" icon="more" iconOnly variant="ghost" onPress={open} />}
              items={[
                { label: 'Download statement (CSV)', icon: 'download', onPress: exportStatement },
                { label: 'Open the terminal', icon: 'trade', onPress: () => nav.go('/trade') },
                'divider',
                { label: 'Reset paper account', icon: 'refresh', danger: true, onPress: () => void reset() },
              ]}
            />
          </>
        }
      />

      <Grid cols={4} min={2} stagger>
        <Card tone="brand">
          <Stat label="Equity" icon="wallet" value={fmtUsd(s.equity)} numeric={{ value: s.equity, format: (v) => fmtUsd(v) }} delta={dayChange} caption="24h" loading={!ready} />
        </Card>
        <Card>
          <Stat label="Available to trade" icon="coins" value={fmtUsd(s.available)} numeric={{ value: s.available, format: (v) => fmtUsd(v) }} caption={`${fmtUsd(s.marginUsed + s.reserved, { compact: true })} in margin`} loading={!ready} />
        </Card>
        <Card tone={s.unrealized > 0 ? 'up' : s.unrealized < 0 ? 'down' : 'default'}>
          <Stat label="Unrealized PnL" icon="trendUp" value={fmtUsd(s.unrealized, { sign: true })} numeric={{ value: s.unrealized, format: (v) => fmtUsd(v, { sign: true }) }} tone={s.unrealized > 0 ? 'up' : s.unrealized < 0 ? 'down' : undefined} caption={`${a.positions.length} open`} loading={!ready} />
        </Card>
        <Card>
          <Stat label="Total return" icon="percent" value={fmtPct(totalReturn, { sign: true })} numeric={{ value: totalReturn, format: (v) => fmtPct(v, { sign: true }) }} tone={totalReturn > 0 ? 'up' : totalReturn < 0 ? 'down' : undefined} caption={`on ${fmtUsd(s.deposited, { compact: true })} deposited`} loading={!ready} />
        </Card>
      </Grid>

      <Split ratio={[2, 1]}>
        <Card title="Equity" subtitle="Balance plus open profit and loss" action={<Pills size="sm" options={(['1D', '1W', '1M', 'ALL'] as Range[]).map((r) => ({ value: r, label: r === 'ALL' ? 'All' : r }))} value={range} onChange={setRange} accessibilityLabel="Equity range" />}>
          <View {...chart.box}>{curve.length > 1 ? <AreaChart data={curve} height={chart.height} label="Paper account equity" timeFormat={range === '1D' ? 'hour' : 'day'} /> : <EmptyState compact icon="pulse" title="Your curve starts with your first trade" />}</View>
        </Card>
        <Card title="Exposure" subtitle={a.positions.length ? `${fmtUsd(s.notional, { compact: true })} across ${a.positions.length} positions · ${s.leverage.toFixed(1)}× account leverage` : 'Where your positions sit'}>
          {allocation.length ? (
            <View style={{ gap: space.lg }}>
              <Donut slices={allocation} size={132} thickness={16} center={fmtUsd(s.notional, { compact: true })} centerLabel="notional" />
              <View style={{ gap: 6 }} accessible accessibilityLabel={`${fmtPct(s.notional ? longUsd / s.notional : 0, { dp: 0 })} long, ${fmtPct(s.notional ? 1 - longUsd / s.notional : 0, { dp: 0 })} short by notional`}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={[t.type.figureMeta, { color: t.palette.upText }]}>{`Long ${fmtUsd(longUsd, { compact: true })}`}</Text>
                  <Text style={[t.type.figureMeta, { color: t.palette.downText }]}>{`Short ${fmtUsd(s.notional - longUsd, { compact: true })}`}</Text>
                </View>
                <View style={{ height: 8, borderRadius: 4, overflow: 'hidden', flexDirection: 'row', backgroundColor: t.palette.downTint }}>
                  <View {...wakeTag('bar-fill')} style={{ width: `${s.notional ? (longUsd / s.notional) * 100 : 0}%`, backgroundColor: t.palette.up }} />
                </View>
              </View>
            </View>
          ) : (
            <EmptyState compact icon="portfolio" title="No exposure" body="Open a position and its asset class shows here." action={{ label: 'Open the terminal', href: nav.href('/trade') }} />
          )}
        </Card>
      </Split>

      <PositionsPanel onOpenMarket={(c) => nav.go(`/trade/${encodeURIComponent(c)}`)} />

      <Split ratio={[3, 2]}>
        <Card
          title="Statement"
          subtitle={`${pr.label} · realized results, the basis of a tax or performance report`}
          action={<Button label="CSV" icon="download" size="sm" variant="secondary" onPress={exportStatement} />}
        >
          <View style={{ gap: space.lg }}>
            <Pills
              size="sm"
              scrollable
              options={[
                { value: 'month', label: 'This month' },
                { value: 'last', label: 'Last month' },
                { value: 'fy', label: 'Financial year' },
                { value: 'all', label: 'All time' },
              ]}
              value={period}
              onChange={setPeriod}
              accessibilityLabel="Statement period"
            />
            <Grid cols={3} min={3} gap="md">
              <MiniFigure label="Realized" value={fmtUsd(st.realized, { sign: true })} tone={st.realized} />
              <MiniFigure label="Funding" value={fmtUsd(-st.funding, { sign: true })} tone={-st.funding} />
              <MiniFigure label="Net" value={fmtUsd(st.net, { sign: true })} tone={st.net} />
            </Grid>
            <View>
              <KeyValue label="Closed trades" value={`${st.closes} · ${fmtPct(st.winRate, { dp: 0 })} won`} mono />
              <KeyValue label="Volume traded" value={fmtUsd(st.volume, { compact: true })} mono />
              <KeyValue label="Fees" value="$0.00" mono />
              <KeyValue label="Best trade" value={st.best ? `${displaySymbol(st.best.coin)} ${fmtUsd(st.best.pnl, { sign: true })}` : '—'} mono />
              <KeyValue label="Worst trade" value={st.worst ? `${displaySymbol(st.worst.coin)} ${fmtUsd(st.worst.pnl, { sign: true })}` : '—'} mono />
            </View>
            {st.byCoin.length ? (
              <View style={{ marginHorizontal: -space.xl }}>
                <DataTable
                  rows={st.byCoin.slice(0, 8)}
                  keyOf={(c) => c.coin}
                  dense
                  columns={[
                    { key: 'c', header: 'Market', render: (c) => <Cell strong>{displaySymbol(c.coin)}</Cell> },
                    { key: 'n', header: 'Closes', align: 'right', render: (c) => <Cell mono>{String(c.trades)}</Cell> },
                    { key: 'v', header: 'Volume', align: 'right', hideBelow: 'sm', render: (c) => <Cell mono>{fmtUsd(c.volume, { compact: true })}</Cell> },
                    { key: 'p', header: 'Realized', align: 'right', render: (c) => <Money value={c.pnl} /> },
                  ]}
                />
              </View>
            ) : null}
          </View>
        </Card>
        <Card title="Funds & activity" subtitle="Deposits, withdrawals, realized PnL and funding" padded={false}>
          <DataTable
            rows={a.ledger.slice(0, 14)}
            keyOf={(l) => l.id}
            dense
            empty={<EmptyState compact icon="receipt" title="No activity yet" />}
            columns={[
              {
                key: 'k',
                header: 'Entry',
                flex: 1.6,
                render: (l) => (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minWidth: 0 }}>
                    <Icon name={l.kind === 'deposit' ? 'download' : l.kind === 'withdrawal' ? 'upload' : l.kind === 'funding' ? 'percent' : 'receipt'} size={15} color={t.palette.muted} />
                    <View style={{ minWidth: 0 }}>
                      <Text style={[t.type.label, { color: t.palette.fg }]} numberOfLines={1}>
                        {LEDGER_LABEL[l.kind]}
                      </Text>
                      <Text style={t.type.small} numberOfLines={1}>
                        {l.note}
                      </Text>
                    </View>
                  </View>
                ),
              },
              { key: 'a', header: 'Amount', align: 'right', render: (l) => <Money value={l.amount} /> },
              { key: 't', header: 'When', align: 'right', hideBelow: 'sm', render: (l) => <Cell mono muted>{now - l.at < 7 * DAY ? formatAgo(l.at, now) : fmtDay(l.at, now)}</Cell> },
            ]}
          />
        </Card>
      </Split>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <Badge label={`Opened ${fmtDayYear(a.createdAt)}`} tone="neutral" icon="calendar" />
        <Text style={t.type.small}>Paper trading is a simulation: fills use live prices and the live book, with no fees. It is not investment advice.</Text>
      </View>
      <FundsDialog open={funds !== null} mode={funds ?? 'deposit'} onClose={() => setFunds(null)} />
    </Page>
  );
}

function MiniFigure({ label, value, tone }: { label: string; value: string; tone: number }) {
  const t = useTheme();
  return (
    <View style={{ gap: 4, padding: space.md, borderRadius: 10, backgroundColor: t.palette.board }}>
      <Text style={t.type.section}>{label}</Text>
      <Text style={[t.type.figure, { color: tone > 0 ? t.palette.upText : tone < 0 ? t.palette.downText : t.palette.fg }]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
    </View>
  );
}
