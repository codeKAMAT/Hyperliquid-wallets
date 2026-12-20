import { WALLETS, isAddress } from '@wallet-monitor/core/domain/config';
import { fmtPct, fmtUsd } from '@wallet-monitor/core/saas/format';
import { LEADERBOARD, type LeaderRow, findLeader, leaderName } from '@wallet-monitor/core/saas/leaderboard';
import { useAccountStates } from '@wallet-monitor/core/saas/live';
import { useAccountState } from '@wallet-monitor/core/saas/market';
import { useNow } from '@wallet-monitor/core/state/hooks';
import { formatAgo } from '@wallet-monitor/core/shared/format';
import { displaySymbol } from '@wallet-monitor/core/trade/assets';
import { type Copy, type CopySettings, MIN_COPY_ALLOCATION, copyPerformance, copyPositions, planCopy } from '@wallet-monitor/core/trade/copy';
import { useMarks } from '@wallet-monitor/core/trade/engine';
import { summarize, unrealizedPnl } from '@wallet-monitor/core/trade/paper';
import { usePaper } from '@wallet-monitor/core/trade/store';
import { useLocalSearchParams } from 'expo-router';
import React, { useId, useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Icon } from '../../components';
import { Badge } from '../../ds/Badge';
import { Button } from '../../ds/Button';
import { Callout, EmptyState, Meter, Skeleton, Stat } from '../../ds/Feedback';
import { RadioCards, TextField } from '../../ds/Field';
import { Dialog, Menu, useToast } from '../../ds/Overlay';
import { Card, Grid, PageHeader, Split } from '../../ds/Surface';
import { Cell, DataTable } from '../../ds/Table';
import { Pills } from '../../ds/Tabs';
import { LiveBeacon, wakeTag } from '../../motion';
import { useBreakpoint } from '../../responsive';
import { radius, space } from '../../theme';
import { useTheme } from '../../ThemeProvider';
import { Page, useNav } from '../Page';
import { Money, WalletIdentity, walletName } from '../parts';
import { PaperBadge } from './parts';

/** Sign for colour, ignoring sub-cent noise so "$0.00" never shows as a loss. */
const toneOf = (n: number): 'up' | 'down' | undefined => (n >= 0.005 ? 'up' : n <= -0.005 ? 'down' : undefined);

/** Accounts worth copying from the leaderboard snapshot: sizeable, profitable this month, not market makers. */
function suggestedLeaders(): LeaderRow[] {
  return [...LEADERBOARD.rows]
    .filter((r) => r.accountValue > 1_000_000 && r.pnl.month > 0 && r.roi.month > 0.05 && r.volume.month < r.accountValue * 200)
    .sort((a, b) => b.roi.month - a.roi.month)
    .slice(0, 6);
}

/**
 * Copy trading: mirror a real Hyperliquid account's positions into the paper account, scaled to
 * an allocation, with a leverage cap and a stop loss. Every copy keeps a log of what it did.
 */
export default function CopyTrading() {
  const t = useTheme();
  const nav = useNav();
  const now = useNow();
  const { state } = usePaper();
  const { marks, ready } = useMarks();
  const params = useLocalSearchParams<{ leader?: string }>();
  const fromLink = typeof params.leader === 'string' && isAddress(params.leader.toLowerCase()) ? params.leader.toLowerCase() : null;
  const [setup, setSetup] = useState<{ address: string; edit?: Copy } | null>(fromLink ? { address: fromLink } : null);

  const running = state.copies.filter((c) => c.status !== 'stopped');
  const stopped = state.copies.filter((c) => c.status === 'stopped');
  const perf = (c: Copy) => copyPerformance(c, state.account, marks);
  const allocated = running.reduce((s, c) => s + c.settings.allocation, 0);
  const runningPnl = running.reduce((s, c) => s + perf(c).pnl, 0);
  const lifetime = state.copies.reduce((s, c) => s + perf(c).pnl, 0);
  const mirrored = running.reduce((s, c) => s + perf(c).positions, 0);

  const close = () => {
    setSetup(null);
    if (fromLink) nav.replace('/copy');
  };

  return (
    <Page>
      <PageHeader
        eyebrow="Trade"
        title="Copy trading"
        description="Mirror a real Hyperliquid trader’s positions in your paper account, scaled to what you allocate. Wake re-syncs every 30 seconds while it is open."
        actions={
          <>
            <PaperBadge />
            <Button label="Find traders" icon="explore" variant="secondary" href={nav.href('/discover')} />
          </>
        }
      />

      <Grid cols={4} min={2} stagger>
        <Card tone={running.length > 0 ? 'brand' : 'default'}>
          <Stat label="Running copies" icon="copyTrade" live={running.length > 0} value={String(running.length)} numeric={{ value: running.length, format: (v) => String(Math.round(v)) }} caption={`${state.copies.length - running.length} stopped`} />
        </Card>
        <Card>
          <Stat label="Allocated" icon="wallet" value={fmtUsd(allocated, { compact: true })} numeric={{ value: allocated, format: (v) => fmtUsd(v, { compact: true }) }} caption={`of ${fmtUsd(summarize(state.account, marks).equity, { compact: true })} equity`} loading={!ready} />
        </Card>
        <Card tone={toneOf(runningPnl) ?? 'default'}>
          <Stat label="Running PnL" icon="trendUp" value={fmtUsd(runningPnl, { sign: true })} numeric={{ value: runningPnl, format: (v) => fmtUsd(v, { sign: true }) }} tone={toneOf(runningPnl)} caption={`${mirrored} mirrored positions`} loading={!ready} />
        </Card>
        <Card tone={toneOf(lifetime) ?? 'default'}>
          <Stat label="Lifetime copy PnL" icon="trophy" value={fmtUsd(lifetime, { sign: true })} numeric={{ value: lifetime, format: (v) => fmtUsd(v, { sign: true }) }} tone={toneOf(lifetime)} caption="realized + open, after funding" loading={!ready} />
        </Card>
      </Grid>

      {running.length === 1 ? (
        // One copy sits beside the suggestions, so the row is full rather than half empty.
        <Split ratio={[2, 3]}>
          <CopyCard copy={running[0]} now={now} onEdit={() => setSetup({ address: running[0].leader, edit: running[0] })} />
          <Suggestions onCopy={(address) => setSetup({ address })} copying={running.map((c) => c.leader)} />
        </Split>
      ) : (
        <>
          {running.length ? (
            <Grid cols={2} min={1}>
              {running.map((c) => (
                <CopyCard key={c.id} copy={c} now={now} onEdit={() => setSetup({ address: c.leader, edit: c })} />
              ))}
            </Grid>
          ) : (
            <Card>
              <EmptyState icon="copyTrade" title="You are not copying anyone yet" body="Pick a trader below. Their positions appear in your paper account, scaled to your allocation." />
            </Card>
          )}
          <Suggestions onCopy={(address) => setSetup({ address })} copying={running.map((c) => c.leader)} />
        </>
      )}

      <Card title="How copying works" subtitle="Simple rules, applied the same way every sync">
        <CopyMirrorSchematic />
        <Grid cols={3} min={1} gap="lg">
          {[
            { icon: 'explore' as const, title: '1 · Pick a trader', body: 'Any address on Hyperliquid: your live desk, the leaderboard, or one you paste. Wake reads their open positions live.' },
            { icon: 'sliders' as const, title: '2 · Set your limits', body: 'An allocation, a leverage cap and an optional stop loss. Positions scale by your allocation over their account value.' },
            { icon: 'refresh' as const, title: '3 · Wake keeps you in line', body: 'Every 30 seconds Wake opens, trims or closes to match them. Positions under $50 are skipped, and every action is logged.' },
          ].map((s) => (
            <View key={s.title} style={{ gap: 8 }}>
              <View style={{ width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: t.palette.accentTint }}>
                <Icon name={s.icon} size={18} color={t.palette.accentText} />
              </View>
              <Text style={t.type.title}>{s.title}</Text>
              <Text style={t.type.meta}>{s.body}</Text>
            </View>
          ))}
        </Grid>
        <View style={{ marginTop: space.xl }}>
          <Callout tone="warn" title="Past results don’t carry forward" body="A trader’s history says little about their next trade, and their size, timing and fills differ from yours. Copying runs only while Wake is open." />
        </View>
      </Card>

      {stopped.length ? (
        <Card title="Past copies" padded={false}>
          <DataTable
            rows={stopped}
            keyOf={(c) => c.id}
            onRowPress={(c) => nav.go(`/wallets/${c.leader}`)}
            columns={[
              { key: 'w', header: 'Trader', flex: 1.6, render: (c) => <WalletIdentity address={c.leader} name={c.label} size={26} /> },
              { key: 'a', header: 'Allocated', align: 'right', hideBelow: 'sm', render: (c) => <Cell mono>{fmtUsd(c.settings.allocation, { compact: true })}</Cell> },
              { key: 'p', header: 'Result', align: 'right', render: (c) => <Money value={perf(c).pnl} /> },
              { key: 'r', header: 'ROI', align: 'right', hideBelow: 'md', render: (c) => <Cell mono color={perf(c).roi >= 0 ? t.palette.upText : t.palette.downText}>{fmtPct(perf(c).roi, { sign: true, dp: 1 })}</Cell> },
              { key: 't', header: 'Ran', align: 'right', hideBelow: 'md', render: (c) => <Cell mono muted>{`${Math.max(1, Math.round(((c.stoppedAt ?? now) - c.startedAt) / 86_400_000))}d`}</Cell> },
            ]}
          />
        </Card>
      ) : null}

      {setup ? <CopySetupDialog address={setup.address} edit={setup.edit} onClose={close} /> : null}
    </Page>
  );
}

/** Bespoke animated SVG schematic showing how leader positions scale through risk caps into the paper account. */
function CopyMirrorSchematic() {
  const t = useTheme();
  const wide = useBreakpoint().atLeast('md');
  const uid = useId().replace(/:/g, '');
  const p = t.palette;

  const nodeStyle = {
    flex: wide ? 1 : undefined,
    minWidth: 0,
    backgroundColor: p.surface,
    borderWidth: 1,
    borderColor: p.border,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    paddingVertical: space.sm + 2,
    gap: 4,
  } as const;

  const connector = (id: string, color: string) =>
    wide ? (
      <View style={{ width: 48, height: 24, alignItems: 'center', justifyContent: 'center' }}>
        <Svg width={48} height={24} viewBox="0 0 48 24">
          <Path d="M2 12 L40 12" stroke={p.border} strokeWidth={1.5} strokeLinecap="round" />
          <Path id={id} d="M2 12 L40 12" stroke={color} strokeWidth={2} strokeDasharray="5 8" strokeLinecap="round" />
          <Path d="M36 7 L43 12 L36 17" stroke={color} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </Svg>
      </View>
    ) : (
      <View style={{ height: 24, alignItems: 'center', justifyContent: 'center' }}>
        <Svg width={24} height={24} viewBox="0 0 24 24">
          <Path d="M12 2 L12 18" stroke={p.border} strokeWidth={1.5} strokeLinecap="round" />
          <Path id={id} d="M12 2 L12 18" stroke={color} strokeWidth={2} strokeDasharray="5 8" strokeLinecap="round" />
          <Path d="M7 14 L12 20 L17 14" stroke={color} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </Svg>
      </View>
    );

  return (
    <View
      {...wakeTag('svg-flow')}
      style={{
        marginBottom: space.xl,
        padding: space.md,
        borderRadius: radius.lg,
        backgroundColor: p.board,
        borderWidth: 1,
        borderColor: p.line,
        flexDirection: wide ? 'row' : 'column',
        alignItems: wide ? 'center' : 'stretch',
      }}
      aria-hidden
    >
      <View style={nodeStyle}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <View style={{ width: 8, height: 8, alignItems: 'center', justifyContent: 'center' }}>
            <LiveBeacon color={p.brand} size={8} />
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: p.brand }} />
          </View>
          <Text style={[t.type.label, { color: p.fg }]} numberOfLines={1}>
            Leader wallet
          </Text>
        </View>
        <Text style={[t.type.figureMeta, { color: p.muted }]} numberOfLines={1}>
          Live positions &amp; fills
        </Text>
      </View>

      {connector(`${uid}-flow-1`, p.brand)}

      <View style={nodeStyle}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
          <Icon name="rules" size={14} color={p.accentText} />
          <Text style={[t.type.label, { color: p.fg }]} numberOfLines={1}>
            Scale &amp; risk cap
          </Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs, flexWrap: 'wrap' }}>
          <View style={{ paddingHorizontal: 6, paddingVertical: 1, borderRadius: radius.sm, backgroundColor: p.accentTint }}>
            <Text style={[t.type.figureMeta, { color: p.accentText }]}>≤ cap · ≥ $50</Text>
          </View>
          <Text style={[t.type.figureMeta, { color: p.muted }]} numberOfLines={1}>
            SL guard
          </Text>
        </View>
      </View>

      {connector(`${uid}-flow-2`, p.up)}

      <View style={nodeStyle}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <View style={{ width: 8, height: 8, alignItems: 'center', justifyContent: 'center' }}>
            <LiveBeacon color={p.up} size={8} />
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: p.up }} />
          </View>
          <Text style={[t.type.label, { color: p.fg }]} numberOfLines={1}>
            Paper account
          </Text>
        </View>
        <Text style={[t.type.figureMeta, { color: p.upText }]} numberOfLines={1}>
          30s sync · isolated
        </Text>
      </View>
    </View>
  );
}

// ------------------------------------------------------------------ one running copy

function CopyCard({ copy, now, onEdit }: { copy: Copy; now: number; onEdit: () => void }) {
  const t = useTheme();
  const nav = useNav();
  const toast = useToast();
  const { state, paper } = usePaper();
  const { marks } = useMarks();
  const p = copyPerformance(copy, state.account, marks);
  const positions = copyPositions(state.account, copy.id);
  const paused = copy.status === 'paused';
  const stopUsed = copy.settings.stopLoss ? Math.max(0, -p.pnl) : 0;

  const stop = (closePositions: boolean) => {
    const r = paper.stopCopy(copy.id, marks, closePositions);
    toast.show(r.ok ? { title: r.message ?? 'Stopped', body: closePositions ? 'Mirrored positions were closed at market.' : 'Mirrored positions are now your own.' } : { title: 'Couldn’t stop', body: r.error, tone: 'bad' });
  };

  return (
    <Card
      tone={paused ? 'gold' : 'up'}
      title={copy.label}
      subtitle={`Since ${new Date(copy.startedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} · ${fmtUsd(copy.settings.allocation, { compact: true })} at up to ${copy.settings.maxLeverage}×${copy.settings.copyExisting ? '' : ' · new trades only'}`}
      action={
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {/* A cell, so the row centres the badge on the menu button (Badge pins to flex-start). */}
          <View>
            <Badge label={paused ? 'Paused' : 'Copying'} tone={paused ? 'warn' : 'up'} dot />
          </View>
          <Menu
            width={240}
            trigger={(open) => <Button label={`Actions for ${copy.label}`} icon="more" iconOnly size="sm" variant="ghost" onPress={open} />}
            items={[
              { label: paused ? 'Resume' : 'Pause', icon: paused ? 'play' : 'pause', onPress: () => toast.show(((r) => (r.ok ? { title: r.message ?? '' } : { title: r.error, tone: 'bad' as const }))(paper.setCopyPaused(copy.id, !paused))) },
              { label: 'Edit limits', icon: 'sliders', onPress: onEdit },
              { label: 'View trader', icon: 'person', onPress: () => nav.go(`/wallets/${copy.leader}`) },
              'divider',
              { label: 'Stop and keep positions', icon: 'pause', onPress: () => stop(false) },
              { label: 'Stop and close positions', icon: 'close', danger: true, onPress: () => stop(true) },
            ]}
          />
        </View>
      }
    >
      <View style={{ gap: space.lg }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: space.md, flexWrap: 'wrap' }}>
          <View style={{ gap: 2 }}>
            <Text style={t.type.section}>Copy PnL</Text>
            <Text style={[t.type.figureLarge, { color: toneOf(p.pnl) === 'up' ? t.palette.upText : toneOf(p.pnl) === 'down' ? t.palette.downText : t.palette.fg }]}>{fmtUsd(p.pnl, { sign: true })}</Text>
            <Text style={t.type.figureMeta}>{`${fmtPct(p.roi, { sign: true, dp: 2 })} on allocation · ${p.trades} fills`}</Text>
          </View>
          <View style={{ alignItems: 'flex-end', gap: 2 }}>
            <Text style={t.type.figureMeta}>{`${fmtUsd(p.marginUsed)} margin in use`}</Text>
            <Text style={t.type.figureMeta}>{copy.lastSyncAt ? `Synced ${formatAgo(copy.lastSyncAt, now)}` : 'Waiting for first sync'}</Text>
          </View>
        </View>
        {copy.settings.stopLoss ? (
          <Meter label="Stop loss" used={stopUsed} limit={copy.settings.stopLoss * copy.settings.allocation} format={(n) => fmtUsd(n, { dp: 0 })} hint={`Stops and closes everything at −${fmtUsd(copy.settings.stopLoss * copy.settings.allocation)}`} />
        ) : null}
        {positions.length ? (
          <View style={{ gap: 6 }}>
            <Text style={t.type.section}>{`Mirrored positions · ${positions.length}`}</Text>
            {positions.slice(0, 5).map((pos) => {
              const px = marks[pos.coin]?.px ?? pos.entryPx;
              return (
                <View key={pos.id} style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
                  <Text style={[t.type.label, { color: pos.side === 'long' ? t.palette.upText : t.palette.downText, width: 44 }]}>{pos.side === 'long' ? 'Long' : 'Short'}</Text>
                  <Text style={[t.type.label, { color: t.palette.fg, flex: 1 }]} numberOfLines={1}>
                    {`${displaySymbol(pos.coin)} · ${fmtUsd(pos.size * px, { compact: true })} · ${pos.leverage.toFixed(0)}×`}
                  </Text>
                  <Money value={unrealizedPnl(pos, px)} />
                </View>
              );
            })}
            {positions.length > 5 ? <Text style={t.type.small}>{`and ${positions.length - 5} more in Portfolio`}</Text> : null}
          </View>
        ) : null}
        <View style={{ gap: 6 }}>
          <Text style={t.type.section}>Activity</Text>
          {copy.log.slice(0, 4).map((l, i) => (
            <View key={`${l.at}${i}`} style={{ flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' }}>
              <View style={{ width: 6, height: 6, borderRadius: 3, marginTop: 6, backgroundColor: l.tone === 'up' ? t.palette.up : l.tone === 'down' ? t.palette.down : l.tone === 'warn' ? t.palette.gold : t.palette.faint }} />
              <Text style={[t.type.meta, { flex: 1 }]} numberOfLines={2}>
                {l.text}
              </Text>
              <Text style={t.type.figureMeta}>{formatAgo(l.at, now)}</Text>
            </View>
          ))}
        </View>
      </View>
    </Card>
  );
}

// ------------------------------------------------------------------ who to copy

function Suggestions({ onCopy, copying }: { onCopy: (address: string) => void; copying: readonly string[] }) {
  const t = useTheme();
  const leaders = useMemo(() => suggestedLeaders(), []);
  const live = WALLETS.map((w) => w.address.toLowerCase());
  const accounts = useAccountStates(live);
  const [tab, setTab] = useState<'live' | 'leaders'>('live');
  const [paste, setPaste] = useState('');
  const pasteOk = isAddress(paste.trim().toLowerCase());

  const action = (address: string) =>
    copying.includes(address.toLowerCase()) ? <Badge label="Copying" tone="up" dot /> : <Button label="Copy" size="sm" variant="secondary" icon="copyTrade" onPress={() => onCopy(address.toLowerCase())} />;

  return (
    <Card
      title="Traders to copy"
      subtitle={tab === 'live' ? 'Your live desk, with positions read live' : `Profitable large accounts this month, from the leaderboard snapshot`}
      action={
        <Pills
          size="sm"
          options={[
            { value: 'live', label: 'Live desk' },
            { value: 'leaders', label: 'Leaderboard' },
          ]}
          value={tab}
          onChange={setTab}
          accessibilityLabel="Trader source"
        />
      }
      padded={false}
    >
      {tab === 'live' ? (
        <DataTable
          rows={live}
          keyOf={(a) => a}
          columns={[
            { key: 'w', header: 'Trader', flex: 1.6, render: (a) => <WalletIdentity address={a} size={28} /> },
            { key: 'v', header: 'Account', align: 'right', render: (a) => (accounts.data ? <Cell mono>{fmtUsd(accounts.data[a]?.accountValue ?? NaN, { compact: true })}</Cell> : <Skeleton w={60} h={14} />) },
            { key: 'p', header: 'Open', align: 'right', hideBelow: 'sm', render: (a) => <Cell mono>{accounts.data ? String(accounts.data[a]?.positions.length ?? '—') : '…'}</Cell> },
            { key: 'u', header: 'Open PnL', align: 'right', hideBelow: 'md', render: (a) => (accounts.data?.[a] ? <Money value={accounts.data[a]!.positions.reduce((s, x) => s + x.unrealizedPnl, 0)} compact /> : <Cell muted>—</Cell>) },
            { key: 'x', header: '', width: 100, align: 'right', interactive: true, render: (a) => action(a) },
          ]}
        />
      ) : (
        <DataTable
          rows={leaders}
          keyOf={(r) => r.address}
          columns={[
            { key: 'w', header: 'Trader', flex: 1.6, render: (r) => <WalletIdentity address={r.address} name={leaderName(r)} size={28} /> },
            { key: 'v', header: 'Account', align: 'right', hideBelow: 'sm', render: (r) => <Cell mono>{fmtUsd(r.accountValue, { compact: true })}</Cell> },
            { key: 'r', header: '30d ROI', align: 'right', render: (r) => <Cell mono color={t.palette.upText}>{fmtPct(r.roi.month, { sign: true, dp: 1 })}</Cell> },
            { key: 'p', header: '30d PnL', align: 'right', hideBelow: 'md', render: (r) => <Money value={r.pnl.month} compact /> },
            { key: 'x', header: '', width: 100, align: 'right', interactive: true, render: (r) => action(r.address) },
          ]}
        />
      )}
      <View style={{ flexDirection: 'row', gap: space.sm, alignItems: 'flex-start', padding: space.xl, borderTopWidth: 1, borderColor: t.palette.line, flexWrap: 'wrap' }}>
        <TextField size="sm" value={paste} onChangeText={setPaste} placeholder="Or paste any Hyperliquid address (0x…)" icon="search" mono autoCapitalize="none" style={{ flex: 1, minWidth: 200 }} />
        <Button label="Copy address" size="sm" disabled={!pasteOk} onPress={() => onCopy(paste.trim().toLowerCase())} />
      </View>
    </Card>
  );
}

// ------------------------------------------------------------------ setup

const LEVERAGE_CAPS = [1, 2, 3, 5, 10, 20];
const STOPS: readonly { value: string; label: string }[] = [
  { value: 'none', label: 'None' },
  { value: '0.1', label: '10%' },
  { value: '0.2', label: '20%' },
  { value: '0.3', label: '30%' },
  { value: '0.5', label: '50%' },
];

function CopySetupDialog({ address, edit, onClose }: { address: string; edit?: Copy; onClose: () => void }) {
  const t = useTheme();
  const toast = useToast();
  const nav = useNav();
  const { state, paper } = usePaper();
  const { marks } = useMarks();
  const leaderState = useAccountState(address);
  const leaderRow = findLeader(address);
  const label = walletName(address, {});
  const [amount, setAmount] = useState(String(edit?.settings.allocation ?? 1_000));
  const [cap, setCap] = useState(String(edit?.settings.maxLeverage ?? 5));
  const [stopLoss, setStopLoss] = useState(edit?.settings.stopLoss ? String(edit.settings.stopLoss) : '0.2');
  const [mode, setMode] = useState<'mirror' | 'new'>(edit && !edit.settings.copyExisting ? 'new' : 'mirror');
  const [error, setError] = useState<string | null>(null);

  const settings: CopySettings = { allocation: Number(amount.replace(/[,$\s]/g, '')), maxLeverage: Number(cap), stopLoss: stopLoss === 'none' ? null : Number(stopLoss), copyExisting: mode === 'mirror' };
  const available = summarize(state.account, marks).available + (edit ? edit.settings.allocation : 0);
  const preview = useMemo(() => {
    if (!leaderState.data || !(settings.allocation > 0)) return null;
    const draft: Copy = { id: 'preview', leader: address, label, settings: { ...settings, copyExisting: true }, status: 'active', startedAt: 0, stoppedAt: null, lastSyncAt: null, baseline: {}, log: [] };
    return planCopy(draft, leaderState.data, [], marks);
  }, [leaderState.data, settings.allocation, settings.maxLeverage, address, label, marks]); // eslint-disable-line react-hooks/exhaustive-deps
  const ratio = leaderState.data && settings.allocation > 0 ? leaderState.data.accountValue / settings.allocation : null;

  const submit = () => {
    const r = edit ? paper.updateCopy(edit.id, settings) : paper.startCopy({ address, label }, settings, leaderState.data ?? null, marks);
    if (!r.ok) return setError(r.error);
    toast.show({ title: r.message ?? 'Saved', body: edit ? undefined : 'Mirrored positions are in your Portfolio.' });
    onClose();
  };

  return (
    <Dialog
      open
      onClose={onClose}
      width={560}
      title={edit ? `Edit copy · ${label}` : `Copy ${label}`}
      description={edit ? 'New limits apply from the next sync.' : 'Their open positions, scaled to your allocation, in your paper account.'}
      footer={
        <>
          <Button label="Cancel" variant="ghost" onPress={onClose} />
          <Button label={edit ? 'Save limits' : 'Start copying'} icon={edit ? undefined : 'copyTrade'} onPress={submit} disabled={!(settings.allocation >= MIN_COPY_ALLOCATION)} />
        </>
      }
    >
      <View style={{ gap: space.lg }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, borderRadius: radius.lg, backgroundColor: t.palette.board }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <WalletIdentity address={address} name={label} size={36} />
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={t.type.figure}>{leaderState.data ? fmtUsd(leaderState.data.accountValue, { compact: true }) : '…'}</Text>
            <Text style={t.type.figureMeta}>{leaderState.data ? `${leaderState.data.positions.length} open${leaderRow ? ` · 30d ${fmtPct(leaderRow.roi.month, { sign: true, dp: 0 })}` : ''}` : 'Reading positions'}</Text>
          </View>
          <Button label="View" size="sm" variant="ghost" onPress={() => (onClose(), nav.go(`/wallets/${address}`))} />
        </View>

        <View style={{ gap: space.sm }}>
          <TextField label="Allocation (USDC)" value={amount} onChangeText={(v) => (setAmount(v), setError(null))} inputMode="decimal" mono error={error} hint={`${fmtUsd(available)} available · at least $${MIN_COPY_ALLOCATION}`} />
          <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
            {[500, 1_000, 2_500, 5_000].map((v) => (
              <Button key={v} label={fmtUsd(v, { dp: 0 })} size="sm" variant="subtle" onPress={() => setAmount(String(v))} />
            ))}
          </View>
        </View>

        <View style={{ gap: 6 }}>
          <Text style={t.type.label}>Leverage cap</Text>
          <Pills size="sm" scrollable options={LEVERAGE_CAPS.map((x) => ({ value: String(x), label: `${x}×` }))} value={cap} onChange={setCap} accessibilityLabel="Leverage cap" />
          <Text style={t.type.small}>Positions above this are copied at the cap, with less exposure.</Text>
        </View>

        <View style={{ gap: 6 }}>
          <Text style={t.type.label}>Stop loss on the copy</Text>
          <Pills size="sm" options={STOPS} value={stopLoss} onChange={setStopLoss} accessibilityLabel="Stop loss" />
          <Text style={t.type.small}>{settings.stopLoss ? `Stops copying and closes everything if this copy is down ${fmtUsd(settings.stopLoss * (settings.allocation || 0))}.` : 'No automatic stop. You can stop by hand at any time.'}</Text>
        </View>

        {!edit ? (
          <RadioCards
            value={mode}
            onChange={setMode}
            accessibilityLabel="What to copy"
            options={[
              { value: 'mirror', label: 'Mirror their open positions now', description: 'You start where they are, at today’s prices.' },
              { value: 'new', label: 'Only trades from now on', description: 'Ignore what they already hold; follow new exposure.' },
            ]}
          />
        ) : null}

        <View style={{ gap: 8 }}>
          <Text style={t.type.section}>{mode === 'mirror' && !edit ? 'You would open' : 'At this allocation, their book would be'}</Text>
          {!leaderState.data ? (
            leaderState.error ? <Text style={[t.type.meta, { color: t.palette.downText }]}>{leaderState.error}</Text> : <Skeleton h={60} r={10} />
          ) : !preview || preview.actions.length === 0 ? (
            <Text style={t.type.meta}>{leaderState.data.positions.length ? 'Nothing above the $50 minimum at this allocation. Raise it to mirror more.' : 'They hold no positions right now. Wake will follow their next trade.'}</Text>
          ) : (
            <View style={{ gap: 4 }}>
              {preview.actions.slice(0, 6).map((a) => (
                <View key={a.coin} style={{ flexDirection: 'row', gap: space.sm, alignItems: 'center' }}>
                  <Text style={[t.type.label, { width: 44, color: a.side === 'long' ? t.palette.upText : t.palette.downText }]}>{a.side === 'long' ? 'Long' : 'Short'}</Text>
                  <Text style={[t.type.label, { flex: 1, color: t.palette.fg }]}>{displaySymbol(a.coin)}</Text>
                  <Text style={t.type.figureMeta}>{`${fmtUsd(a.size * (marks[a.coin]?.px ?? 0), { compact: true })} · ${a.leverage}×`}</Text>
                </View>
              ))}
              {preview.actions.length > 6 ? <Text style={t.type.small}>{`and ${preview.actions.length - 6} more`}</Text> : null}
              {ratio ? <Text style={t.type.small}>{`Scale 1 : ${Math.round(ratio).toLocaleString('en-US')}${preview.fit < 1 ? `, then ×${preview.fit.toFixed(2)} to fit your leverage cap` : ''}.`}</Text> : null}
            </View>
          )}
        </View>
      </View>
    </Dialog>
  );
}
