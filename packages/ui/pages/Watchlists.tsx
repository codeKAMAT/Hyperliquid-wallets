import { isAddress } from '@wallet-monitor/core/domain/config';
import { fmtCompact, fmtPct, shortAddr } from '@wallet-monitor/core/saas/format';
import { findLeader, LEADERBOARD, leaderName } from '@wallet-monitor/core/saas/leaderboard';
import { useAccountStates } from '@wallet-monitor/core/saas/live';
import type { Watchlist } from '@wallet-monitor/core/saas/demo';
import { useWorkspace } from '@wallet-monitor/core/saas/workspace';
import { useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Icon } from '../components';
import { AddressAvatar, Badge } from '../ds/Badge';
import { Button } from '../ds/Button';
import { EmptyState, SkeletonRows } from '../ds/Feedback';
import { Switch, TextField } from '../ds/Field';
import { Dialog, Menu, useToast } from '../ds/Overlay';
import { Card, Grid, PageHeader } from '../ds/Surface';
import { Cell, DataTable } from '../ds/Table';
import { Spoken } from '../ds/VisuallyHidden';
import { useTheme } from '../ThemeProvider';
import { confirmDestructive } from '../confirm';
import { Page, useNav } from './Page';
import { Money, WalletIdentity, downloadCsv, walletName } from './parts';

type PressState = { pressed: boolean; hovered?: boolean };

/** All watchlists as cards; the live list is pinned first and cannot be edited here. */
export function WatchlistsIndex() {
  const t = useTheme();
  const nav = useNav();
  const { state, ws } = useWorkspace();
  const toast = useToast();
  const params = useLocalSearchParams<{ new?: string }>();
  const [open, setOpen] = useState(params.new === '1');
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [touched, setTouched] = useState(false);
  const nameError = touched && !name.trim() ? 'Give the list a name.' : state.watchlists.some((w) => w.name.toLowerCase() === name.trim().toLowerCase()) ? 'You already have a list with this name.' : null;

  const create = () => {
    setTouched(true);
    if (!name.trim() || nameError) return;
    const id = ws.createWatchlist(name.trim(), desc.trim());
    setOpen(false);
    setName('');
    setDesc('');
    setTouched(false);
    toast.show({ title: 'Watchlist created', body: 'Add wallets from Discover or by pasting an address.' });
    nav.go(`/watchlists/${id}`);
  };

  return (
    <Page>
      <PageHeader eyebrow="Monitor" title="Watchlists" description="Group wallets by thesis. The live desk streams in real time; other lists refresh positions every 30 seconds." actions={<Button label="New watchlist" icon="add" onPress={() => setOpen(true)} />} />
      <Grid cols={3} min={1}>
        {state.watchlists.map((w) => (
          <WatchlistCard key={w.id} list={w} onOpen={() => nav.go(`/watchlists/${w.id}`)} />
        ))}
        <Pressable
          onPress={() => setOpen(true)}
          accessibilityRole="button"
          style={({ hovered }: PressState) => ({ minHeight: 180, borderRadius: 12, borderWidth: 1.5, borderStyle: 'dashed', borderColor: hovered ? t.palette.brand : t.palette.border, alignItems: 'center', justifyContent: 'center', gap: 8 })}
        >
          <Icon name="add" size={22} color={t.palette.muted} />
          <Text style={t.type.label}>New watchlist</Text>
        </Pressable>
      </Grid>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="New watchlist"
        description="Lists are private until you share them with the workspace."
        footer={
          <>
            <Button label="Cancel" variant="ghost" onPress={() => setOpen(false)} />
            <Button label="Create list" onPress={create} />
          </>
        }
      >
        <TextField label="Name" value={name} onChangeText={setName} onBlur={() => setTouched(true)} placeholder="e.g. SOL whales" error={nameError} autoFocus maxLength={40} onSubmitEditing={create} />
        <TextField label="Description" value={desc} onChangeText={setDesc} placeholder="What ties these wallets together?" optional maxLength={120} />
      </Dialog>
    </Page>
  );
}

function WatchlistCard({ list, onOpen }: { list: Watchlist; onOpen: () => void }) {
  const t = useTheme();
  const color = t.palette[list.color];
  return (
    <Pressable onPress={onOpen} accessibilityRole="link">
      {({ hovered }: PressState) => (
        <Spoken text={`${list.name}, ${list.addresses.length} wallet${list.addresses.length === 1 ? '' : 's'}${list.live ? ', live' : ''}`}>
          <Card style={[{ minHeight: 180 }, hovered && { borderColor: t.palette.faint }]}>
            {/* What the list is at the top, who is in it along the bottom edge, whatever the description's length. */}
            <View style={{ flexGrow: 1, justifyContent: 'space-between', gap: 20 }}>
              <View style={{ gap: 8 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: color }} />
                  <Text style={[t.type.title, { flex: 1 }]} numberOfLines={1}>
                    {list.name}
                  </Text>
                  {list.live ? <Badge label="Live" tone="up" dot /> : list.shared ? <Badge label="Shared" tone="brand" /> : <Badge label="Private" />}
                </View>
                <Text style={t.type.meta} numberOfLines={2}>
                  {list.description || 'No description'}
                </Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                  {list.addresses.slice(0, 6).map((a, i) => (
                    <View key={a} style={{ marginLeft: i ? -8 : 0, borderRadius: 16, borderWidth: 2, borderColor: t.palette.surface }}>
                      <AddressAvatar address={a} size={28} />
                    </View>
                  ))}
                  {list.addresses.length > 6 ? <Text style={[t.type.figureMeta, { marginLeft: 8 }]}>+{list.addresses.length - 6}</Text> : null}
                </View>
                <Text style={t.type.small}>
                  {list.addresses.length} wallet{list.addresses.length === 1 ? '' : 's'}
                </Text>
              </View>
            </View>
          </Card>
        </Spoken>
      )}
    </Pressable>
  );
}

/** One list: live equity and PnL for each wallet, add by address or from the leaderboard. */
export function WatchlistDetail() {
  const t = useTheme();
  const nav = useNav();
  const toast = useToast();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state, ws } = useWorkspace();
  const list = state.watchlists.find((w) => w.id === id);
  const accts = useAccountStates(list?.addresses ?? []);
  const [adding, setAdding] = useState(false);
  const [addr, setAddr] = useState('');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(list?.name ?? '');

  if (!list) return <Page><EmptyState icon="bookmark" title="Watchlist not found" body="It may have been deleted." action={{ label: 'All watchlists', href: nav.href('/watchlists') }} /></Page>;

  const rows = list.addresses.map((a) => ({ address: a, acct: accts.data?.[a] ?? null, leader: findLeader(a) }));
  const total = rows.reduce((s, r) => s + (r.acct?.accountValue ?? 0), 0);
  const upnl = rows.reduce((s, r) => s + (r.acct?.positions.reduce((x, p) => x + p.unrealizedPnl, 0) ?? 0), 0);
  const addValid = isAddress(addr.trim().toLowerCase());
  const searchTerm = search.trim().toLowerCase();
  const suggestions = LEADERBOARD.rows
    .filter((r) => !list.addresses.includes(r.address) && (!searchTerm || r.address.includes(searchTerm) || leaderName(r).toLowerCase().includes(searchTerm)))
    .slice(0, 8);

  const exportCsv = () => {
    const ok = downloadCsv(
      `wake-watchlist-${list.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`,
      ['wallet', 'address', 'equity_usd', 'unrealized_pnl_usd', 'open_positions', 'roi_30d'],
      rows.map((r) => [
        walletName(r.address, state.walletAliases),
        r.address,
        r.acct ? r.acct.accountValue.toFixed(2) : '',
        r.acct ? r.acct.positions.reduce((s, p) => s + p.unrealizedPnl, 0).toFixed(2) : '',
        r.acct ? r.acct.positions.length : '',
        r.leader ? (r.leader.roi.month * 100).toFixed(2) + '%' : '',
      ]),
    );
    toast.show({ title: ok ? `Exported ${rows.length} wallets` : 'Export is available on web' });
  };

  return (
    <Page>
      <PageHeader
        eyebrow="Watchlists"
        title={list.name}
        description={list.description || undefined}
        actions={
          list.live ? (
            <>
              <Button label="Export CSV" icon="download" variant="secondary" disabled={!rows.length} onPress={exportCsv} />
              <Badge label="Live desk · WS" tone="up" dot />
            </>
          ) : (
            <>
              <Button label="Export CSV" icon="download" variant="secondary" disabled={!rows.length} onPress={exportCsv} />
              <Button label="Add wallet" icon="add" onPress={() => setAdding(true)} />
              <Menu
                trigger={(open) => <Button label="More" icon="more" variant="secondary" iconOnly onPress={open} />}
                items={[
                  { label: 'Rename', icon: 'edit', onPress: () => (setName(list.name), setEditing(true)) },
                  { label: list.shared ? 'Make private' : 'Share with workspace', icon: 'team', onPress: () => ws.updateWatchlist(list.id, { shared: !list.shared }) },
                  { label: 'Compare these wallets', icon: 'compare', onPress: () => nav.go(`/compare?w=${list.addresses.slice(0, 4).join(',')}`) },
                  'divider',
                  {
                    label: 'Delete list',
                    icon: 'trash',
                    danger: true,
                    onPress: () =>
                      confirmDestructive({ title: `Delete “${list.name}”?`, message: 'The wallets stay tracked elsewhere; only this list goes away.', confirmLabel: 'Delete' }).then((ok) => {
                        if (!ok) return;
                        ws.deleteWatchlist(list.id);
                        toast.show({ title: 'Watchlist deleted' });
                        nav.replace('/watchlists');
                      }),
                  },
                ]}
              />
            </>
          )
        }
      />
      <Grid cols={3} min={1}>
        <Card>
          <Text style={t.type.section}>Combined equity</Text>
          <Text style={[t.type.figureLarge, { marginTop: 6 }]}>${fmtCompact(total)}</Text>
        </Card>
        <Card>
          <Text style={t.type.section}>Unrealized PnL</Text>
          <View style={{ marginTop: 6 }}>
            <Money value={upnl} compact size={26} />
          </View>
        </Card>
        <Card>
          <Text style={t.type.section}>Wallets</Text>
          <Text style={[t.type.figureLarge, { marginTop: 6 }]}>{list.addresses.length}</Text>
        </Card>
      </Grid>
      <Card padded={false}>
        {!accts.data && list.addresses.length ? (
          <View style={{ padding: 20 }}>
            <SkeletonRows rows={Math.min(6, list.addresses.length)} height={40} />
          </View>
        ) : (
          <DataTable
            rows={rows}
            keyOf={(r) => r.address}
            onRowPress={(r) => nav.go(`/wallets/${r.address}`)}
            empty={<EmptyState compact icon="bookmark" title="No wallets yet" body="Add wallets from Discover, a wallet page, or by pasting an address." action={{ label: 'Add wallet', onPress: () => setAdding(true) }} />}
            columns={[
              { key: 'w', header: 'Wallet', flex: 1.8, render: (r) => <WalletIdentity address={r.address} size={28} /> },
              { key: 'v', header: 'Equity', align: 'right', render: (r) => <Cell mono strong>{r.acct ? `$${fmtCompact(r.acct.accountValue)}` : '—'}</Cell> },
              { key: 'u', header: 'uPnL', align: 'right', render: (r) => (r.acct ? <Money value={r.acct.positions.reduce((s, p) => s + p.unrealizedPnl, 0)} compact /> : <Cell muted>—</Cell>) },
              { key: 'p', header: 'Positions', align: 'right', hideBelow: 'md', render: (r) => <Cell mono>{r.acct ? r.acct.positions.length : '—'}</Cell> },
              { key: 'm', header: '30d ROI', align: 'right', hideBelow: 'sm', render: (r) => <Cell mono color={r.leader ? (r.leader.roi.month >= 0 ? t.palette.upText : t.palette.downText) : undefined}>{r.leader ? fmtPct(r.leader.roi.month, { sign: true }) : '—'}</Cell> },
              ...(list.live
                ? []
                : [
                    {
                      key: 'x',
                      header: '',
                      width: 44,
                      align: 'right' as const,
                      interactive: true,
                      render: (r: (typeof rows)[number]) => (
                        <Pressable onPress={() => (ws.toggleInWatchlist(list.id, r.address), toast.show({ title: 'Removed from list', body: walletName(r.address, state.walletAliases), action: { label: 'Undo', onPress: () => ws.toggleInWatchlist(list.id, r.address) } }))} accessibilityRole="button" accessibilityLabel={`Remove ${walletName(r.address, state.walletAliases)}`} hitSlop={8}>
                          <Icon name="close" size={16} color={t.palette.muted} />
                        </Pressable>
                      ),
                    },
                  ]),
            ]}
          />
        )}
      </Card>

      <Dialog
        open={adding}
        onClose={() => setAdding(false)}
        title={`Add to ${list.name}`}
        footer={
          <>
            <Button label="Done" variant="ghost" onPress={() => setAdding(false)} />
            <Button
              label="Add address"
              disabled={!addValid}
              onPress={() => {
                ws.toggleInWatchlist(list.id, addr.trim().toLowerCase());
                toast.show({ title: 'Wallet added', body: shortAddr(addr.trim()) });
                setAddr('');
              }}
            />
          </>
        }
      >
        <TextField label="Paste an address" value={addr} onChangeText={setAddr} mono placeholder="0x…" autoCapitalize="none" error={addr && !addValid ? 'Addresses are 0x followed by 40 hex characters.' : null} hint="Any Hyperliquid account works, not just leaderboard traders." />
        <Text style={t.type.section}>Or search the 240 leaderboard traders</Text>
        <TextField value={search} onChangeText={setSearch} placeholder="Search trader name or 0x prefix…" icon="search" autoCapitalize="none" />
        {suggestions.length === 0 ? (
          <Text style={t.type.small}>No matching traders outside this watchlist.</Text>
        ) : (
          suggestions.map((r) => (
            <View key={r.address} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <WalletIdentity address={r.address} name={leaderName(r)} size={28} sub={`#${r.rank} · 30d ${fmtPct(r.roi.month, { sign: true })}`} />
              <Button label="Add" size="sm" variant="secondary" icon="add" onPress={() => (ws.toggleInWatchlist(list.id, r.address), toast.show({ title: 'Wallet added', body: leaderName(r) }))} />
            </View>
          ))
        )}
      </Dialog>
      <Dialog
        open={editing}
        onClose={() => setEditing(false)}
        title="Rename watchlist"
        footer={
          <>
            <Button label="Cancel" variant="ghost" onPress={() => setEditing(false)} />
            <Button label="Save" disabled={!name.trim()} onPress={() => (ws.updateWatchlist(list.id, { name: name.trim() }), setEditing(false))} />
          </>
        }
      >
        <TextField label="Name" value={name} onChangeText={setName} autoFocus maxLength={40} />
        <Switch label="Shared with workspace" description="Teammates can see and edit this list." value={list.shared} onChange={(v) => ws.updateWatchlist(list.id, { shared: v })} />
      </Dialog>
    </Page>
  );
}
