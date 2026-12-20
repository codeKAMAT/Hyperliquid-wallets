import { usePaths } from '@wallet-monitor/core/navigation/paths';
import { useWorkspace } from '@wallet-monitor/core/saas/workspace';
import { useNow } from '@wallet-monitor/core/state/hooks';
import { useAuth } from '@wallet-monitor/core/state/SessionProvider';
import { useSignInViewModel } from '@wallet-monitor/core/viewmodels/useSignInViewModel';
import { type Href, Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Icon } from '../../components';
import { Avatar } from '../../ds/Badge';
import { Button, TextLink } from '../../ds/Button';
import { Callout } from '../../ds/Feedback';
import { Checkbox, CodeInput, TextField } from '../../ds/Field';
import { useToast } from '../../ds/Overlay';
import { Divider } from '../../ds/Surface';
import { SpotlightSurface, enter } from '../../motion';
import { useTheme } from '../../ThemeProvider';
import { radius, space } from '../../theme';
import { StrengthMeter, passwordStrength } from '../settings/Account';
import { AuthHeader } from './AuthFrame';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const DEMO_PROFILE = 'demo-a';

/** Validation that waits for blur or submit before it speaks (no red on the first keystroke). */
function useField(initial: string, check: (v: string) => string | null) {
  const [value, setValue] = useState(initial);
  const [touched, setTouched] = useState(false);
  const error = check(value);
  return {
    value,
    setValue,
    error,
    shown: touched ? error : null,
    touch: () => setTouched(true),
    bind: { value, onChangeText: setValue, onBlur: () => setTouched(true), error: touched ? error : null },
  };
}

const emailCheck = (v: string) => (!v.trim() ? 'Enter your work email.' : EMAIL_RE.test(v.trim()) ? null : 'That doesn’t look like an email address.');

function OrDivider({ label = 'or' }: { label?: string }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
      <Divider style={{ flex: 1 }} />
      <Text style={t.type.small}>{label}</Text>
      <Divider style={{ flex: 1 }} />
    </View>
  );
}

function SsoButtons({ onChoose, busy }: { onChoose: (provider: string) => void; busy: boolean }) {
  return (
    <View style={{ gap: space.sm }}>
      <Button label="Continue with Google" icon="globe" variant="secondary" size="lg" full disabled={busy} onPress={() => onChoose('Google')} />
      <Button label="Sign in with Ethereum" icon="fingerprint" variant="secondary" size="lg" full disabled={busy} onPress={() => onChoose('Ethereum')} />
    </View>
  );
}

// ------------------------------------------------------------------ sign in

export function SignInPage() {
  const t = useTheme();
  const router = useRouter();
  const toast = useToast();
  const vm = useSignInViewModel();
  const { state } = useWorkspace();
  const params = useLocalSearchParams<{ next?: string }>();
  const email = useField(state.user.email, emailCheck);
  const password = useField('', (v) => (v.length >= 8 ? null : 'Passwords are at least 8 characters.'));
  if (vm.redirectTo) return <Redirect href={vm.redirectTo as Href} />;

  const submit = () => {
    email.touch();
    password.touch();
    if (email.error || password.error) return;
    if (state.security.twoFactor) {
      router.push({ pathname: '/two-factor', params: params.next ? { next: params.next } : {} });
      return;
    }
    vm.choose(DEMO_PROFILE);
  };

  return (
    <>
      <AuthHeader title="Welcome back" description="Jump straight into a live workspace, or sign in with credentials." />
      {vm.notice ? <Callout tone="idle" title={vm.notice} /> : null}
      {vm.ignoredLink ? <Callout tone="warn" title="That link isn’t one we recognise" body="It was ignored. You’ll land on your dashboard instead." /> : null}
      {vm.pendingLink ? (
        <Callout tone="idle" icon="link" title="You’ll continue to your link after signing in" body={vm.pendingLink.text} action={{ label: 'Discard link', onPress: vm.cancelLink, variant: 'ghost', size: 'sm' }} />
      ) : null}
      <View style={{ gap: space.sm }}>
        <Text style={[t.type.section, { color: t.palette.accentText }]}>Instant demo access · real Hyperliquid data</Text>
        {vm.profiles.map((p, idx) => (
          <SpotlightSurface key={p.id} spotlight={idx === 0} style={{ borderRadius: radius.md }}>
            <Pressable
              onPress={() => vm.choose(p.id)}
              disabled={vm.busy}
              accessibilityRole="button"
              style={({ hovered }: { pressed: boolean; hovered?: boolean }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: space.md,
                padding: space.md,
                borderRadius: radius.md,
                borderWidth: idx === 0 ? 1.5 : 1,
                borderColor: hovered || idx === 0 ? t.palette.brand : t.palette.border,
                backgroundColor: idx === 0 ? t.palette.accentTint : t.palette.surface,
                opacity: vm.busy ? 0.6 : 1,
              })}
            >
              <Avatar name={p.name} size={36} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[t.type.label, { color: t.palette.fg, fontWeight: '600' }]}>{p.title}</Text>
                <Text style={t.type.small}>
                  {idx === 0 ? 'Northwind Capital · Team plan · watchlists, alerts & live tape' : 'Isolated personal workspace stored on this device'}
                </Text>
              </View>
              <Icon name="arrowRight" size={18} color={idx === 0 ? t.palette.accentText : t.palette.muted} />
            </Pressable>
          </SpotlightSurface>
        ))}
      </View>
      <OrDivider label="or sign in with email / SSO" />
      <TextField label="Work email" {...email.bind} autoComplete="email" keyboardType="email-address" autoCapitalize="none" icon="mail" returnKeyType="next" />
      <View style={{ gap: 6 }}>
        <TextField label="Password" {...password.bind} secure autoComplete="current-password" onSubmitEditing={submit} returnKeyType="go" hint="Demo: any 8+ characters work." />
        <View style={{ alignSelf: 'flex-end' }}>
          <TextLink label="Forgot password?" href="/forgot-password" size={13} />
        </View>
      </View>
      <Button label="Sign in" size="lg" full loading={vm.busy} onPress={submit} />
      <SsoButtons
        busy={vm.busy}
        onChoose={(provider) => {
          toast.show({ title: `Signed in with ${provider}`, body: 'Demo: single sign-on is simulated.' });
          vm.choose(DEMO_PROFILE);
        }}
      />
      <Text style={[t.type.body, { textAlign: 'center', color: t.palette.muted }]}>
        New to Wake? <TextLink label="Create an account" href="/sign-up" />
      </Text>
    </>
  );
}

// ------------------------------------------------------------------ sign up

export function SignUpPage() {
  const t = useTheme();
  const router = useRouter();
  const { ws } = useWorkspace();
  const name = useField('', (v) => (v.trim().length >= 2 ? null : 'Tell us your name.'));
  const email = useField('', emailCheck);
  const workspace = useField('', (v) => (v.trim().length >= 2 ? null : 'Name your workspace (you can change it later).'));
  const password = useField('', (v) => (passwordStrength(v).score >= 2 ? null : 'Use at least 10 characters, or mix in numbers and symbols.'));
  const [terms, setTerms] = useState(false);
  const [termsTouched, setTermsTouched] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = () => {
    [name, email, workspace, password].forEach((f) => f.touch());
    setTermsTouched(true);
    if (name.error || email.error || workspace.error || password.error || !terms) return;
    setBusy(true);
    ws.register({ name: name.value.trim(), email: email.value.trim(), workspace: workspace.value.trim() });
    router.push({ pathname: '/check-email', params: { email: email.value.trim(), mode: 'verify' } });
  };

  return (
    <>
      <AuthHeader title="Start following the smart money" description="14 days of Pro, free. No card needed." />
      <SsoButtons busy={busy} onChoose={() => (ws.register({ name: 'Alex Morgan', email: 'alex@northwind.capital', workspace: 'Northwind Capital' }), router.push({ pathname: '/verify-email', params: { token: 'sso' } }))} />
      <OrDivider />
      <TextField label="Full name" {...name.bind} autoComplete="name" autoFocus />
      <TextField label="Work email" {...email.bind} autoComplete="email" keyboardType="email-address" autoCapitalize="none" />
      <TextField label="Workspace name" {...workspace.bind} placeholder="e.g. Northwind Capital" hint="Usually your fund, desk or team." />
      <View style={{ gap: space.sm }}>
        <TextField label="Password" {...password.bind} secure autoComplete="new-password" />
        <StrengthMeter password={password.value} />
      </View>
      <Checkbox
        checked={terms}
        onChange={(v) => (setTerms(v), setTermsTouched(true))}
        label="I agree to the Terms and Privacy Policy"
        description={termsTouched && !terms ? 'Please accept to continue.' : undefined}
      />
      <Button label="Create account" size="lg" full loading={busy} onPress={submit} />
      <Text style={[t.type.body, { textAlign: 'center', color: t.palette.muted }]}>
        Already have an account? <TextLink label="Sign in" href="/sign-in" />
      </Text>
    </>
  );
}

// ------------------------------------------------------------------ email loop

export function CheckEmailPage() {
  const t = useTheme();
  const router = useRouter();
  const toast = useToast();
  const now = useNow();
  const params = useLocalSearchParams<{ email?: string; mode?: string }>();
  const reset = params.mode === 'reset';
  const [sentAt, setSentAt] = useState(() => Date.now());
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState(false);
  const wait = Math.max(0, 30 - Math.floor((now - sentAt) / 1000));
  const demoCode = '482910';
  const proceed = () => router.replace({ pathname: reset ? '/reset-password' : '/verify-email', params: { token: 'demo' } });

  return (
    <>
      <AuthHeader
        icon="mail"
        title="Check your email"
        description={
          <>
            We sent a {reset ? 'password reset' : 'verification'} code and link to{' '}
            <Text style={{ color: t.palette.fg, fontWeight: '600' }}>{params.email || 'your inbox'}</Text>. It expires in 30 minutes.
          </>
        }
      />
      <Callout tone="idle" title={`Demo verification code: ${demoCode}`} body="Type it below or open the link directly — nothing is sent over the network." />
      <View style={{ gap: space.sm }}>
        <CodeInput
          value={code}
          error={codeError}
          onChange={(v) => {
            setCode(v);
            setCodeError(false);
            if (v.length === 6) {
              if (v === demoCode) proceed();
              else setCodeError(true);
            }
          }}
        />
        {codeError ? <Text style={[t.type.small, { color: t.palette.downText }]}>Enter the demo code shown above ({demoCode}).</Text> : null}
      </View>
      <Button label={reset ? 'Open reset link (demo)' : 'Open verification link (demo)'} icon="external" size="lg" full onPress={proceed} />
      <Button
        label={wait > 0 ? `Resend in ${wait}s` : 'Resend email'}
        variant="secondary"
        size="lg"
        full
        disabled={wait > 0}
        onPress={() => (setSentAt(Date.now()), toast.show({ title: 'Email sent again', body: params.email }))}
      />
      <Text style={[t.type.small, { textAlign: 'center' }]}>
        Wrong address? <TextLink label={reset ? 'Try another email' : 'Start over'} href={reset ? '/forgot-password' : '/sign-up'} size={12.5} />
      </Text>
    </>
  );
}

export function VerifyEmailPage() {
  const router = useRouter();
  const { ws } = useWorkspace();
  const { signIn } = useAuth();
  const [status, setStatus] = useState<'checking' | 'done'>('checking');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => {
      ws.verifyEmail();
      setStatus('done');
    }, 900);
    return () => clearTimeout(timer);
  }, [ws]);
  if (status === 'checking') return <AuthHeader icon="refresh" title="Verifying your email…" description="One moment." />;
  return (
    <View style={[enter.reveal, { gap: space.lg }]}>
      <AuthHeader icon="checkCircle" title="Email verified" description="Your workspace is ready. Two minutes of setup and you’ll be watching live flow." />
      <Button
        label="Set up my workspace"
        iconRight="arrowRight"
        size="lg"
        full
        loading={busy}
        onPress={() => {
          setBusy(true);
          void signIn(DEMO_PROFILE).then(() => router.replace('/onboarding'));
        }}
      />
    </View>
  );
}

// ------------------------------------------------------------------ password reset

export function ForgotPasswordPage() {
  const t = useTheme();
  const router = useRouter();
  const email = useField('', emailCheck);
  const submit = () => {
    email.touch();
    if (!email.error) router.push({ pathname: '/check-email', params: { email: email.value.trim(), mode: 'reset' } });
  };
  return (
    <>
      <AuthHeader icon="lock" title="Reset your password" description="Enter the email you sign in with and we’ll send a reset link." />
      <TextField label="Work email" {...email.bind} autoComplete="email" keyboardType="email-address" autoCapitalize="none" autoFocus onSubmitEditing={submit} />
      <Button label="Send reset link" size="lg" full onPress={submit} />
      <Text style={[t.type.body, { textAlign: 'center', color: t.palette.muted }]}>
        Remembered it? <TextLink label="Back to sign in" href="/sign-in" />
      </Text>
    </>
  );
}

export function ResetPasswordPage() {
  const router = useRouter();
  const toast = useToast();
  const password = useField('', (v) => (passwordStrength(v).score >= 2 ? null : 'Use at least 10 characters, or mix in numbers and symbols.'));
  const confirm = useField('', (v) => (v === password.value ? null : 'Passwords don’t match.'));
  const [done, setDone] = useState(false);
  if (done)
    return (
      <>
        <AuthHeader icon="checkCircle" title="Password updated" description="Other sessions were signed out. Use your new password next time." />
        <Button label="Continue to sign in" size="lg" full onPress={() => router.replace('/sign-in')} />
      </>
    );
  const submit = () => {
    password.touch();
    confirm.touch();
    if (password.error || confirm.error) return;
    setDone(true);
    toast.show({ title: 'Password changed', tone: 'ok' });
  };
  return (
    <>
      <AuthHeader icon="key" title="Choose a new password" />
      <View style={{ gap: space.sm }}>
        <TextField label="New password" {...password.bind} secure autoComplete="new-password" autoFocus />
        <StrengthMeter password={password.value} />
      </View>
      <TextField label="Confirm password" {...confirm.bind} secure autoComplete="new-password" onSubmitEditing={submit} />
      <Button label="Update password" size="lg" full onPress={submit} />
    </>
  );
}

// ------------------------------------------------------------------ two-factor

export function TwoFactorPage() {
  const t = useTheme();
  const router = useRouter();
  const paths = usePaths();
  const { signIn } = useAuth();
  const params = useLocalSearchParams<{ next?: string }>();
  const [mode, setMode] = useState<'totp' | 'recovery'>('totp');
  const [code, setCode] = useState('');
  const [recovery, setRecovery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const finish = () => {
    setBusy(true);
    void signIn(DEMO_PROFILE).then(() => router.replace(paths.to(params.next ?? '/') as Href));
  };
  const verify = (value: string) => {
    if (mode === 'totp' && value.length < 6) return setError('Enter all six digits.');
    if (mode === 'recovery' && !/^[a-z0-9]{4}-?[a-z0-9]{4}$/i.test(value.trim())) return setError('Recovery codes look like ab12-cd34.');
    setError(null);
    finish();
  };

  return (
    <>
      <AuthHeader
        icon="shield"
        title="Two-step verification"
        description={mode === 'totp' ? 'Enter the 6-digit code from your authenticator app.' : 'Enter one of the recovery codes you saved when you turned on 2FA.'}
      />
      {mode === 'totp' ? (
        <CodeInput
          value={code}
          error={!!error}
          onChange={(v) => {
            setCode(v);
            setError(null);
            if (v.length === 6) verify(v);
          }}
        />
      ) : (
        <TextField label="Recovery code" value={recovery} onChangeText={setRecovery} mono autoCapitalize="none" autoFocus placeholder="ab12-cd34" onSubmitEditing={() => verify(recovery)} />
      )}
      {error ? <Text style={[t.type.small, { color: t.palette.downText }]}>{error}</Text> : <Text style={t.type.small}>Demo: any six digits work.</Text>}
      <Button label="Verify" size="lg" full loading={busy} onPress={() => verify(mode === 'totp' ? code : recovery)} />
      <Button label={mode === 'totp' ? 'Use a recovery code instead' : 'Use my authenticator app'} variant="ghost" full onPress={() => (setMode(mode === 'totp' ? 'recovery' : 'totp'), setError(null))} />
    </>
  );
}

// ------------------------------------------------------------------ invite

export function InvitePage() {
  const t = useTheme();
  const router = useRouter();
  const paths = usePaths();
  const { signIn } = useAuth();
  const { state, ws } = useWorkspace();
  const { token } = useLocalSearchParams<{ token: string }>();
  const invite = state.invites.find((i) => i.id === token) ?? state.invites[0];
  const name = useField('', (v) => (v.trim().length >= 2 ? null : 'Tell your team who you are.'));
  const password = useField('', (v) => (passwordStrength(v).score >= 2 ? null : 'Use at least 10 characters, or mix in numbers and symbols.'));
  const [busy, setBusy] = useState(false);
  const email = invite?.email ?? 'you@northwind.capital';

  const accept = () => {
    name.touch();
    password.touch();
    if (name.error || password.error) return;
    setBusy(true);
    ws.acceptInvite(name.value.trim(), email);
    void signIn(DEMO_PROFILE).then(() => router.replace(paths.home as Href));
  };

  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.lg, borderRadius: radius.lg, backgroundColor: t.palette.surface, borderWidth: 1, borderColor: t.palette.border }}>
        <Avatar name={state.workspace.name} size={44} />
        <View style={{ flex: 1 }}>
          <Text style={t.type.title}>{state.workspace.name}</Text>
          <Text style={t.type.small}>
            {invite?.invitedBy ?? 'Maya Chen'} invited you as {invite?.role ?? 'member'}
          </Text>
        </View>
      </View>
      <AuthHeader title="Join your team on Wake" description={<>You’ll sign in as <Text style={{ color: t.palette.fg, fontWeight: '600' }}>{email}</Text>.</>} />
      <TextField label="Your name" {...name.bind} autoComplete="name" autoFocus />
      <View style={{ gap: space.sm }}>
        <TextField label="Create a password" {...password.bind} secure autoComplete="new-password" onSubmitEditing={accept} />
        <StrengthMeter password={password.value} />
      </View>
      <Button label="Accept invite" size="lg" full loading={busy} onPress={accept} />
      <Button label="Decline" variant="ghost" full onPress={() => router.replace('/')} />
    </>
  );
}
