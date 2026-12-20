import { API_SCOPES, type ApiScope, WEBHOOK_EVENTS, type WebhookEvent } from '@wallet-monitor/core/saas/demo';
import { useWorkspace } from '@wallet-monitor/core/saas/workspace';
import { useNow } from '@wallet-monitor/core/state/hooks';
import { formatAgo } from '@wallet-monitor/core/shared/format';
import { useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { Badge } from '../../ds/Badge';
import { Button } from '../../ds/Button';
import { Callout, EmptyState } from '../../ds/Feedback';
import { Checkbox, Switch, TextField } from '../../ds/Field';
import { Dialog, useToast } from '../../ds/Overlay';
import { Card, PageHeader } from '../../ds/Surface';
import { Cell, DataTable } from '../../ds/Table';
import { confirmDestructive } from '../../confirm';
import { useBreakpoint } from '../../responsive';
import AccountScreen from '../../screens/AccountScreen';
import { useTheme } from '../../ThemeProvider';
import { radius } from '../../theme';
import { Page } from '../Page';
import { CopyButton } from '../parts';

export function ApiKeysSettings() {
  const t = useTheme();
  const toast = useToast();
  const now = useNow();
  const params = useLocalSearchParams<{ new?: string }>();
  const { state, ws } = useWorkspace();
  const [open, setOpen] = useState(params.new === '1');
  const [name, setName] = useState('');
  const [scopes, setScopes] = useState<ApiScope[]>(['read:wallets', 'read:markets']);
  const [secret, setSecret] = useState<string | null>(null);
  const close = () => (setOpen(false), setSecret(null), setName(''));
  return (
    <Page width={1080}>
      <PageHeader eyebrow="Developers" title="API keys" description="Read wallets, markets and alerts from your own tools. Keys inherit your role’s permissions." actions={<Button label="Create key" icon="add" onPress={() => setOpen(true)} />} />
      <Card padded={false}>
        <DataTable
          rows={state.apiKeys}
          keyOf={(k) => k.id}
          empty={<EmptyState compact icon="key" title="No API keys" body="Create one to call the Wake API." />}
          columns={[
            { key: 'n', header: 'Name', flex: 1.5, render: (k) => <View><Cell strong>{k.name}</Cell><Text style={t.type.small}>by {k.createdBy} · {formatAgo(k.createdAt, now)}</Text></View> },
            { key: 'p', header: 'Key', render: (k) => <Cell mono muted>{`${k.prefix}••••`}</Cell> },
            { key: 's', header: 'Scopes', flex: 1.6, hideBelow: 'lg', render: (k) => <View style={{ flexDirection: 'row', gap: 4, flexWrap: 'wrap' }}>{k.scopes.map((s) => <Badge key={s} label={s} />)}</View> },
            { key: 'u', header: 'Last used', hideBelow: 'md', render: (k) => <Cell mono muted>{k.lastUsed ? formatAgo(k.lastUsed, now) : 'Never'}</Cell> },
            {
              key: 'x',
              header: '',
              width: 100,
              align: 'right',
              render: (k) =>
                k.revokedAt ? (
                  <Badge label="Revoked" tone="down" />
                ) : (
                  <Button label="Revoke" size="sm" variant="ghost" onPress={() => void confirmDestructive({ title: `Revoke “${k.name}”?`, message: 'Requests with this key start failing immediately.', confirmLabel: 'Revoke' }).then((ok) => ok && (ws.revokeApiKey(k.id), toast.show({ title: 'Key revoked', body: k.name })))} />
                ),
            },
          ]}
        />
      </Card>
      <Card title="Quick start">
        <Text style={[t.type.code, { padding: 16, borderRadius: radius.md, backgroundColor: t.palette.board }]} selectable>
          {`curl https://api.wake.example/v1/wallets/0xf5d8…ad53/positions \\\n  -H "Authorization: Bearer $WAKE_API_KEY"`}
        </Text>
        <Text style={[t.type.small, { marginTop: 10 }]}>Illustrative: this demo has no backend, so the endpoint isn’t live.</Text>
      </Card>
      <Dialog
        open={open}
        onClose={close}
        title={secret ? 'Copy your new key' : 'Create API key'}
        description={secret ? 'This is the only time the full key is shown. Store it in your secrets manager.' : 'Give it a name you’ll recognise in the audit log, and only the scopes it needs.'}
        dismissable={!secret}
        footer={
          secret ? (
            <Button label="Done" onPress={close} />
          ) : (
            <>
              <Button label="Cancel" variant="ghost" onPress={close} />
              <Button label="Create key" disabled={!name.trim() || !scopes.length} onPress={() => setSecret(ws.createApiKey(name.trim(), scopes))} />
            </>
          )
        }
      >
        {secret ? (
          <View style={{ gap: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: radius.md, backgroundColor: t.palette.board }}>
              <Text style={[t.type.code, { flex: 1 }]} selectable numberOfLines={1}>
                {secret}
              </Text>
              <CopyButton value={secret} what="API key" />
            </View>
            <Callout tone="warn" title="Treat it like a password" body="Anyone with this key can read your workspace’s wallets and alerts." />
          </View>
        ) : (
          <>
            <TextField label="Name" value={name} onChangeText={setName} placeholder="e.g. Risk dashboard" autoFocus />
            <Text style={t.type.label}>Scopes</Text>
            {API_SCOPES.map((s) => (
              <Checkbox key={s.id} label={s.label} description={s.id} checked={scopes.includes(s.id)} onChange={(v) => setScopes((cur) => (v ? [...cur, s.id] : cur.filter((x) => x !== s.id)))} />
            ))}
          </>
        )}
      </Dialog>
    </Page>
  );
}

export function WebhooksSettings() {
  const t = useTheme();
  const toast = useToast();
  const now = useNow();
  const { atLeast } = useBreakpoint();
  const { state, ws } = useWorkspace();
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState('');
  const [events, setEvents] = useState<WebhookEvent[]>(['alert.fired']);
  const [selected, setSelected] = useState(state.webhooks[0]?.id ?? null);
  const urlOk = /^https:\/\/[^\s/$.?#].[^\s]*$/i.test(url.trim());
  const hook = state.webhooks.find((w) => w.id === selected) ?? state.webhooks[0];
  return (
    <Page width={1080}>
      <PageHeader eyebrow="Developers" title="Webhooks" description="Signed JSON POSTs when things happen. Retries with backoff for 24 hours on non-2xx." actions={<Button label="Add endpoint" icon="add" onPress={() => setOpen(true)} />} />
      <Card title="Endpoints" padded={false}>
        <DataTable
          rows={state.webhooks}
          keyOf={(w) => w.id}
          onRowPress={(w) => setSelected(w.id)}
          empty={<EmptyState compact icon="link" title="No endpoints" />}
          columns={[
            { key: 'u', header: 'URL', flex: 2, render: (w) => <View style={{ minWidth: 0 }}><Cell mono strong>{w.url}</Cell><Text style={t.type.small} numberOfLines={1}>{w.events.join(', ')}</Text></View> },
            { key: 'r', header: 'Success (14)', hideBelow: 'md', render: (w) => <Cell mono>{w.deliveries.length ? `${Math.round((w.deliveries.filter((d) => d.status < 300).length / w.deliveries.length) * 100)}%` : '—'}</Cell> },
            { key: 'e', header: 'On', width: 52, interactive: true, render: (w) => <Switch value={w.enabled} onChange={() => ws.toggleWebhook(w.id)} accessibilityLabel={`Deliver to ${w.url}`} /> },
            {
              key: 'x',
              header: '',
              width: atLeast('sm') ? 168 : 74,
              align: 'right',
              interactive: true,
              render: (w) => (
                <View style={{ flexDirection: 'row', gap: 4 }}>
                  {atLeast('sm') ? <Button label="Send test" size="sm" variant="ghost" onPress={() => (ws.testWebhook(w.id), setSelected(w.id), toast.show({ title: 'Test event delivered', body: '200 OK (simulated)' }))} /> : null}
                  <Button label="Delete" size="sm" variant="ghost" onPress={() => void confirmDestructive({ title: 'Delete endpoint?', message: w.url, confirmLabel: 'Delete' }).then((ok) => ok && ws.removeWebhook(w.id))} />
                </View>
              ),
            },
          ]}
        />
      </Card>
      {hook ? (
        <Card title="Recent deliveries" subtitle={hook.url} padded={false} action={<View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Text style={t.type.small}>Secret</Text><Text style={t.type.figureMeta}>{hook.secretPrefix}••••</Text></View>}>
          <DataTable
            rows={[...hook.deliveries].sort((a, b) => b.at - a.at)}
            keyOf={(d) => d.id}
            dense
            empty={<EmptyState compact icon="send" title="No deliveries yet" body="Send a test event to see one." />}
            columns={[
              { key: 't', header: 'When', render: (d) => <Cell mono muted>{formatAgo(d.at, now)}</Cell> },
              { key: 'e', header: 'Event', render: (d) => <Cell mono>{d.event}</Cell> },
              { key: 's', header: 'Status', render: (d) => <Badge label={String(d.status)} tone={d.status < 300 ? 'up' : 'down'} dot /> },
              { key: 'm', header: 'Latency', align: 'right', hideBelow: 'sm', render: (d) => <Cell mono muted>{`${d.ms} ms`}</Cell> },
            ]}
          />
        </Card>
      ) : null}
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Add endpoint"
        footer={
          <>
            <Button label="Cancel" variant="ghost" onPress={() => setOpen(false)} />
            <Button label="Add endpoint" disabled={!urlOk || !events.length} onPress={() => (ws.addWebhook(url.trim(), events), setUrl(''), setOpen(false), toast.show({ title: 'Endpoint added' }))} />
          </>
        }
      >
        <TextField label="Endpoint URL" value={url} onChangeText={setUrl} placeholder="https://example.com/hooks/wake" mono autoCapitalize="none" keyboardType="url" error={url && !urlOk ? 'Use an https:// URL.' : null} autoFocus />
        <Text style={t.type.label}>Events</Text>
        {WEBHOOK_EVENTS.map((e) => (
          <Checkbox key={e} label={e} checked={events.includes(e)} onChange={(v) => setEvents((cur) => (v ? [...cur, e] : cur.filter((x) => x !== e)))} />
        ))}
      </Dialog>
    </Page>
  );
}

/** The original monitor's diagnostics (open/paint timings, config warnings) inside settings. */
export function DiagnosticsSettings() {
  return <AccountScreen />;
}
