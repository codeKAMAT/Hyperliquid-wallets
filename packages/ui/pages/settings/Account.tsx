import type { ChannelId } from '@wallet-monitor/core/saas/demo';
import { NOTIFY_EVENTS } from '@wallet-monitor/core/saas/demo';
import { useWorkspace } from '@wallet-monitor/core/saas/workspace';
import { useNow } from '@wallet-monitor/core/state/hooks';
import { formatAgo } from '@wallet-monitor/core/shared/format';
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';
import { Icon, type IconName } from '../../components';
import { Avatar, Badge } from '../../ds/Badge';
import { Button } from '../../ds/Button';
import { Callout } from '../../ds/Feedback';
import { Checkbox, CodeInput, RadioCards, Select, Switch, TextField } from '../../ds/Field';
import { Dialog, useToast } from '../../ds/Overlay';
import { Card, FormSection, PageHeader } from '../../ds/Surface';
import { Cell, DataTable } from '../../ds/Table';
import { confirmDestructive } from '../../confirm';
import { useBreakpoint } from '../../responsive';
import { useAppearance, useTheme } from '../../ThemeProvider';
import { radius } from '../../theme';
import { Page } from '../Page';

const TIMEZONES = ['Asia/Kolkata', 'Asia/Singapore', 'Asia/Tokyo', 'Europe/London', 'Europe/Berlin', 'America/New_York', 'America/Los_Angeles', 'UTC'].map((z) => ({ value: z, label: z.replace('_', ' ') }));
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Shared footer for forms: Save only when something changed, Discard to undo. */
function SaveBar({ dirty, onSave, onReset, disabled }: { dirty: boolean; onSave: () => void; onReset: () => void; disabled?: boolean }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 8, paddingTop: 8 }}>
      {dirty ? <Text style={[t.type.small, { marginRight: 'auto' }]}>Unsaved changes</Text> : null}
      <Button label="Discard" variant="ghost" disabled={!dirty} onPress={onReset} />
      <Button label="Save changes" disabled={!dirty || disabled} onPress={onSave} />
    </View>
  );
}

export function ProfileSettings() {
  const t = useTheme();
  const toast = useToast();
  const { state, ws } = useWorkspace();
  const u = state.user;
  const [name, setName] = useState(u.name);
  const [email, setEmail] = useState(u.email);
  const [title, setTitle] = useState(u.title);
  const [tz, setTz] = useState(u.timezone);
  const [touched, setTouched] = useState(false);
  const nameErr = touched && name.trim().length < 2 ? 'Enter your full name.' : null;
  const emailErr = touched && !EMAIL_RE.test(email.trim()) ? 'Enter a valid email, like you@company.com.' : null;
  const dirty = name !== u.name || email !== u.email || title !== u.title || tz !== u.timezone;
  const reset = () => (setName(u.name), setEmail(u.email), setTitle(u.title), setTz(u.timezone), setTouched(false));
  return (
    <Page width={980}>
      <PageHeader eyebrow="Settings" title="Profile" description="How you appear to teammates in notes, the audit log and invites." />
      <Card>
        <FormSection title="Photo" description="Initials are used until you upload one." first>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
            <Avatar name={name || '?'} size={64} />
            <Button label="Upload photo" variant="secondary" icon="upload" style={{ alignSelf: 'center' }} onPress={() => toast.show({ title: 'Uploads are disabled in the demo', tone: 'idle' })} />
          </View>
        </FormSection>
        <FormSection title="Personal details">
          <TextField label="Full name" value={name} onChangeText={setName} onBlur={() => setTouched(true)} error={nameErr} autoComplete="name" />
          <TextField
            label="Email"
            value={email}
            onChangeText={setEmail}
            onBlur={() => setTouched(true)}
            error={emailErr}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            hint={email !== u.email ? 'We’ll send a link to confirm the new address.' : u.emailVerified ? undefined : 'Not verified yet'}
            suffix={u.emailVerified && email === u.email ? <Badge label="Verified" tone="up" icon="check" /> : null}
          />
          <TextField label="Job title" value={title} onChangeText={setTitle} optional />
        </FormSection>
        <FormSection title="Region" description="Times in tables, charts and reports use this zone." last>
          <Select label="Time zone" value={tz} onChange={setTz} options={TIMEZONES} />
          <SaveBar
            dirty={dirty}
            disabled={!!nameErr || !!emailErr}
            onReset={reset}
            onSave={() => {
              setTouched(true);
              if (name.trim().length < 2 || !EMAIL_RE.test(email.trim())) return;
              ws.updateProfile({ name: name.trim(), email: email.trim(), title: title.trim(), timezone: tz, emailVerified: email === u.email ? u.emailVerified : false });
              toast.show({ title: 'Profile saved', body: email !== u.email ? `Confirmation sent to ${email.trim()}` : undefined });
            }}
          />
        </FormSection>
      </Card>
      <Text style={t.type.small}>Signed in as {u.email}</Text>
    </Page>
  );
}

export function passwordStrength(pw: string): { score: 0 | 1 | 2 | 3 | 4; label: string } {
  let s = 0;
  if (pw.length >= 10) s++;
  if (pw.length >= 14) s++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) s++;
  if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) s++;
  const score = Math.min(4, s) as 0 | 1 | 2 | 3 | 4;
  return { score, label: ['Too short', 'Weak', 'Fair', 'Good', 'Strong'][score] };
}

export function StrengthMeter({ password }: { password: string }) {
  const t = useTheme();
  const { score, label } = passwordStrength(password);
  const color = score <= 1 ? t.palette.down : score === 2 ? t.palette.gold : t.palette.up;
  if (!password) return null;
  return (
    <View style={{ gap: 6 }} accessible role="group" accessibilityLabel={`Password strength: ${label}`}>
      <View style={{ flexDirection: 'row', gap: 4 }}>
        {[1, 2, 3, 4].map((i) => (
          <View key={i} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i <= score ? color : t.palette.board }} />
        ))}
      </View>
      <Text style={t.type.small}>{label} · use 10+ characters with a mix of cases, numbers and symbols.</Text>
    </View>
  );
}

/** Deterministic QR-like pattern (illustrative; the demo has no real TOTP secret). */
function FakeQr({ size = 148 }: { size?: number }) {
  const t = useTheme();
  const n = 21;
  const cell = size / n;
  const cells: React.ReactNode[] = [];
  let seed = 7;
  const finder = (x: number, y: number) => (x < 7 && y < 7) || (x >= n - 7 && y < 7) || (x < 7 && y >= n - 7);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      let on = seed % 3 === 0;
      if (finder(x, y)) {
        const lx = x < 7 ? x : x - (n - 7);
        const ly = y < 7 ? y : y - (n - 7);
        on = lx === 0 || ly === 0 || lx === 6 || ly === 6 || (lx >= 2 && lx <= 4 && ly >= 2 && ly <= 4);
      }
      if (on) cells.push(<Rect key={`${x}-${y}`} x={x * cell} y={y * cell} width={cell} height={cell} fill="#1d1916" />);
    }
  return (
    <View style={{ padding: 10, backgroundColor: '#ffffff', borderRadius: radius.md, alignSelf: 'flex-start', borderWidth: 1, borderColor: t.palette.border }} accessibilityLabel="QR code for your authenticator app">
      <Svg width={size} height={size}>{cells}</Svg>
    </View>
  );
}

export function SecuritySettings() {
  const t = useTheme();
  const toast = useToast();
  const now = useNow();
  const { state, ws } = useWorkspace();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [touched, setTouched] = useState(false);
  const [twoFa, setTwoFa] = useState<'closed' | 'scan' | 'codes'>('closed');
  const [code, setCode] = useState('');
  const strong = passwordStrength(next).score >= 3;
  const pwErr = touched && next && !strong ? 'Choose a stronger password (aim for “Good” or better).' : touched && next && next === current ? 'The new password must be different.' : null;
  const codes = ['7KQ2-M9XD', 'B4TR-82LP', 'ZC1N-6WQE', 'H8VY-3JRA', 'P5GS-0KFT', 'L2MB-WX7Q', 'R9DE-5HUC', 'N6FA-T4YZ'];

  return (
    <Page width={980}>
      <PageHeader eyebrow="Settings" title="Security" description="Password, two-factor authentication and the devices signed in to your account." />
      <Card>
        <FormSection title="Password" description="At least 10 characters. You’ll stay signed in on this device." first>
          <TextField label="Current password" value={current} onChangeText={setCurrent} secure autoComplete="current-password" />
          <TextField label="New password" value={next} onChangeText={setNext} onBlur={() => setTouched(true)} secure autoComplete="new-password" error={pwErr} />
          <StrengthMeter password={next} />
          <View style={{ alignItems: 'flex-end' }}>
            <Button
              label="Update password"
              disabled={!current || !next || !strong || next === current}
              onPress={() => {
                setCurrent('');
                setNext('');
                setTouched(false);
                toast.show({ title: 'Password updated', body: 'Other sessions stay signed in. Revoke them below if needed.' });
              }}
            />
          </View>
        </FormSection>
        <FormSection title="Two-factor authentication" description="A 6-digit code from an authenticator app at every sign-in.">
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <Badge label={state.security.twoFactor ? 'Enabled' : 'Off'} tone={state.security.twoFactor ? 'up' : 'warn'} dot />
            <Text style={[t.type.meta, { flex: 1 }]}>{state.security.twoFactor ? 'Authenticator app · added just now' : 'Your account is protected by a password only.'}</Text>
            {state.security.twoFactor ? (
              <Button
                label="Turn off"
                variant="secondary"
                onPress={() => void confirmDestructive({ title: 'Turn off two-factor?', message: 'Anyone with your password could sign in.', confirmLabel: 'Turn off' }).then((ok) => ok && (ws.setTwoFactor(false), toast.show({ title: 'Two-factor turned off', tone: 'bad' })))}
              />
            ) : (
              <Button label="Set up" icon="shield" onPress={() => setTwoFa('scan')} />
            )}
          </View>
          {!state.security.twoFactor ? <Callout tone="warn" title="Recommended for every account with API keys" body="Admins can require 2FA for the whole workspace on the Team page." /> : null}
        </FormSection>
        <FormSection title="Passkeys" description="Sign in with Face ID, Touch ID or a security key instead of a password.">
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <Icon name="fingerprint" size={22} color={t.palette.muted} />
            <Text style={[t.type.meta, { flex: 1, minWidth: 120 }]}>No passkeys yet.</Text>
            <Button label="Add passkey" variant="secondary" onPress={() => toast.show({ title: 'Passkeys need a real backend', body: 'WebAuthn registration is disabled in this static demo.', tone: 'idle' })} />
          </View>
        </FormSection>
        <FormSection title="Sessions" description="Devices currently signed in. Revoking signs that device out at its next request." last>
          <DataTable
            rows={state.sessions}
            keyOf={(s) => s.id}
            columns={[
              {
                key: 'd',
                header: 'Device',
                flex: 1.6,
                render: (s) => (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 0 }}>
                    <Icon name={(/iPhone|Pixel/.test(s.device) ? 'phone' : 'desktop') as IconName} size={18} color={t.palette.muted} />
                    <View style={{ minWidth: 0, flexShrink: 1 }}>
                      <Cell strong>{s.device}</Cell>
                      <Text style={t.type.small} numberOfLines={1}>{s.client}</Text>
                    </View>
                  </View>
                ),
              },
              { key: 'l', header: 'Location', hideBelow: 'md', render: (s) => <Cell muted>{`${s.location} · ${s.ip}`}</Cell> },
              { key: 'a', header: 'Active', render: (s) => (s.current ? <Badge label="This device" tone="up" dot /> : <Cell mono muted>{formatAgo(s.lastActive, now)}</Cell>) },
              { key: 'x', header: '', width: 78, align: 'right', render: (s) => (s.current ? null : <Button label="Revoke" size="sm" variant="ghost" onPress={() => (ws.revokeSession(s.id), toast.show({ title: `Signed out ${s.device}` }))} />) },
            ]}
          />
          <View style={{ alignItems: 'flex-end' }}>
            <Button label="Sign out all other sessions" variant="secondary" disabled={state.sessions.length <= 1} onPress={() => (ws.revokeOtherSessions(), toast.show({ title: 'Other sessions signed out' }))} />
          </View>
        </FormSection>
      </Card>

      <Dialog
        open={twoFa !== 'closed'}
        onClose={() => (setTwoFa('closed'), setCode(''))}
        title={twoFa === 'codes' ? 'Save your recovery codes' : 'Set up two-factor authentication'}
        description={twoFa === 'codes' ? 'Each code works once if you lose your phone. Store them somewhere safe — we can’t show them again.' : 'Scan with 1Password, Authy or Google Authenticator, then enter the 6-digit code. (Demo: any 6 digits work.)'}
        dismissable={twoFa !== 'codes'}
        footer={
          twoFa === 'codes' ? (
            <Button label="I’ve saved them" onPress={() => (setTwoFa('closed'), toast.show({ title: 'Two-factor is on' }))} />
          ) : (
            <>
              <Button label="Cancel" variant="ghost" onPress={() => setTwoFa('closed')} />
              <Button label="Verify & enable" disabled={code.length !== 6} onPress={() => (ws.setTwoFactor(true), setCode(''), setTwoFa('codes'))} />
            </>
          )
        }
      >
        {twoFa === 'codes' ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {codes.map((c) => (
              <Text key={c} style={[t.type.code, { width: '47%', padding: 10, borderRadius: radius.sm, backgroundColor: t.palette.board, textAlign: 'center' }]} selectable>
                {c}
              </Text>
            ))}
          </View>
        ) : (
          <View style={{ gap: 16 }}>
            <FakeQr />
            <Text style={t.type.small}>
              Can’t scan? Enter this key: <Text style={t.type.code}>JBSW Y3DP EHPK 3PXP</Text>
            </Text>
            <CodeInput value={code} onChange={setCode} />
          </View>
        )}
      </Dialog>
    </Page>
  );
}

export function NotificationSettings() {
  const t = useTheme();
  const toast = useToast();
  const { state, ws } = useWorkspace();
  const { atLeast } = useBreakpoint();
  const [connecting, setConnecting] = useState<ChannelId | null>(null);
  const [target, setTarget] = useState('');
  const channels = Object.values(state.channels);
  const routable = channels.filter((c) => c.connected);
  const placeholder: Partial<Record<ChannelId, string>> = { telegram: '@your_handle or group id', discord: 'https://discord.com/api/webhooks/…', slack: '#channel', email: 'you@company.com' };
  return (
    <Page width={1040}>
      <PageHeader eyebrow="Settings" title="Notifications" description="Connect channels once, then choose which events reach which channel." />
      <Card title="Channels">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
          {channels.map((c) => (
            <View key={c.id} style={{ flexBasis: atLeast('md') ? '31%' : '100%', flexGrow: 1, padding: 14, gap: 8, borderRadius: radius.md, borderWidth: 1, borderColor: c.connected ? t.palette.border : t.palette.line, backgroundColor: c.connected ? t.palette.surface : t.palette.board }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Text style={t.type.title}>{c.name}</Text>
                <Badge label={c.connected ? 'Connected' : 'Not connected'} tone={c.connected ? 'up' : 'neutral'} dot />
              </View>
              <Text style={t.type.small} numberOfLines={1}>
                {c.connected ? c.target : 'Connect to route alerts here.'}
              </Text>
              {c.id === 'inapp' ? null : c.connected ? (
                <Button label="Disconnect" size="sm" variant="ghost" flush="start" onPress={() => (ws.disconnectChannel(c.id), toast.show({ title: `${c.name} disconnected` }))} />
              ) : (
                <Button label="Connect" size="sm" variant="secondary" onPress={() => (setConnecting(c.id), setTarget(''))} />
              )}
            </View>
          ))}
        </View>
      </Card>
      <Card title="Routing" subtitle="Tick where each kind of event should go. Security emails can’t be turned off." padded={false}>
        <View style={{ flexDirection: 'row', paddingHorizontal: atLeast('sm') ? 24 : 16, paddingVertical: 10, backgroundColor: t.palette.board }}>
          <Text style={[t.type.section, { flex: 2 }]}>Event</Text>
          {routable.map((c) => (
            <Text key={c.id} style={[t.type.section, { flex: 1, textAlign: 'center' }]} numberOfLines={1}>
              {c.name}
            </Text>
          ))}
        </View>
        {NOTIFY_EVENTS.map((e) => (
          <View key={e.id} style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: atLeast('sm') ? 24 : 16, paddingVertical: 12, borderTopWidth: 1, borderTopColor: t.palette.line }}>
            <View style={{ flex: 2, minWidth: 0, gap: 2, paddingRight: 12 }}>
              <Text style={[t.type.label, { color: t.palette.fg }]}>{e.label}</Text>
              {atLeast('md') ? <Text style={t.type.small}>{e.hint}</Text> : null}
            </View>
            {routable.map((c) => {
              const on = state.prefs.routing[e.id].includes(c.id);
              const locked = e.id === 'security' && c.id === 'email';
              return (
                <View key={c.id} style={{ flex: 1, alignItems: 'center' }}>
                  <Pressable
                    onPress={() => !locked && ws.toggleRoute(e.id, c.id)}
                    disabled={locked}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: on || locked, disabled: locked }}
                    aria-checked={on || locked}
                    accessibilityLabel={`${e.label} via ${c.name}`}
                    hitSlop={8}
                    style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: on || locked ? t.palette.brand : t.palette.faint, backgroundColor: on || locked ? t.palette.brand : 'transparent', alignItems: 'center', justifyContent: 'center', opacity: locked ? 0.6 : 1 }}
                  >
                    {on || locked ? <Icon name="check" size={14} color={t.palette.onBrand} /> : null}
                  </Pressable>
                </View>
              );
            })}
          </View>
        ))}
      </Card>
      <Card>
        <FormSection title="Digest" description="A summary email of the biggest moves across your watchlists." first>
          <RadioCards
            columns={atLeast('md') ? 3 : 1}
            value={state.prefs.digest}
            onChange={(v) => ws.setPrefs({ digest: v })}
            options={[
              { value: 'off', label: 'Off', description: 'Only real-time alerts.' },
              { value: 'daily', label: 'Daily', description: 'Every morning at 08:00.' },
              { value: 'weekly', label: 'Weekly', description: 'Mondays at 08:00.' },
            ]}
          />
        </FormSection>
        <FormSection title="Quiet hours" description="Hold push and chat notifications overnight; they arrive as a batch at 08:00." last>
          <Switch label="Quiet hours, 23:00–08:00" description={`In ${state.user.timezone}. Security alerts always come through.`} value={state.prefs.quietHours} onChange={(v) => ws.setPrefs({ quietHours: v })} />
        </FormSection>
      </Card>
      <Dialog
        open={!!connecting}
        onClose={() => setConnecting(null)}
        title={`Connect ${connecting ? state.channels[connecting].name : ''}`}
        description="In production this opens the provider’s OAuth flow. Here, enter where alerts should go."
        footer={
          <>
            <Button label="Cancel" variant="ghost" onPress={() => setConnecting(null)} />
            <Button label="Connect" disabled={target.trim().length < 3} onPress={() => (connecting && ws.connectChannel(connecting, target.trim()), toast.show({ title: 'Channel connected', body: target.trim() }), setConnecting(null))} />
          </>
        }
      >
        <TextField label="Destination" value={target} onChangeText={setTarget} placeholder={connecting ? (placeholder[connecting] ?? '') : ''} autoCapitalize="none" autoFocus />
      </Dialog>
    </Page>
  );
}

export function AppearanceSettings() {
  const t = useTheme();
  const { preference, setPreference } = useAppearance();
  const { state, ws } = useWorkspace();
  const { atLeast } = useBreakpoint();
  return (
    <Page width={980}>
      <PageHeader eyebrow="Settings" title="Appearance" description="Changes apply instantly and are saved on this device." />
      <Card>
        <FormSection title="Theme" description="System follows your OS setting and switches at sunset if it does." first>
          <RadioCards
            columns={atLeast('md') ? 3 : 1}
            value={preference}
            onChange={setPreference}
            options={[
              { value: 'system', label: 'System', icon: 'desktop' },
              { value: 'light', label: 'Light', icon: 'sun' },
              { value: 'dark', label: 'Dark', icon: 'moon' },
            ]}
          />
        </FormSection>
        <FormSection title="Density" description="Compact fits more rows in tables and the live tape.">
          <RadioCards
            columns={atLeast('md') ? 2 : 1}
            value={state.prefs.density}
            onChange={(v) => ws.setPrefs({ density: v })}
            options={[
              { value: 'comfortable', label: 'Comfortable', description: '52px rows, roomy cards.' },
              { value: 'compact', label: 'Compact', description: '40px rows for big screens.' },
            ]}
          />
        </FormSection>
        <FormSection title="Motion" description="Wake also follows your system’s reduce-motion setting." last>
          <Switch label="Reduce motion" description="Turns off row highlights and chart transitions." value={state.prefs.reduceMotion} onChange={(v) => ws.setPrefs({ reduceMotion: v })} />
          <Checkbox label="Flash new trades on the live tape" description="A brief buy/sell tint so arrivals are noticed (change blindness)." checked={!state.prefs.reduceMotion} onChange={(v) => ws.setPrefs({ reduceMotion: !v })} />
        </FormSection>
      </Card>
      <Text style={t.type.small}>Current scheme: {t.scheme}</Text>
    </Page>
  );
}
