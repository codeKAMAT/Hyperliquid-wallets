import type { AppNotification, ExportJob, ReportSchedule } from '@wallet-monitor/core/saas/demo';
import { fmtDay, fmtDayYear } from '@wallet-monitor/core/saas/format';
import { useLiveTape } from '@wallet-monitor/core/saas/live';
import { useWorkspace } from '@wallet-monitor/core/saas/workspace';
import { useNow } from '@wallet-monitor/core/state/hooks';
import { formatAgo } from '@wallet-monitor/core/shared/format';
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Icon, type IconName } from '../components';
import { Badge } from '../ds/Badge';
import { Button } from '../ds/Button';
import { EmptyState } from '../ds/Feedback';
import { Select, Switch, TextField } from '../ds/Field';
import { Dialog, useToast } from '../ds/Overlay';
import { Card, PageHeader } from '../ds/Surface';
import { Cell, DataTable } from '../ds/Table';
import { Tabs } from '../ds/Tabs';
import { VisuallyHidden } from '../ds/VisuallyHidden';
import { useBreakpoint } from '../responsive';
import { useTheme } from '../ThemeProvider';
import { Page, useNav } from './Page';
import { downloadCsv, walletName } from './parts';

type PressState = { pressed: boolean; hovered?: boolean };

const KIND_ICON: Record<AppNotification['kind'], IconName> = { alert: 'bell', team: 'team', billing: 'card', report: 'reports', security: 'shield', product: 'sparkle' };

function dayBucket(ms: number, now: number): string {
  const d = new Date(ms).setHours(0, 0, 0, 0);
  const today = new Date(now).setHours(0, 0, 0, 0);
  return d === today ? 'Today' : d === today - 86_400_000 ? 'Yesterday' : 'Earlier';
}

/** Workspace activity feed, grouped by day; opening an item marks it read and goes to it. */
export function Notifications() {
  const t = useTheme();
  const nav = useNav();
  const now = useNow();
  const { atLeast } = useBreakpoint();
  const padX = atLeast('sm') ? 24 : 16;
  const { state, ws } = useWorkspace();
  const [tab, setTab] = useState<'all' | 'unread' | AppNotification['kind']>('all');
  const isRead = (n: AppNotification) => state.readNotifications.includes(n.id);
  const items = state.notifications.filter((n) => (tab === 'all' ? true : tab === 'unread' ? !isRead(n) : n.kind === tab));
  const unread = state.notifications.filter((n) => !isRead(n)).length;
  let last = '';
  return (
    <Page width={880}>
      <PageHeader eyebrow="Workspace" title="Notifications" description="Everything that happened in your workspace. Choose what reaches you, and where, in settings." actions={<><Button label="Mark all read" icon="check" variant="secondary" disabled={!unread} onPress={() => ws.markAllNotificationsRead()} /><Button label="Preferences" icon="settings" variant="ghost" href={nav.href('/settings/notifications')} /></>} />
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'all', label: 'All', count: state.notifications.length },
          { value: 'unread', label: 'Unread', count: unread },
          { value: 'alert', label: 'Alerts' },
          { value: 'team', label: 'Team' },
          { value: 'billing', label: 'Billing' },
          { value: 'security', label: 'Security' },
        ]}
      />
      <Card padded={false}>
        {items.length === 0 ? (
          <EmptyState icon="bell" title="You’re all caught up" body="New activity will show up here." />
        ) : (
          items.map((n) => {
            const bucket = dayBucket(n.at, now);
            const header = bucket !== last ? bucket : null;
            last = bucket;
            const read = isRead(n);
            return (
              <View key={n.id}>
                {header ? <Text style={[t.type.section, { paddingHorizontal: padX, paddingTop: 16, paddingBottom: 6 }]}>{header}</Text> : null}
                <Pressable
                  onPress={() => {
                    ws.markNotificationRead(n.id);
                    if (n.href) nav.go(n.href);
                  }}
                  accessibilityRole="link"
                  style={({ hovered }: PressState) => ({ flexDirection: 'row', gap: 14, paddingHorizontal: padX, paddingVertical: 14, backgroundColor: hovered ? t.palette.board : 'transparent' })}
                >
                  <View style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: read ? t.palette.board : t.palette.accentTint }}>
                    <Icon name={KIND_ICON[n.kind]} size={17} color={read ? t.palette.muted : t.palette.accentText} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                    {read ? null : <VisuallyHidden>Unread. </VisuallyHidden>}
                    <Text style={[t.type.label, { color: t.palette.fg, fontWeight: read ? '500' : '700' }]}>{n.title}</Text>
                    <Text style={t.type.meta}>{n.body}</Text>
                  </View>
                  <Text style={t.type.figureMeta}>{formatAgo(n.at, now)}</Text>
                  {!read ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: t.palette.brand, marginTop: 6 }} /> : null}
                </Pressable>
              </View>
            );
          })
        )}
      </Card>
    </Page>
  );
}

/** Scheduled reports and exports. "Export now" builds a real CSV from the live desk's fills. */
export function Reports() {
  const t = useTheme();
  const now = useNow();
  const toast = useToast();
  const { state, ws } = useWorkspace();
  const { fills } = useLiveTape(2000);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [cadence, setCadence] = useState<ReportSchedule['cadence']>('weekly');
  const [list, setList] = useState(state.watchlists[0]?.id ?? 'live');
  const [format, setFormat] = useState<ReportSchedule['format']>('pdf');
  const [recipients, setRecipients] = useState(state.user.email);

  const exportNow = () => {
    const headers = ['time_utc', 'wallet', 'address', 'coin', 'side', 'size', 'price', 'notional_usd', 'direction', 'closed_pnl', 'fee', 'hash'];
    const rows = fills.map((f) => [
      new Date(f.time).toISOString(),
      walletName(f.address, state.walletAliases),
      f.address,
      f.coin,
      f.side === 'B' ? 'buy' : 'sell',
      f.sz,
      f.px,
      f.usd.toFixed(2),
      f.dir,
      f.closedPnl,
      f.fee,
      f.hash,
    ]);
    const file = `wake-live-desk-fills-${new Date().toISOString().slice(0, 10)}.csv`;
    const ok = downloadCsv(file, headers, rows);
    const estBytes = rows.reduce((s, r) => s + r.join(',').length + 1, 96);
    ws.recordExport({ name: 'Live desk — fills (loaded)', rows: fills.length, sizeKb: Math.max(1, Math.round(estBytes / 1024)), status: 'ready', format: 'csv' });
    toast.show({ title: ok ? `Exported ${fills.length.toLocaleString()} fills` : 'Export recorded', body: ok ? file : 'Downloads are available in the web app.' });
  };

  return (
    <Page>
      <PageHeader
        eyebrow="Workspace"
        title="Reports & exports"
        description="Schedule PDF briefings and CSV exports for any watchlist, or export what’s loaded right now."
        actions={
          <>
            <Button label={`Export ${fills.length.toLocaleString()} fills (CSV)`} icon="download" variant="secondary" disabled={!fills.length} onPress={exportNow} />
            <Button label="Schedule report" icon="add" onPress={() => setOpen(true)} />
          </>
        }
      />
      <Card title="Scheduled" padded={false}>
        <DataTable
          rows={state.schedules}
          keyOf={(r) => r.id}
          columns={[
            { key: 'n', header: 'Report', flex: 1.6, render: (r) => <View><Cell strong>{r.name}</Cell><Text style={t.type.small}>{state.watchlists.find((w) => w.id === r.watchlistId)?.name ?? 'Deleted list'} · {r.recipients.join(', ')}</Text></View> },
            { key: 'c', header: 'Cadence', hideBelow: 'sm', render: (r) => <Badge label={`${r.cadence} · ${r.format.toUpperCase()}`} /> },
            { key: 'x', header: 'Next run', hideBelow: 'md', render: (r) => <Cell mono muted>{r.enabled ? fmtDay(r.nextRun, now) : 'Paused'}</Cell> },
            { key: 'o', header: 'On', width: 60, interactive: true, render: (r) => <Switch value={r.enabled} onChange={() => ws.toggleSchedule(r.id)} accessibilityLabel={`Send ${r.name}`} /> },
          ]}
        />
      </Card>
      <Card title="Recent exports" padded={false}>
        <DataTable
          rows={state.exports}
          keyOf={(e) => e.id}
          columns={[
            { key: 'n', header: 'File', flex: 1.8, render: (e: ExportJob) => <Cell strong>{e.name}</Cell> },
            { key: 'f', header: 'Format', width: 80, render: (e) => <Badge label={e.format.toUpperCase()} /> },
            { key: 'r', header: 'Rows', align: 'right', hideBelow: 'sm', render: (e) => <Cell mono>{e.rows ? e.rows.toLocaleString() : '—'}</Cell> },
            { key: 's', header: 'Size', align: 'right', hideBelow: 'md', render: (e) => <Cell mono muted>{e.sizeKb ? `${e.sizeKb.toLocaleString()} KB` : '—'}</Cell> },
            { key: 'd', header: 'Created', align: 'right', hideBelow: 'sm', render: (e) => <Cell mono muted>{formatAgo(e.createdAt, now)}</Cell> },
            { key: 't', header: 'Status', align: 'right', render: (e) => <Badge label={e.status === 'ready' ? 'Ready' : e.status === 'failed' ? 'Failed' : 'Running'} tone={e.status === 'ready' ? 'up' : e.status === 'failed' ? 'down' : 'warn'} dot /> },
          ]}
        />
      </Card>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Schedule a report"
        description={`First run ${cadence === 'daily' ? 'tomorrow' : cadence === 'weekly' ? 'next Monday' : `on ${fmtDayYear(now + 30 * 86_400_000)}`} at 08:00 your time.`}
        footer={
          <>
            <Button label="Cancel" variant="ghost" onPress={() => setOpen(false)} />
            <Button
              label="Schedule"
              disabled={!name.trim() || !recipients.includes('@')}
              onPress={() => {
                ws.addSchedule({ name: name.trim(), cadence, format, recipients: recipients.split(',').map((x) => x.trim()).filter(Boolean), watchlistId: list });
                setOpen(false);
                setName('');
                toast.show({ title: 'Report scheduled', body: name.trim() });
              }}
            />
          </>
        }
      >
        <TextField label="Name" value={name} onChangeText={setName} placeholder="e.g. Monday flow briefing" autoFocus />
        <Select label="Watchlist" value={list} onChange={setList} options={state.watchlists.map((w) => ({ value: w.id, label: w.name, description: `${w.addresses.length} wallets` }))} />
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Select
            label="Cadence"
            value={cadence}
            onChange={setCadence}
            style={{ flex: 1 }}
            options={[
              { value: 'daily', label: 'Daily' },
              { value: 'weekly', label: 'Weekly' },
              { value: 'monthly', label: 'Monthly' },
            ]}
          />
          <Select
            label="Format"
            value={format}
            onChange={setFormat}
            style={{ flex: 1 }}
            options={[
              { value: 'pdf', label: 'PDF briefing' },
              { value: 'csv', label: 'CSV export' },
            ]}
          />
        </View>
        <TextField label="Recipients" value={recipients} onChangeText={setRecipients} hint="Comma-separated email addresses." autoCapitalize="none" keyboardType="email-address" />
      </Dialog>
    </Page>
  );
}
