import { WALLETS } from '@wallet-monitor/core/domain/config';
import { parseThreshold } from '@wallet-monitor/core/domain/threshold';
import { usePaths } from '@wallet-monitor/core/navigation/paths';
import { fmtCompact, fmtPct, fmtUsd } from '@wallet-monitor/core/saas/format';
import { LEADERBOARD, leaderName, rankLeaders } from '@wallet-monitor/core/saas/leaderboard';
import { useWorkspace } from '@wallet-monitor/core/saas/workspace';
import { useSession } from '@wallet-monitor/core/state/SessionProvider';
import { thresholdPreview } from '@wallet-monitor/core/viewmodels/presenters';
import { type Href, useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Icon } from '../components';
import { AddressAvatar } from '../ds/Badge';
import { Button } from '../ds/Button';
import { Callout, Stepper } from '../ds/Feedback';
import { RadioCards, Switch, TextField } from '../ds/Field';
import { Logo } from '../ds/Logo';
import { useToast } from '../ds/Overlay';
import { enter } from '../motion';
import { useBreakpoint } from '../responsive';
import { makeStyles, useTheme } from '../ThemeProvider';
import { radius, space } from '../theme';

const STEPS = ['Workspace', 'Wallets', 'Alert', 'Delivery'] as const;
type Persona = 'desk' | 'trader' | 'research' | 'builder';
type PressState = { pressed: boolean; hovered?: boolean };

const ALERT_PRESETS = [
  { value: '50000', label: '$50K', description: 'Catch most position changes' },
  { value: '250000', label: '$250K', description: 'Meaningful moves only' },
  { value: '1000000', label: '$1M', description: 'Whale-size prints' },
] as const;

/**
 * First-run setup in four short steps, each one decision with a sensible default, and every
 * step skippable. It ends with real state: a watchlist, live alert rules and channels.
 */
export default function Onboarding() {
  const t = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const paths = usePaths();
  const toast = useToast();
  const session = useSession();
  const { state, ws } = useWorkspace();
  const { atLeast } = useBreakpoint();
  const [step, setStep] = useState(0);

  // Step 1
  const [name, setName] = useState(state.workspace.name);
  const [persona, setPersona] = useState<Persona>('desk');
  // Step 2: the live desk is preselected; leaderboard picks are opt-in.
  const leaders = useMemo(() => rankLeaders(LEADERBOARD.rows, 'month', 'pnl', '').slice(0, 6), []);
  const [picked, setPicked] = useState<string[]>(() => WALLETS.map((w) => w.address));
  // Step 3
  const [amount, setAmount] = useState('250000');
  const parsed = parseThreshold(amount);
  // Step 4
  const [telegram, setTelegram] = useState('');
  const [routes, setRoutes] = useState({ email: true, push: true, slack: false, telegram: false });

  const liveSelected = picked.filter((a) => WALLETS.some((w) => w.address === a));
  const nameError = name.trim().length < 2 ? 'Give your workspace a name.' : null;
  const canNext = step === 0 ? !nameError : step === 1 ? picked.length > 0 : step === 2 ? parsed.ok : true;

  const toggle = (address: string) => setPicked((cur) => (cur.includes(address) ? cur.filter((a) => a !== address) : [...cur, address]));

  const finish = () => {
    if (name.trim() !== state.workspace.name) ws.updateWorkspace({ name: name.trim() });
    if (picked.length) ws.createWatchlist('My first watchlist', 'Created during setup', picked);
    if (parsed.ok) for (const a of liveSelected) session.alerts.setRule(a, amount, true);
    if (routes.telegram && telegram.trim()) ws.connectChannel('telegram', telegram.trim());
    ws.completeOnboarding();
    toast.show({ title: 'You’re all set', body: `${picked.length} wallets followed${liveSelected.length && parsed.ok ? `, ${liveSelected.length} alert rules live` : ''}.` });
    router.replace(paths.home as Href);
  };

  const next = () => (step === STEPS.length - 1 ? finish() : setStep(step + 1));

  return (
    <View style={styles.page}>
      <View style={styles.top}>
        <Logo size={26} />
        <Button label="Skip setup" variant="ghost" size="sm" onPress={() => (ws.completeOnboarding(), router.replace(paths.home as Href))} />
      </View>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.column}>
          {atLeast('sm') ? <Stepper steps={STEPS} current={step} /> : <Text style={t.type.section}>{`STEP ${step + 1} OF ${STEPS.length} · ${STEPS[step].toUpperCase()}`}</Text>}

          {step === 0 ? (
            <View key="step-0" style={[styles.block, enter.reveal]}>
              <Heading title="Welcome to Wake" body="Let’s set up your workspace. Everything here can be changed later in Settings." />
              <TextField label="Workspace name" value={name} onChangeText={setName} error={nameError} autoFocus />
              <Text style={t.type.label}>What best describes you?</Text>
              <RadioCards<Persona>
                columns={atLeast('sm') ? 2 : 1}
                value={persona}
                onChange={setPersona}
                options={[
                  { value: 'desk', label: 'Fund or trading desk', description: 'Shared watchlists, roles, audit log', icon: 'building' },
                  { value: 'trader', label: 'Independent trader', description: 'Follow a few wallets closely', icon: 'person' },
                  { value: 'research', label: 'Researcher or analyst', description: 'Compare traders, export data', icon: 'reports' },
                  { value: 'builder', label: 'Builder', description: 'API keys and webhooks first', icon: 'code' },
                ]}
              />
            </View>
          ) : null}

          {step === 1 ? (
            <View key="step-1" style={[styles.block, enter.reveal]}>
              <Heading title="Pick wallets to follow" body="The live desk streams every fill in real time. Leaderboard traders refresh every 20 seconds." />
              <Text style={t.type.section}>LIVE DESK · STREAMING</Text>
              {WALLETS.map((w) => (
                <PickRow key={w.address} address={w.address} title={w.label} sub="Streams every fill over WebSocket" selected={picked.includes(w.address)} onPress={() => toggle(w.address)} />
              ))}
              <Text style={[t.type.section, { marginTop: space.sm }]}>TOP TRADERS · 30D PNL</Text>
              {leaders.map((l) => (
                <PickRow
                  key={l.address}
                  address={l.address}
                  title={leaderName(l)}
                  sub={`${fmtUsd(l.pnl.month, { compact: true, sign: true })} · ${fmtPct(l.roi.month, { sign: true })} ROI · ${fmtUsd(l.accountValue, { compact: true })} equity`}
                  selected={picked.includes(l.address)}
                  onPress={() => toggle(l.address)}
                />
              ))}
              <Text style={t.type.small}>{picked.length} selected · they’ll go into a watchlist called “My first watchlist”.</Text>
            </View>
          ) : null}

          {step === 2 ? (
            <View key="step-2" style={[styles.block, enter.reveal]}>
              <Heading title="Set your first alert" body={liveSelected.length ? `Get told when any of your ${liveSelected.length} live desk wallets makes a single trade at or above this size.` : 'Alerts work on live desk wallets. You didn’t pick any, so you can skip this step.'} />
              <RadioCards
                columns={atLeast('sm') ? 3 : 1}
                value={ALERT_PRESETS.some((p) => p.value === amount) ? amount : ''}
                onChange={setAmount}
                options={ALERT_PRESETS.map((p) => ({ value: p.value, label: p.label, description: p.description }))}
              />
              <TextField label="Or a custom amount (USD)" value={amount} onChangeText={setAmount} inputMode="decimal" icon="target" error={!parsed.ok ? parsed.error : null} />
              {parsed.ok ? <Callout tone="ok" title={`Alert at $${fmtCompact(Number(parsed.value))} or more`} body={thresholdPreview(parsed) ?? undefined} /> : null}
            </View>
          ) : null}

          {step === 3 ? (
            <View key="step-3" style={[styles.block, enter.reveal]}>
              <Heading title="Where should alerts reach you?" body="In-app alerts are always on. Add the places your team actually looks." />
              <View style={styles.channels}>
                <Switch value disabled onChange={() => undefined} label="In-app" description="Inbox and toasts while Wake is open" />
                <Switch value={routes.email} onChange={(v) => setRoutes({ ...routes, email: v })} label="Email" description={state.user.email} />
                <Switch value={routes.push} onChange={(v) => setRoutes({ ...routes, push: v })} label="Mobile push" description="iOS and Android apps" />
                <Switch value={routes.slack} onChange={(v) => setRoutes({ ...routes, slack: v })} label="Slack" description="Post to a channel (simulated connect)" />
                <Switch value={routes.telegram} onChange={(v) => setRoutes({ ...routes, telegram: v })} label="Telegram" description="Direct message from the Wake bot" />
                {routes.telegram ? <TextField label="Telegram username" value={telegram} onChangeText={setTelegram} placeholder="@yourhandle" autoCapitalize="none" /> : null}
              </View>
            </View>
          ) : null}

          <View style={styles.footer}>
            {step > 0 ? <Button label="Back" variant="ghost" icon="chevronLeft" onPress={() => setStep(step - 1)} /> : <View />}
            <View style={{ flexDirection: 'row', gap: space.sm }}>
              {step > 0 && step < STEPS.length - 1 ? <Button label="Skip" variant="secondary" onPress={() => setStep(step + 1)} /> : null}
              <Button label={step === STEPS.length - 1 ? 'Finish setup' : 'Continue'} iconRight={step === STEPS.length - 1 ? 'check' : 'arrowRight'} disabled={!canNext} onPress={next} />
            </View>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

function Heading({ title, body }: { title: string; body: string }) {
  const t = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <Text style={t.type.h1} accessibilityRole="header">
        {title}
      </Text>
      <Text style={[t.type.body, { color: t.palette.muted }]}>{body}</Text>
    </View>
  );
}

function PickRow({ address, title, sub, selected, onPress }: { address: string; title: string; sub: string; selected: boolean; onPress: () => void }) {
  const t = useTheme();
  const styles = useStyles();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      aria-checked={selected}
      style={({ hovered }: PressState) => [styles.pick, selected && { borderColor: t.palette.brand, backgroundColor: t.palette.accentTint }, hovered && !selected && { borderColor: t.palette.faint }]}
    >
      <AddressAvatar address={address} size={32} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={t.type.label} numberOfLines={1}>
          {title}
        </Text>
        <Text style={t.type.small} numberOfLines={1}>
          {sub}
        </Text>
      </View>
      <View style={[styles.check, selected && { backgroundColor: t.palette.brand, borderColor: t.palette.brand }]}>{selected ? <Icon name="check" size={14} color={t.palette.onBrand} /> : null}</View>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => {
  const p = t.palette;
  return {
    page: { flex: 1, backgroundColor: p.bg },
    top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.xl, height: 64, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: p.border },
    scroll: { flexGrow: 1, paddingHorizontal: space.lg, paddingVertical: space.xxl },
    column: { width: '100%', maxWidth: 640, alignSelf: 'center', gap: space.xxl },
    block: { gap: space.lg },
    channels: { gap: space.lg, padding: space.lg, borderRadius: radius.lg, backgroundColor: p.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: p.border },
    footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: space.lg, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: p.border },
    pick: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, borderRadius: radius.md, borderWidth: 1, borderColor: p.border, backgroundColor: p.surface },
    check: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: p.border, alignItems: 'center', justifyContent: 'center' },
  };
});
