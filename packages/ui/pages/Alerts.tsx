import { WALLETS } from '@wallet-monitor/core/domain/config';
import { parseThreshold } from '@wallet-monitor/core/domain/threshold';
import { ALERT_KINDS } from '@wallet-monitor/core/saas/demo';
import { fmtCompact, shortAddr } from '@wallet-monitor/core/saas/format';
import { useWorkspace } from '@wallet-monitor/core/saas/workspace';
import { useStore } from '@wallet-monitor/core/state/hooks';
import { useSession } from '@wallet-monitor/core/state/SessionProvider';
import { THRESHOLD_PRESETS, thresholdPreview } from '@wallet-monitor/core/viewmodels/presenters';
import { useAlertsInboxViewModel } from '@wallet-monitor/core/viewmodels/useAlertsViewModel';
import React, { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { SideTag } from '../components';
import { Badge } from '../ds/Badge';
import { Button } from '../ds/Button';
import { Callout, EmptyState, Stepper } from '../ds/Feedback';
import { Checkbox, RadioCards, Switch, TextField } from '../ds/Field';
import { useToast } from '../ds/Overlay';
import { Card, PageHeader } from '../ds/Surface';
import { Cell, DataTable } from '../ds/Table';
import { Pills } from '../ds/Tabs';
import { confirmDestructive } from '../confirm';
import { useTheme } from '../ThemeProvider';
import { radius } from '../theme';
import { Split } from './Dashboard';
import { Page, useNav } from './Page';
import { WalletIdentity } from './parts';

type PressState = { pressed: boolean; hovered?: boolean };

/** Alerts that fired, newest first. Unread rows are marked by weight and a dot, not colour alone. */
export function AlertsInbox() {
  const t = useTheme();
  const nav = useNav();
  const vm = useAlertsInboxViewModel();
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [who, setWho] = useState('all');
  const rows = vm.rows.filter((r) => (filter === 'all' || !r.read) && (who === 'all' || r.address === who));
  return (
    <Page>
      <PageHeader
        title="Alerts"
        description="Large trades that matched your rules while the app was open. Each alert links to the wallet’s live tape."
        actions={
          <>
            <Button label="Mark all read" variant="secondary" icon="check" disabled={vm.unread === 0} onPress={vm.markAllRead} />
            <Button
              label="Clear"
              variant="ghost"
              icon="trash"
              disabled={vm.rows.length === 0}
              onPress={() => void confirmDestructive({ title: 'Clear all alerts?', message: 'This removes every alert from the inbox. Rules stay as they are.', confirmLabel: 'Clear' }).then((ok) => ok && vm.clear())}
            />
            <Button label="Rules" icon="rules" href={nav.href('/alerts/rules')} />
          </>
        }
      />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Pills
          size="sm"
          options={[
            { value: 'all', label: `All · ${vm.rows.length}` },
            { value: 'unread', label: `Unread · ${vm.unread}` },
          ]}
          value={filter}
          onChange={setFilter}
        />
        <Pills size="sm" options={[{ value: 'all', label: 'Every wallet' }, ...WALLETS.map((w) => ({ value: w.address, label: w.label }))]} value={who} onChange={setWho} />
      </View>
      <Card padded={false}>
        {rows.length === 0 ? (
          <EmptyState
            icon="bell"
            title={vm.rows.length ? 'Nothing matches this filter' : 'No alerts yet'}
            body={vm.rows.length ? 'Switch to All to see every alert.' : 'Set a size threshold on a live wallet and you’ll be notified here, in-app and on your connected channels.'}
            action={vm.rows.length ? undefined : { label: 'Create a rule', href: nav.href('/alerts/new') }}
          />
        ) : (
          rows.map((r) => (
            <Pressable
              key={r.id}
              onPress={() => vm.open(r)}
              accessibilityRole="link"
              accessibilityLabel={r.accessibilityLabel}
              style={({ hovered }: PressState) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 24, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: t.palette.line, backgroundColor: hovered ? t.palette.board : r.read ? 'transparent' : t.palette.accentTint })}
            >
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: r.read ? 'transparent' : t.palette.brand }} />
              <SideTag side={r.side} />
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <Text style={[t.type.label, { color: t.palette.fg, fontWeight: r.read ? '500' : '700' }]} numberOfLines={1}>
                  {r.title}
                </Text>
                <Text style={t.type.small} numberOfLines={1}>
                  {r.detail} · {r.matched}
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={t.type.figure}>{r.amount}</Text>
                <Text style={t.type.figureMeta}>{r.ago}</Text>
              </View>
            </Pressable>
          ))
        )}
      </Card>
    </Page>
  );
}

/** Every live wallet's rule in one place, with quick pause/resume. */
export function AlertRules() {
  const t = useTheme();
  const nav = useNav();
  const toast = useToast();
  const session = useSession();
  const alerts = useStore(session.alerts.state);
  const active = WALLETS.filter((w) => alerts.rules[w.address]?.enabled).length;
  return (
    <Page>
      <PageHeader title="Alert rules" description="Rules run on the live stream: any single fill at or above the threshold raises an alert. Changes apply immediately." actions={<Button label="New rule" icon="add" href={nav.href('/alerts/new')} />} />
      <Card title={`Large-trade rules · ${active} of ${WALLETS.length} active`} padded={false}>
        <DataTable
          rows={WALLETS.map((w) => ({ w, r: alerts.rules[w.address] }))}
          keyOf={(x) => x.w.address}
          columns={[
            { key: 'w', header: 'Wallet', flex: 1.6, render: (x) => <WalletIdentity address={x.w.address} name={x.w.label} size={28} /> },
            { key: 't', header: 'Trigger', flex: 1.4, render: (x) => <Cell mono strong={!!x.r}>{x.r ? `Fill ≥ $${Number(x.r.threshold).toLocaleString('en-US')}` : 'No rule'}</Cell> },
            { key: 's', header: 'Status', hideBelow: 'sm', render: (x) => (x.r ? <Badge label={x.r.enabled ? 'Active' : 'Paused'} tone={x.r.enabled ? 'up' : 'neutral'} dot /> : <Badge label="Off" />) },
            {
              key: 'on',
              header: 'On',
              width: 60,
              render: (x) =>
                x.r ? (
                  <Switch
                    value={x.r.enabled}
                    onChange={(v) => {
                      session.alerts.setRule(x.w.address, x.r!.threshold, v);
                      toast.show({ title: v ? `Resumed ${x.w.label}` : `Paused ${x.w.label}` });
                    }}
                  />
                ) : null,
            },
            { key: 'e', header: '', width: 84, align: 'right', interactive: true, render: (x) => <Button label={x.r ? 'Edit' : 'Set up'} size="sm" variant="secondary" href={nav.href(`/wallets/${x.w.address}/alert`)} /> },
          ]}
        />
      </Card>
      <Card title="More rule types" subtitle="On the roadmap. They need server-side evaluation, so they’re not in this static demo.">
        <View style={{ gap: 10 }}>
          {ALERT_KINDS.filter((k) => !k.live).map((k) => (
            <View key={k.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.md, backgroundColor: t.palette.board }}>
              <View style={{ flex: 1 }}>
                <Text style={[t.type.label, { color: t.palette.fg }]}>{k.name}</Text>
                <Text style={t.type.small}>{k.description}</Text>
              </View>
              <Badge label="Soon" tone="violet" />
            </View>
          ))}
        </View>
      </Card>
    </Page>
  );
}

const STEPS = ['Trigger', 'Wallets', 'Threshold', 'Delivery'];

/**
 * Rule builder: four short steps with a plain-language summary that updates as you go, so the
 * consequence of every choice is visible before saving (error prevention, feedback).
 */
export function AlertBuilder() {
  const t = useTheme();
  const nav = useNav();
  const toast = useToast();
  const session = useSession();
  const { state } = useWorkspace();
  const [step, setStep] = useState(0);
  const [kind, setKind] = useState<string>('trade-size');
  const [wallets, setWallets] = useState<string[]>(WALLETS.slice(0, 2).map((w) => w.address));
  const [amount, setAmount] = useState('100,000');
  const [touched, setTouched] = useState(false);
  const [channels, setChannels] = useState<string[]>(['inapp', ...Object.values(state.channels).filter((c) => c.connected && c.id !== 'inapp').slice(0, 2).map((c) => c.id)]);
  const parsed = parseThreshold(amount);
  const preview = thresholdPreview(parsed);
  const allChannels = state.channels;
  const connected = Object.values(allChannels).filter((c) => c.connected);

  const summary = useMemo(() => {
    const names = WALLETS.filter((w) => wallets.includes(w.address)).map((w) => w.label);
    const who = names.length === 0 ? 'no wallets yet' : names.length <= 2 ? names.join(' and ') : `${names.slice(0, 2).join(', ')} and ${names.length - 2} more`;
    const via = channels.map((c) => allChannels[c as keyof typeof allChannels]?.name ?? c).join(', ');
    return `When ${who} make${names.length === 1 ? 's' : ''} a single trade worth ${parsed.ok ? `$${fmtCompact(Number(parsed.value))}` : '…'} or more, notify ${via || 'nobody'}.`;
  }, [wallets, channels, parsed, allChannels]);

  const canNext = step === 1 ? wallets.length > 0 : step === 2 ? parsed.ok : step === 3 ? channels.length > 0 : true;
  const save = () => {
    if (!parsed.ok) return setStep(2);
    let ok = 0;
    for (const a of wallets) if (session.alerts.setRule(a, amount, true).ok) ok++;
    toast.show({ title: `Rule saved for ${ok} wallet${ok === 1 ? '' : 's'}`, body: summary });
    nav.replace('/alerts/rules');
  };

  return (
    <Page width={960}>
      <PageHeader eyebrow="Alerts" title="New alert rule" description="Rules apply to live-desk wallets and fire within a second of the trade." />
      <Stepper steps={STEPS} current={step} />
      <Split ratio={[3, 2]}>
        <Card>
          <View style={{ gap: 16 }}>
            {step === 0 ? (
              <RadioCards
                accessibilityLabel="Trigger"
                value={kind}
                onChange={setKind}
                options={ALERT_KINDS.map((k) => ({ value: k.id, label: k.name, description: k.description, disabled: !k.live, badge: k.live ? 'Live' : 'Soon' }))}
              />
            ) : null}
            {step === 1 ? (
              <View style={{ gap: 10 }}>
                <Text style={t.type.title}>Which wallets?</Text>
                {WALLETS.map((w) => (
                  <Checkbox
                    key={w.address}
                    label={w.label}
                    description={`${shortAddr(w.address)}${session.alerts.state.get().rules[w.address] ? ' · replaces its current rule' : ''}`}
                    checked={wallets.includes(w.address)}
                    onChange={(v) => setWallets((cur) => (v ? [...cur, w.address] : cur.filter((x) => x !== w.address)))}
                  />
                ))}
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Button label="Select all" size="sm" variant="ghost" onPress={() => setWallets(WALLETS.map((w) => w.address))} />
                  <Button label="Clear" size="sm" variant="ghost" onPress={() => setWallets([])} />
                </View>
              </View>
            ) : null}
            {step === 2 ? (
              <View style={{ gap: 12 }}>
                <TextField
                  label="Minimum trade size (USD)"
                  value={amount}
                  onChangeText={setAmount}
                  onBlur={() => setTouched(true)}
                  keyboardType="decimal-pad"
                  mono
                  icon="target"
                  error={touched && !parsed.ok ? parsed.error : null}
                  hint="Notional = size × price of one fill."
                  autoFocus
                />
                <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                  {THRESHOLD_PRESETS.map((p) => (
                    <Button key={p} label={`$${p}`} size="sm" variant={amount === p ? 'primary' : 'secondary'} onPress={() => setAmount(p)} />
                  ))}
                </View>
                {preview ? <Callout tone="ok" title="Looks good" body={preview} /> : null}
              </View>
            ) : null}
            {step === 3 ? (
              <View style={{ gap: 10 }}>
                <Text style={t.type.title}>Where should alerts go?</Text>
                {connected.map((c) => (
                  <Checkbox key={c.id} label={c.name} description={c.target} checked={channels.includes(c.id)} onChange={(v) => setChannels((cur) => (v ? [...cur, c.id] : cur.filter((x) => x !== c.id)))} />
                ))}
                <Button label="Connect another channel" variant="ghost" size="sm" icon="plug" href={nav.href('/settings/notifications')} />
              </View>
            ) : null}
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 }}>
              <Button label={step === 0 ? 'Cancel' : 'Back'} variant="ghost" onPress={() => (step === 0 ? nav.back('/alerts/rules') : setStep(step - 1))} />
              {step < STEPS.length - 1 ? <Button label="Continue" iconRight="arrowRight" disabled={!canNext} onPress={() => (setTouched(true), canNext && setStep(step + 1))} /> : <Button label="Create rule" icon="check" disabled={!canNext} onPress={save} />}
            </View>
          </View>
        </Card>
        <Card title="Summary">
          <View style={{ gap: 12 }}>
            <Text style={[t.type.body, { color: t.palette.fg2 }]}>{summary}</Text>
            <Callout tone="idle" title="How alerts fire" body="Only fills that arrive live while Wake is open count, so you never get a flood of old trades after reconnecting." />
          </View>
        </Card>
      </Split>
    </Page>
  );
}
