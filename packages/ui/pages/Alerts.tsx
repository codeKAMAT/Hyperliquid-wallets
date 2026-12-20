import { WALLETS } from '@wallet-monitor/core/domain/config';
import type { Side } from '@wallet-monitor/core/domain/fills';
import { parseThreshold } from '@wallet-monitor/core/domain/threshold';
import { ALERT_KINDS } from '@wallet-monitor/core/saas/demo';
import { fmtCompact, shortAddr } from '@wallet-monitor/core/saas/format';
import { useWorkspace } from '@wallet-monitor/core/saas/workspace';
import { useStore } from '@wallet-monitor/core/state/hooks';
import { useSession } from '@wallet-monitor/core/state/SessionProvider';
import { THRESHOLD_PRESETS, thresholdPreview } from '@wallet-monitor/core/viewmodels/presenters';
import { useAlertsInboxViewModel } from '@wallet-monitor/core/viewmodels/useAlertsViewModel';
import { useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { SideTag } from '../components';
import { Badge } from '../ds/Badge';
import { Button } from '../ds/Button';
import { Callout, EmptyState, Stepper } from '../ds/Feedback';
import { Checkbox, RadioCards, Switch, TextField } from '../ds/Field';
import { useToast } from '../ds/Overlay';
import { Card, PageHeader, Split } from '../ds/Surface';
import { Cell, DataTable } from '../ds/Table';
import { Pills } from '../ds/Tabs';
import { confirmDestructive } from '../confirm';
import { enter } from '../motion';
import { useBreakpoint } from '../responsive';
import { useTheme } from '../ThemeProvider';
import { radius } from '../theme';
import { Page, useNav } from './Page';
import { WalletIdentity, walletName } from './parts';

type PressState = { pressed: boolean; hovered?: boolean };

/** Alerts that fired, newest first. Unread rows are marked by weight and a dot, not colour alone. */
export function AlertsInbox() {
  const t = useTheme();
  const nav = useNav();
  const { atLeast } = useBreakpoint();
  const vm = useAlertsInboxViewModel();
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [who, setWho] = useState('all');
  const rows = vm.rows.filter((r) => (filter === 'all' || !r.read) && (who === 'all' || r.address === who));
  return (
    <Page>
      <PageHeader
        eyebrow="Alerts"
        title="Inbox"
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
        <Pills size="sm" scrollable options={[{ value: 'all', label: 'Every wallet' }, ...WALLETS.map((w) => ({ value: w.address, label: w.label }))]} value={who} onChange={setWho} accessibilityLabel="Wallet filter" />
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
              style={({ hovered }: PressState) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: atLeast('sm') ? 24 : 16, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: t.palette.line, backgroundColor: hovered ? t.palette.board : r.read ? 'transparent' : t.palette.accentTint })}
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
  const { state } = useWorkspace();
  const active = WALLETS.filter((w) => alerts.rules[w.address]?.enabled).length;
  return (
    <Page>
      <PageHeader eyebrow="Alerts" title="Alert rules" description="Rules run on the live stream: any matching fill raises an alert. Changes apply immediately." actions={<Button label="New rule" icon="add" href={nav.href('/alerts/new')} />} />
      <Card title={`Live-desk rules · ${active} of ${WALLETS.length} active`} padded={false}>
        <DataTable
          rows={WALLETS.map((w) => ({ w, r: alerts.rules[w.address] }))}
          keyOf={(x) => x.w.address}
          columns={[
            { key: 'w', header: 'Wallet', flex: 1.6, render: (x) => <WalletIdentity address={x.w.address} size={28} /> },
            {
              key: 't',
              header: 'Trigger',
              flex: 1.6,
              render: (x) => {
                const r = x.r;
                if (!r) return <Cell>No rule</Cell>;
                const base = r.kind === 'flip' ? (r.threshold !== '0' ? `Flip ≥ $${Number(r.threshold).toLocaleString('en-US')}` : 'Direction flip') : `Fill ≥ $${Number(r.threshold).toLocaleString('en-US')}`;
                const qualifiers = [r.coin, r.side === 'B' ? 'Buys' : r.side === 'A' ? 'Sells' : null].filter(Boolean).join(' · ');
                return <Cell mono strong>{qualifiers ? `${base} (${qualifiers})` : base}</Cell>;
              },
            },
            { key: 's', header: 'Status', hideBelow: 'sm', render: (x) => (x.r ? <Badge label={x.r.enabled ? 'Active' : 'Paused'} tone={x.r.enabled ? 'up' : 'neutral'} dot /> : <Badge label="Off" />) },
            {
              key: 'on',
              header: 'On',
              width: 60,
              interactive: true,
              render: (x) =>
                x.r ? (
                  <Switch
                    value={x.r.enabled}
                    accessibilityLabel={`Toggle alert for ${walletName(x.w.address, state.walletAliases)}`}
                    onChange={(v) => {
                      session.alerts.setRule(x.w.address, x.r!.threshold, v, { kind: x.r!.kind, coin: x.r!.coin, side: x.r!.side });
                      toast.show({ title: v ? `Resumed ${walletName(x.w.address, state.walletAliases)}` : `Paused ${walletName(x.w.address, state.walletAliases)}` });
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
  const params = useLocalSearchParams<{ coin?: string; wallet?: string }>();
  const initialCoin = typeof params.coin === 'string' ? decodeURIComponent(params.coin).toUpperCase().slice(0, 20) : '';
  const initialWallet = typeof params.wallet === 'string' && WALLETS.some((w) => w.address === params.wallet?.toLowerCase()) ? [params.wallet.toLowerCase()] : WALLETS.slice(0, 2).map((w) => w.address);

  const [step, setStep] = useState(0);
  const [kind, setKind] = useState<'trade-size' | 'flip'>('trade-size');
  const [wallets, setWallets] = useState<string[]>(initialWallet);
  const [amount, setAmount] = useState('100,000');
  const [coin, setCoin] = useState(initialCoin);
  const [side, setSide] = useState<'all' | Side>('all');
  const [touched, setTouched] = useState(false);
  const [channels, setChannels] = useState<string[]>(['inapp', ...Object.values(state.channels).filter((c) => c.connected && c.id !== 'inapp').slice(0, 2).map((c) => c.id)]);
  const parsed = parseThreshold(amount);
  const isFlip = kind === 'flip';
  const flipAnySize = isFlip && (amount.trim() === '' || amount.trim() === '0');
  const thresholdOk = flipAnySize || parsed.ok;
  const preview = thresholdPreview(parsed);
  const allChannels = state.channels;
  const connected = Object.values(allChannels).filter((c) => c.connected);

  const summary = useMemo(() => {
    const names = WALLETS.filter((w) => wallets.includes(w.address)).map((w) => walletName(w.address, state.walletAliases));
    const who = names.length === 0 ? 'no wallets yet' : names.length <= 2 ? names.join(' and ') : `${names.slice(0, 2).join(', ')} and ${names.length - 2} more`;
    const via = channels.map((c) => allChannels[c as keyof typeof allChannels]?.name ?? c).join(', ');
    const coinText = coin.trim() ? ` ${coin.trim().toUpperCase()}` : '';
    const sideText = side === 'B' ? ' buy' : side === 'A' ? ' sell' : '';
    const action = isFlip
      ? `flip position direction${coinText ? ` in${coinText}` : ''}${parsed.ok ? ` (≥ $${fmtCompact(Number(parsed.value))})` : ''}`
      : `make${names.length === 1 ? 's' : ''} a single${coinText}${sideText} trade worth ${parsed.ok ? `$${fmtCompact(Number(parsed.value))}` : '…'} or more`;
    return `When ${who} ${action}, notify ${via || 'nobody'}.`;
  }, [wallets, channels, parsed, allChannels, coin, side, isFlip, state.walletAliases]);

  const canNext = step === 1 ? wallets.length > 0 : step === 2 ? thresholdOk : step === 3 ? channels.length > 0 : true;
  const save = () => {
    if (!thresholdOk) return setStep(2);
    let ok = 0;
    const filter = {
      kind,
      coin: coin.trim() || undefined,
      side: side === 'all' ? undefined : side,
    };
    for (const a of wallets) if (session.alerts.setRule(a, flipAnySize ? '0' : amount, true, filter).ok) ok++;
    toast.show({ title: `Rule saved for ${ok} wallet${ok === 1 ? '' : 's'}`, body: summary });
    nav.replace('/alerts/rules');
  };

  return (
    <Page width={960}>
      <PageHeader eyebrow="Alerts" title="New alert rule" description="Rules apply to live-desk wallets and fire within a second of the trade." />
      <Stepper steps={STEPS} current={step} />
      <Split ratio={[3, 2]}>
        <Card>
          <View key={step} style={[{ gap: 16 }, enter.reveal]}>
            {step === 0 ? (
              <RadioCards<'trade-size' | 'flip'>
                accessibilityLabel="Trigger"
                value={kind}
                onChange={setKind}
                options={ALERT_KINDS.map((k) => ({ value: k.id as 'trade-size' | 'flip', label: k.name, description: k.description, disabled: !k.live, badge: k.live ? 'Live' : 'Soon' }))}
              />
            ) : null}
            {step === 1 ? (
              <View style={{ gap: 10 }}>
                <Text style={t.type.title}>Which wallets?</Text>
                {WALLETS.map((w) => (
                  <Checkbox
                    key={w.address}
                    label={walletName(w.address, state.walletAliases)}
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
              <View style={{ gap: 14 }}>
                <View style={{ gap: 8 }}>
                  <Text style={t.type.label}>Market scope</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                    <Button label="All markets" size="sm" variant={!coin.trim() ? 'primary' : 'secondary'} onPress={() => setCoin('')} />
                    {['BTC', 'ETH', 'SOL', 'HYPE'].map((c) => (
                      <Button key={c} label={c} size="sm" variant={coin.trim().toUpperCase() === c ? 'primary' : 'secondary'} onPress={() => setCoin(c)} />
                    ))}
                  </View>
                  <TextField label="Or specific market ticker" value={coin} onChangeText={setCoin} placeholder="Leave blank for all markets (e.g. BTC)" autoCapitalize="characters" maxLength={20} />
                </View>
                {!isFlip ? (
                  <View style={{ gap: 8 }}>
                    <Text style={t.type.label}>Side</Text>
                    <Pills
                      size="sm"
                      value={side}
                      onChange={setSide}
                      options={[
                        { value: 'all', label: 'Any side' },
                        { value: 'B', label: 'Buys only' },
                        { value: 'A', label: 'Sells only' },
                      ]}
                      accessibilityLabel="Side filter"
                    />
                  </View>
                ) : null}
                <TextField
                  label="Minimum trade size (USD)"
                  value={amount}
                  onChangeText={setAmount}
                  onBlur={() => setTouched(true)}
                  keyboardType="decimal-pad"
                  mono
                  icon="target"
                  error={touched && !thresholdOk && !parsed.ok ? parsed.error : null}
                  hint={isFlip ? 'Optional for direction flips — set 0 to alert on any flip.' : 'Notional = size × price of one fill.'}
                  autoFocus
                />
                <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                  {isFlip ? <Button label="Any size ($0)" size="sm" variant={amount === '0' ? 'primary' : 'secondary'} onPress={() => setAmount('0')} /> : null}
                  {THRESHOLD_PRESETS.map((p) => (
                    <Button key={p} label={`$${p}`} size="sm" variant={amount === p ? 'primary' : 'secondary'} onPress={() => setAmount(p)} />
                  ))}
                </View>
                {preview ? <Callout tone="ok" title="Looks good" body={preview} /> : flipAnySize ? <Callout tone="ok" title="Looks good" body="Fires whenever a live fill reverses a net position (Long > Short or Short > Long)." /> : null}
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
              <Button label={step === 0 ? 'Cancel' : 'Back'} variant="ghost" flush="start" onPress={() => (step === 0 ? nav.back('/alerts/rules') : setStep(step - 1))} />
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
