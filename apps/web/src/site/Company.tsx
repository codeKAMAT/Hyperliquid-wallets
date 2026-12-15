import { rng } from '@wallet-monitor/core/saas/demo';
import { Icon } from '@wallet-monitor/ui/components';
import { Badge } from '@wallet-monitor/ui/ds/Badge';
import { Button } from '@wallet-monitor/ui/ds/Button';
import { Callout } from '@wallet-monitor/ui/ds/Feedback';
import { Select, TextField } from '@wallet-monitor/ui/ds/Field';
import { useBreakpoint } from '@wallet-monitor/ui/responsive';
import { useTheme } from '@wallet-monitor/ui/ThemeProvider';
import { radius, space } from '@wallet-monitor/ui/theme';
import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ROLES, STATUS_COMPONENTS, VALUES } from './content';
import { Columns, Container, FeatureTile, PageHero, Section, Tick, usePageTitle } from './ui';

const INFO_URL = 'https://api.hyperliquid.xyz/info';
const WS_URL = 'wss://api.hyperliquid.xyz/ws';

// ------------------------------------------------------------------ about

export function AboutPage() {
  usePageTitle('About');
  const t = useTheme();
  return (
    <>
      <PageHero eyebrow="About" title="Markets are loud. Following them shouldn’t be." lede="Wake started as a five-wallet monitor built in a weekend for a take-home brief. It grew into the tool its author wanted: a calm, honest window onto who is moving size on Hyperliquid." />
      <Section tinted eyebrow="What we believe" title="Three rules we design by">
        <Columns cols={3}>
          {VALUES.map((v, i) => (
            <View key={v.title} style={{ gap: space.md }}>
              <Text style={[t.type.figureMeta, { color: t.palette.accentText }]}>{`0${i + 1}`}</Text>
              <Text style={t.type.h2}>{v.title}</Text>
              <Text style={[t.type.body, { color: t.palette.muted }]}>{v.body}</Text>
            </View>
          ))}
        </Columns>
      </Section>
      <Section eyebrow="Who built it" title="Designed and engineered end to end by one person" lede="Product strategy, UX, the design system, the React Native codebase for web, iOS and Android, testing and delivery.">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.md }}>
          <Button label="Visit sachinkamat.com" iconRight="external" href={'https://sachinkamat.com' as never} />
          <Button label="Read the case study" variant="secondary" href="/case-study" />
        </View>
      </Section>
    </>
  );
}

// ------------------------------------------------------------------ careers

export function CareersPage() {
  usePageTitle('Careers');
  const t = useTheme();
  return (
    <>
      <PageHero eyebrow="Careers" title="Build the calmest tool in crypto" lede="Small team, real-time systems, and users who notice every millisecond." />
      <Container style={{ paddingBottom: 96, gap: space.lg }}>
        <Callout tone="idle" title="Wake is a portfolio concept" body="These roles show how the careers page would work. They aren’t open positions." />
        <View style={{ borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: t.palette.border, overflow: 'hidden' }}>
          {ROLES.map((r, i) => (
            <View key={r.title} style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: space.md, padding: space.xl, borderTopWidth: i ? StyleSheet.hairlineWidth : 0, borderTopColor: t.palette.border, backgroundColor: t.palette.surface }}>
              <View style={{ flex: 1, minWidth: 220, gap: 4 }}>
                <Text style={t.type.h3}>{r.title}</Text>
                <Text style={t.type.meta}>
                  {r.team} · {r.place}
                </Text>
              </View>
              <Button label="View role" variant="secondary" iconRight="arrowRight" href="/contact" />
            </View>
          ))}
        </View>
        <Text style={t.type.h3}>Benefits</Text>
        <Columns cols={3}>
          {['Remote-first, async by default', 'Top-of-market salary and equity', 'Annual offsite', 'Hardware of your choice', '30 days off, minimum', 'Learning budget'].map((b) => (
            <Tick key={b}>{b}</Tick>
          ))}
        </Columns>
      </Container>
    </>
  );
}

// ------------------------------------------------------------------ contact

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function ContactPage() {
  usePageTitle('Contact');
  const t = useTheme();
  const { atLeast } = useBreakpoint();
  const [form, setForm] = useState({ name: '', email: '', company: '', size: '' as '' | '1' | '2-10' | '11-50' | '50+', message: '' });
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [sent, setSent] = useState(false);
  const errors = {
    name: form.name.trim().length < 2 ? 'Tell us your name.' : null,
    email: !EMAIL_RE.test(form.email.trim()) ? 'Enter a valid work email.' : null,
    message: form.message.trim().length < 10 ? 'A sentence or two helps us route this.' : null,
  };
  const show = (k: keyof typeof errors) => (touched[k] ? errors[k] : null);
  const submit = () => {
    setTouched({ name: true, email: true, message: true });
    if (!errors.name && !errors.email && !errors.message) setSent(true);
  };
  return (
    <>
      <PageHero eyebrow="Contact" title="Talk to us" lede="Enterprise plans, partnerships, or just a question. We reply within one business day." />
      <Container style={{ paddingBottom: 96, flexDirection: atLeast('lg') ? 'row' : 'column', gap: 48 }}>
        <View style={{ flex: 1.3, gap: space.lg, maxWidth: 640 }}>
          {sent ? (
            <View style={{ padding: space.xxl, gap: space.md, borderRadius: radius.lg, backgroundColor: t.palette.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: t.palette.border }}>
              <Icon name="checkCircle" size={32} color={t.palette.upText} />
              <Text style={t.type.h2}>Thanks, {form.name.split(' ')[0]}</Text>
              <Text style={[t.type.body, { color: t.palette.muted }]}>We’ll reply to {form.email} within one business day. (Demo: nothing was actually sent.)</Text>
              <Button label="Send another message" variant="secondary" onPress={() => (setSent(false), setForm({ ...form, message: '' }), setTouched({}))} style={{ alignSelf: 'flex-start' }} />
            </View>
          ) : (
            <>
              <View style={{ flexDirection: atLeast('sm') ? 'row' : 'column', gap: space.lg }}>
                <TextField style={{ flex: 1 }} label="Name" value={form.name} onChangeText={(v) => setForm({ ...form, name: v })} onBlur={() => setTouched({ ...touched, name: true })} error={show('name')} autoComplete="name" />
                <TextField style={{ flex: 1 }} label="Work email" value={form.email} onChangeText={(v) => setForm({ ...form, email: v })} onBlur={() => setTouched({ ...touched, email: true })} error={show('email')} autoComplete="email" keyboardType="email-address" autoCapitalize="none" />
              </View>
              <View style={{ flexDirection: atLeast('sm') ? 'row' : 'column', gap: space.lg }}>
                <TextField style={{ flex: 1 }} label="Company" optional value={form.company} onChangeText={(v) => setForm({ ...form, company: v })} />
                <Select
                  style={{ flex: 1 }}
                  label="Team size"
                  value={form.size || null}
                  onChange={(v) => setForm({ ...form, size: v })}
                  options={[
                    { value: '1', label: 'Just me' },
                    { value: '2-10', label: '2–10' },
                    { value: '11-50', label: '11–50' },
                    { value: '50+', label: '50+' },
                  ]}
                />
              </View>
              <TextField label="How can we help?" multiline rows={6} value={form.message} onChangeText={(v) => setForm({ ...form, message: v })} onBlur={() => setTouched({ ...touched, message: true })} error={show('message')} />
              <Button label="Send message" size="lg" onPress={submit} style={{ alignSelf: 'flex-start' }} />
            </>
          )}
        </View>
        <View style={{ flex: 1, gap: space.lg }}>
          {[
            { icon: 'building', title: 'Sales', body: 'Enterprise, SSO and volume pricing.' },
            { icon: 'help', title: 'Support', body: 'Something not working? Include your workspace slug.' },
            { icon: 'shield', title: 'Security', body: 'Report a vulnerability. We respond within 24 hours.' },
          ].map((c) => (
            <FeatureTile key={c.title} icon={c.icon as 'help'} title={c.title} body={c.body} />
          ))}
        </View>
      </Container>
    </>
  );
}

// ------------------------------------------------------------------ security

export function SecurityPage() {
  usePageTitle('Security');
  return (
    <>
      <PageHero eyebrow="Security" title="Read-only by design" lede="Wake can’t move your money because it never asks for the means to. Here is how we treat the rest." />
      <Section pad="md">
        <Columns cols={3}>
          <FeatureTile icon="eyeOff" title="No keys, no signatures" body="Wake watches public addresses. It never asks for a private key, seed phrase, wallet connection or signature." />
          <FeatureTile icon="lock" title="Hardened by default" body="Served over HTTPS with nosniff, a strict referrer policy and frame denial. No third-party trackers." />
          <FeatureTile icon="fingerprint" title="Account protection" body="Two-factor authentication with recovery codes, passkeys, per-device sessions you can revoke, and an audit log." />
          <FeatureTile icon="key" title="Scoped API keys" body="Keys are shown once, stored hashed, limited to the scopes you choose, and revocable instantly." />
          <FeatureTile icon="server" title="Your data, your device" body="In this demo, everything you enter is stored only in your browser. Export or delete it from Settings." />
          <FeatureTile icon="flag" title="Responsible disclosure" body="Found something? Tell us through the contact page. We acknowledge reports within 24 hours." />
        </Columns>
      </Section>
    </>
  );
}

// ------------------------------------------------------------------ status

type Probe = { state: 'checking' | 'up' | 'down'; ms: number | null };

/** Real checks from this browser: an info request and a WebSocket handshake, every 30 seconds. */
function useProbes() {
  const [info, setInfo] = useState<Probe>({ state: 'checking', ms: null });
  const [ws, setWs] = useState<Probe>({ state: 'checking', ms: null });
  const [checkedAt, setCheckedAt] = useState<number | null>(null);
  useEffect(() => {
    let alive = true;
    let socket: WebSocket | null = null;
    const run = () => {
      const t0 = Date.now();
      fetch(INFO_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'meta' }) })
        .then((r) => alive && setInfo({ state: r.ok ? 'up' : 'down', ms: Date.now() - t0 }))
        .catch(() => alive && setInfo({ state: 'down', ms: null }))
        .finally(() => alive && setCheckedAt(Date.now()));
      const t1 = Date.now();
      try {
        socket?.close();
        socket = new WebSocket(WS_URL);
        socket.onopen = () => {
          if (alive) setWs({ state: 'up', ms: Date.now() - t1 });
          socket?.close();
        };
        socket.onerror = () => alive && setWs({ state: 'down', ms: null });
      } catch {
        setWs({ state: 'down', ms: null });
      }
    };
    run();
    const timer = setInterval(run, 30_000);
    return () => {
      alive = false;
      clearInterval(timer);
      socket?.close();
    };
  }, []);
  return { info, ws, checkedAt };
}

export function StatusPage() {
  usePageTitle('Status');
  const t = useTheme();
  const { atLeast } = useBreakpoint();
  const { info, ws, checkedAt } = useProbes();
  const probes: Record<string, Probe> = { info, ws, app: { state: 'up', ms: null }, alerts: { state: ws.state, ms: null } };
  const allUp = Object.values(probes).every((p) => p.state === 'up');
  const anyDown = Object.values(probes).some((p) => p.state === 'down');
  const history = useMemo(
    () =>
      Object.fromEntries(
        STATUS_COMPONENTS.map((c, ci) => {
          const r = rng(ci + 11);
          return [c.id, Array.from({ length: 90 }, () => (r() > 0.985 ? 'degraded' : 'ok') as 'ok' | 'degraded')];
        }),
      ),
    [],
  );
  return (
    <>
      <PageHero eyebrow="Status" title={anyDown ? 'Some systems are having problems' : allUp ? 'All systems operational' : 'Checking systems…'} lede="Live checks run from your browser every 30 seconds.">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: anyDown ? t.palette.down : allUp ? t.palette.up : t.palette.gold }} />
          <Text style={t.type.meta}>{checkedAt ? `Last checked ${new Date(checkedAt).toLocaleTimeString()}` : 'Running first check…'}</Text>
        </View>
      </PageHero>
      <Container style={{ paddingBottom: 96, gap: space.lg }}>
        {STATUS_COMPONENTS.map((c) => {
          const p = probes[c.id];
          const bars = history[c.id];
          return (
            <View key={c.id} style={{ padding: space.xl, gap: space.lg, borderRadius: radius.lg, backgroundColor: t.palette.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: t.palette.border }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, flexWrap: 'wrap' }}>
                <View style={{ flex: 1, minWidth: 200 }}>
                  <Text style={t.type.h3}>{c.name}</Text>
                  <Text style={t.type.meta}>{c.description}</Text>
                </View>
                {p.ms !== null ? <Text style={t.type.figureMeta}>{p.ms} ms</Text> : null}
                <Badge label={p.state === 'up' ? 'Operational' : p.state === 'down' ? 'Unreachable' : 'Checking'} tone={p.state === 'up' ? 'up' : p.state === 'down' ? 'down' : 'warn'} dot />
              </View>
              <View style={{ flexDirection: 'row', gap: atLeast('md') ? 3 : 1.5, height: 30 }} accessible accessibilityRole="image" accessibilityLabel={`${c.name}: 90-day history, illustrative`}>
                {bars.map((b, i) => (
                  <View key={i} style={{ flex: 1, borderRadius: 2, backgroundColor: b === 'ok' ? t.palette.up : t.palette.gold, opacity: b === 'ok' ? 0.75 : 1 }} />
                ))}
              </View>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={t.type.small}>90 days ago</Text>
                <Text style={t.type.small}>Today</Text>
              </View>
            </View>
          );
        })}
        <Text style={t.type.small}>Current status is measured live. The 90-day bars are illustrative: this demo keeps no server-side history.</Text>
      </Container>
    </>
  );
}
