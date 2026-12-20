import { WALLETS } from '@wallet-monitor/core/domain/config';
import { type AuditEvent, type BillingCycle, INTEGRATIONS, type PlanId, PLANS, ROLES, type Role, findPlan, invoiceTotal, planPrice, seedInvoices } from '@wallet-monitor/core/saas/demo';
import { fmtDay, fmtDayYear, fmtUsd } from '@wallet-monitor/core/saas/format';
import { slugify, useWorkspace } from '@wallet-monitor/core/saas/workspace';
import { useNow, useStore } from '@wallet-monitor/core/state/hooks';
import { useAuth, useSession } from '@wallet-monitor/core/state/SessionProvider';
import { formatAgo } from '@wallet-monitor/core/shared/format';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Platform, Text, View } from 'react-native';
import { Icon } from '../../components';
import { Avatar, Badge } from '../../ds/Badge';
import { Button } from '../../ds/Button';
import { Callout, EmptyState, Meter } from '../../ds/Feedback';
import { RadioCards, Select, Switch, TextField } from '../../ds/Field';
import { Dialog, useToast } from '../../ds/Overlay';
import { Card, FormSection, Grid, KeyValue, PageHeader } from '../../ds/Surface';
import { Cell, DataTable } from '../../ds/Table';
import { Pills } from '../../ds/Tabs';
import { confirmDestructive } from '../../confirm';
import { Logo } from '../../ds/Logo';
import { useBreakpoint } from '../../responsive';
import { useTheme } from '../../ThemeProvider';
import { Page, useNav } from '../Page';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function WorkspaceSettings() {
  const toast = useToast();
  const { state, ws } = useWorkspace();
  const w = state.workspace;
  const [name, setName] = useState(w.name);
  const [slug, setSlug] = useState(w.slug);
  const dirty = name !== w.name || slug !== w.slug;
  const slugOk = /^[a-z0-9-]{3,32}$/.test(slug);
  return (
    <Page width={980}>
      <PageHeader eyebrow="Settings" title="Workspace" description="Shared by everyone on your team." />
      <Card>
        <FormSection title="Name & URL" description="The URL is used in shared watchlist links." first>
          <TextField label="Workspace name" value={name} onChangeText={(v) => (setName(v), slug === slugify(name) && setSlug(slugify(v)))} error={!name.trim() ? 'A workspace needs a name.' : null} />
          <TextField label="URL" value={slug} onChangeText={(v) => setSlug(v.toLowerCase())} mono autoCapitalize="none" hint={`wake.app/${slug || '…'}`} error={slug && !slugOk ? 'Use 3–32 lowercase letters, numbers or dashes.' : null} />
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }}>
            <Button label="Discard" variant="ghost" disabled={!dirty} onPress={() => (setName(w.name), setSlug(w.slug))} />
            <Button label="Save" disabled={!dirty || !name.trim() || !slugOk} onPress={() => (ws.updateWorkspace({ name: name.trim(), slug }), toast.show({ title: 'Workspace updated' }))} />
          </View>
        </FormSection>
        <FormSection title="Live desk" description="Wallets streamed over WebSocket for everyone in the workspace. Configured in packages/core/config/wallets.json.">
          {WALLETS.map((x) => (
            <KeyValue key={x.address} label={x.label} value={x.address} mono />
          ))}
        </FormSection>
        <FormSection title="Data region" description="Where workspace data is stored and processed." last>
          <KeyValue label="Region" value="ap-south-1 · Mumbai" />
          <KeyValue label="Market data" value="Hyperliquid mainnet, public API" />
        </FormSection>
      </Card>
    </Page>
  );
}

export function TeamSettings() {
  const t = useTheme();
  const toast = useToast();
  const now = useNow();
  const params = useLocalSearchParams<{ invite?: string }>();
  const { state, ws } = useWorkspace();
  const plan = findPlan(state.workspace.plan);
  const [open, setOpen] = useState(params.invite === '1');
  const [emails, setEmails] = useState('');
  const [role, setRole] = useState<Role>('member');
  const [touched, setTouched] = useState(false);
  const list = emails.split(/[\s,;]+/).map((e) => e.trim()).filter(Boolean);
  const bad = list.filter((e) => !EMAIL_RE.test(e));
  const dup = list.filter((e) => state.members.some((m) => m.email === e) || state.invites.some((i) => i.email === e));
  const seats = state.members.length + 1 + state.invites.length;
  const err = touched && list.length === 0 ? 'Add at least one email.' : bad.length ? `Check ${bad.join(', ')}` : dup.length ? `${dup.join(', ')} already ${dup.length > 1 ? 'have' : 'has'} access or an invite.` : null;
  const me = { id: 'me', name: state.user.name, email: state.user.email, role: 'owner' as Role, lastActive: now, twoFactor: state.security.twoFactor, you: true };
  return (
    <Page width={1080}>
      <PageHeader eyebrow="Settings" title="Team" description="Invite people, set what they can do, and see who has 2FA." actions={<Button label="Invite people" icon="add" onPress={() => setOpen(true)} />} />
      <Grid cols={3} min={1}>
        <Card>
          <Meter label="Seats" used={seats} limit={plan.limits.seats} hint={`${plan.name} plan · invites count toward seats`} />
        </Card>
        <Card>
          <Meter label="Members with 2FA" used={[me, ...state.members].filter((m) => m.twoFactor).length} limit={state.members.length + 1} />
        </Card>
        <Card>
          {/* Same anatomy as the two meters beside it: label and figure on one line, then a note. */}
          <View style={{ gap: 7 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <Text style={t.type.label}>Pending invites</Text>
              <Text style={[t.type.figureMeta, { color: t.palette.fg }]}>{state.invites.length}</Text>
            </View>
            <Text style={t.type.small}>{state.invites.length ? 'Each holds a seat until it is accepted or revoked' : 'No invites waiting'}</Text>
          </View>
        </Card>
      </Grid>
      <Card title="Members" padded={false}>
        <DataTable
          rows={[me, ...state.members]}
          keyOf={(m) => m.id}
          columns={[
            {
              key: 'n',
              header: 'Name',
              flex: 2,
              render: (m) => (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Avatar name={m.name} size={30} />
                  <View style={{ minWidth: 0 }}>
                    <Cell strong>{`${m.name}${'you' in m && m.you ? ' (you)' : ''}`}</Cell>
                    <Text style={t.type.small} numberOfLines={1}>
                      {m.email}
                    </Text>
                  </View>
                </View>
              ),
            },
            {
              key: 'r',
              header: 'Role',
              width: 140,
              hideBelow: 'sm',
              render: (m) =>
                'you' in m && m.you ? (
                  <Badge label="Owner" tone="brand" />
                ) : (
                  <Select size="sm" value={m.role} onChange={(r) => (ws.setRole(m.id, r), toast.show({ title: `${m.name} is now ${r}` }))} options={ROLES.filter((r) => r.id !== 'owner').map((r) => ({ value: r.id, label: r.name, description: r.description }))} />
                ),
            },
            { key: '2', header: '2FA', hideBelow: 'md', width: 70, render: (m) => (m.twoFactor ? <Badge label="On" tone="up" /> : <Badge label="Off" tone="warn" />) },
            { key: 'a', header: 'Last active', hideBelow: 'sm', render: (m) => <Cell mono muted>{'you' in m && m.you ? 'now' : formatAgo(m.lastActive, now)}</Cell> },
            {
              key: 'x',
              header: '',
              width: 82,
              align: 'right',
              render: (m) =>
                'you' in m && m.you ? null : (
                  <Button
                    label="Remove"
                    size="sm"
                    variant="ghost"
                    flush="end"
                    onPress={() => void confirmDestructive({ title: `Remove ${m.name}?`, message: 'They lose access immediately. Their notes and rules stay.', confirmLabel: 'Remove' }).then((ok) => ok && (ws.removeMember(m.id), toast.show({ title: `${m.name} removed` })))}
                  />
                ),
            },
          ]}
        />
      </Card>
      <Card title="Pending invites" padded={false}>
        <DataTable
          rows={state.invites}
          keyOf={(i) => i.id}
          empty={<EmptyState compact icon="mail" title="No pending invites" />}
          columns={[
            { key: 'e', header: 'Email', flex: 2, render: (i) => <Cell strong>{i.email}</Cell> },
            { key: 'r', header: 'Role', hideBelow: 'sm', render: (i) => <Badge label={ROLES.find((r) => r.id === i.role)?.name ?? i.role} /> },
            { key: 's', header: 'Sent', hideBelow: 'sm', render: (i) => <Cell mono muted>{`${formatAgo(i.sentAt, now)} · ${i.invitedBy}`}</Cell> },
            {
              key: 'x',
              header: '',
              width: 154,
              align: 'right',
              render: (i) => (
                <View style={{ flexDirection: 'row', gap: 4 }}>
                  <Button label="Resend" size="sm" variant="ghost" onPress={() => (ws.resendInvite(i.id), toast.show({ title: 'Invite resent', body: i.email }))} />
                  <Button label="Revoke" size="sm" variant="ghost" flush="end" onPress={() => (ws.revokeInvite(i.id), toast.show({ title: 'Invite revoked', body: i.email }))} />
                </View>
              ),
            },
          ]}
        />
      </Card>
      <Card title="Roles">
        <Grid cols={4} min={1} gap="md">
          {ROLES.map((r) => (
            <View key={r.id} style={{ gap: 4 }}>
              <Text style={[t.type.label, { color: t.palette.fg }]}>{r.name}</Text>
              <Text style={t.type.small}>{r.description}</Text>
            </View>
          ))}
        </Grid>
      </Card>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Invite people"
        description={`They’ll get an email to join ${state.workspace.name}. ${plan.limits.seats ? `${Math.max(0, plan.limits.seats - seats)} seats left.` : ''}`}
        width={560}
        footer={
          <>
            <Button label="Cancel" variant="ghost" onPress={() => setOpen(false)} />
            <Button
              label={list.length > 1 ? `Send ${list.length} invites` : 'Send invite'}
              onPress={() => {
                setTouched(true);
                if (!list.length || bad.length || dup.length) return;
                list.forEach((e) => ws.invite(e, role));
                toast.show({ title: `${list.length} invite${list.length > 1 ? 's' : ''} sent`, body: list.join(', ') });
                setEmails('');
                setTouched(false);
                setOpen(false);
              }}
            />
          </>
        }
      >
        <TextField label="Email addresses" value={emails} onChangeText={setEmails} onBlur={() => setTouched(true)} placeholder="sam@company.com, lee@company.com" hint="Separate several with commas or spaces." error={err} autoCapitalize="none" keyboardType="email-address" multiline rows={2} autoFocus />
        <RadioCards value={role} onChange={setRole} options={ROLES.filter((r) => r.id !== 'owner').map((r) => ({ value: r.id, label: r.name, description: r.description }))} />
      </Dialog>
    </Page>
  );
}

function luhn(n: string): boolean {
  const d = n.replace(/\D/g, '');
  if (d.length < 13) return false;
  let sum = 0;
  for (let i = 0; i < d.length; i++) {
    let x = Number(d[d.length - 1 - i]);
    if (i % 2) {
      x *= 2;
      if (x > 9) x -= 9;
    }
    sum += x;
  }
  return sum % 10 === 0;
}

export function BillingSettings() {
  const t = useTheme();
  const nav = useNav();
  const toast = useToast();
  const now = useNow();
  const { state, ws } = useWorkspace();
  const session = useSession();
  const rules = Object.values(useStore(session.alerts.state).rules).filter((r) => r.enabled).length;
  const plan = findPlan(state.workspace.plan);
  const price = planPrice(plan, state.workspace.cycle);
  const invoices = useMemo(() => seedInvoices(now), [now]);
  const renew = new Date(new Date(now).getFullYear(), new Date(now).getMonth() + 1, 1).getTime();
  const tracked = new Set(state.watchlists.flatMap((w) => w.addresses)).size;
  const [cardOpen, setCardOpen] = useState(false);
  const [num, setNum] = useState('');
  const [exp, setExp] = useState('');
  const [cvc, setCvc] = useState('');
  const [touched, setTouched] = useState(false);
  const numOk = luhn(num);
  const expOk = /^(0[1-9]|1[0-2])\/\d{2}$/.test(exp) && Number(`20${exp.slice(3)}`) * 12 + Number(exp.slice(0, 2)) >= new Date().getFullYear() * 12 + new Date().getMonth() + 1;
  const cvcOk = /^\d{3,4}$/.test(cvc);
  const brand = /^4/.test(num) ? 'Visa' : /^5[1-5]/.test(num) ? 'Mastercard' : /^3[47]/.test(num) ? 'Amex' : 'Card';

  return (
    <Page width={1080}>
      <PageHeader eyebrow="Settings" title="Billing" description="Plan, usage, payment method and invoices. Payments are simulated in this demo — no card is ever charged." />
      <Grid cols={2} min={1}>
        <Card title="Current plan" action={<Button label="Change plan" size="sm" variant="secondary" href={nav.href('/settings/plans')} />}>
          <View style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10 }}>
              <Text style={t.type.h2}>{plan.name}</Text>
              <Badge label={state.workspace.cycle === 'yearly' ? 'Yearly · save 20%' : 'Monthly'} tone="brand" />
            </View>
            <Text style={t.type.figureLarge}>{price === null ? 'Custom' : `${fmtUsd(price, { dp: 0 })}/mo`}</Text>
            <Text style={t.type.meta}>
              Renews {fmtDayYear(renew)} · {plan.tagline}
            </Text>
          </View>
        </Card>
        <Card title="Payment method" action={<Button label="Update" size="sm" variant="secondary" onPress={() => setCardOpen(true)} />}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <View style={{ width: 52, height: 34, borderRadius: 6, backgroundColor: t.palette.raised, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="card" size={20} color={t.palette.fg2} />
            </View>
            <View>
              <Text style={[t.type.label, { color: t.palette.fg }]}>
                {state.workspace.card.brand} •••• {state.workspace.card.last4}
              </Text>
              <Text style={t.type.small}>Expires {state.workspace.card.exp}</Text>
            </View>
          </View>
          <View style={{ marginTop: 12 }}>
            <KeyValue label="Billing email" value={state.workspace.billingEmail} />
            <KeyValue label="Tax ID" value={state.workspace.taxId} mono />
          </View>
        </Card>
      </Grid>
      <Card title="Usage this period" subtitle={`Resets ${fmtDay(renew)}`}>
        <Grid cols={3} min={1} gap="xl">
          <Meter label="Live wallets" used={WALLETS.length} limit={plan.limits.liveWallets} hint="Streamed in real time (Hyperliquid caps a connection’s subscriptions)." />
          <Meter label="Tracked wallets" used={tracked} limit={plan.limits.trackedWallets} hint="Across all watchlists." />
          <Meter label="Active alert rules" used={rules} limit={plan.limits.rules} />
          <Meter label="Seats" used={state.members.length + 1 + state.invites.length} limit={plan.limits.seats} />
          <Meter label="API calls today" used={4210} limit={plan.limits.apiCallsPerDay || null} />
          <Meter label="History retention" used={plan.limits.historyDays ?? 3650} limit={null} unit=" days" />
        </Grid>
      </Card>
      <Card title="Invoices" padded={false}>
        <DataTable
          rows={invoices}
          keyOf={(i) => i.id}
          onRowPress={(i) => nav.go(`/settings/invoices/${i.id}`)}
          rowLabel={(i) => `Invoice ${i.number}, ${fmtUsd(invoiceTotal(i))}, ${i.status}`}
          columns={[
            { key: 'n', header: 'Invoice', render: (i) => <Cell mono strong>{i.number}</Cell> },
            { key: 'p', header: 'Period', hideBelow: 'sm', render: (i) => <Cell muted>{`${fmtDay(i.periodStart)} – ${fmtDay(i.periodEnd)}`}</Cell> },
            { key: 'a', header: 'Amount', align: 'right', render: (i) => <Cell mono>{fmtUsd(invoiceTotal(i))}</Cell> },
            { key: 's', header: 'Status', align: 'right', render: (i) => <Badge label={i.status === 'paid' ? 'Paid' : i.status === 'open' ? 'Upcoming' : 'Void'} tone={i.status === 'paid' ? 'up' : 'warn'} dot /> },
          ]}
        />
      </Card>
      <Dialog
        open={cardOpen}
        onClose={() => setCardOpen(false)}
        title="Update payment method"
        description="Demo only — use 4242 4242 4242 4242 with any future date. Nothing is sent anywhere."
        footer={
          <>
            <Button label="Cancel" variant="ghost" onPress={() => setCardOpen(false)} />
            <Button
              label="Save card"
              onPress={() => {
                setTouched(true);
                if (!numOk || !expOk || !cvcOk) return;
                ws.updateCard({ brand, last4: num.replace(/\D/g, '').slice(-4), exp });
                toast.show({ title: 'Payment method updated', body: `${brand} •••• ${num.replace(/\D/g, '').slice(-4)}` });
                setCardOpen(false);
                setNum('');
                setExp('');
                setCvc('');
                setTouched(false);
              }}
            />
          </>
        }
      >
        <TextField
          label="Card number"
          value={num}
          onChangeText={(v) => setNum(v.replace(/[^\d]/g, '').slice(0, 19).replace(/(\d{4})(?=\d)/g, '$1 '))}
          keyboardType="number-pad"
          autoComplete="cc-number"
          mono
          icon="card"
          error={touched && !numOk ? 'That card number doesn’t look right.' : null}
          suffix={num.length > 1 ? <Badge label={brand} /> : null}
        />
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <TextField label="Expiry" value={exp} onChangeText={(v) => setExp(v.replace(/[^\d]/g, '').slice(0, 4).replace(/^(\d{2})(\d)/, '$1/$2'))} placeholder="MM/YY" keyboardType="number-pad" autoComplete="cc-exp" mono style={{ flex: 1 }} error={touched && !expOk ? 'Use a future MM/YY.' : null} />
          <TextField label="CVC" value={cvc} onChangeText={(v) => setCvc(v.replace(/\D/g, '').slice(0, 4))} keyboardType="number-pad" autoComplete="cc-csc" secure mono style={{ flex: 1 }} error={touched && !cvcOk ? '3 or 4 digits.' : null} />
        </View>
      </Dialog>
    </Page>
  );
}

export function PlansSettings() {
  const t = useTheme();
  const nav = useNav();
  const toast = useToast();
  const { state, ws } = useWorkspace();
  const [cycle, setCycle] = useState<BillingCycle>(state.workspace.cycle);
  const [pending, setPending] = useState<PlanId | null>(null);
  const current = state.workspace.plan;
  const order: PlanId[] = ['free', 'pro', 'team', 'enterprise'];
  const target = pending ? findPlan(pending) : null;
  return (
    <Page width={1180}>
      <PageHeader eyebrow="Billing" title="Choose a plan" description="Switch any time. Upgrades are prorated today; downgrades take effect at renewal." actions={<Pills options={[{ value: 'monthly', label: 'Monthly' }, { value: 'yearly', label: 'Yearly · −20%' }]} value={cycle} onChange={setCycle} />} />
      <PlanGrid
        cycle={cycle}
        current={current}
        currentCycle={state.workspace.cycle}
        onChoose={(id) => (id === 'enterprise' ? nav.go('/settings/billing') : setPending(id))}
      />
      <Dialog
        open={!!pending}
        onClose={() => setPending(null)}
        title={target ? `${order.indexOf(target.id) > order.indexOf(current) ? 'Upgrade' : 'Switch'} to ${target.name}?` : ''}
        description={target ? (order.indexOf(target.id) > order.indexOf(current) ? `You’ll be charged a prorated amount today, then ${fmtUsd(planPrice(target, cycle) ?? 0, { dp: 0 })}/mo billed ${cycle}.` : 'Your current features stay until the end of this billing period.') : ''}
        footer={
          <>
            <Button label="Cancel" variant="ghost" onPress={() => setPending(null)} />
            <Button
              label="Confirm"
              onPress={() => {
                if (!target) return;
                ws.setPlan(target.id, cycle);
                toast.show({ title: `You’re on ${target.name}`, body: 'Demo — no payment was taken.' });
                setPending(null);
                nav.replace('/settings/billing');
              }}
            />
          </>
        }
      >
        {target ? (
          <View style={{ gap: 6 }}>
            {target.features.map((f) => (
              <View key={f} style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                <Icon name="check" size={15} color={t.palette.upText} />
                <Text style={t.type.meta}>{f}</Text>
              </View>
            ))}
          </View>
        ) : null}
      </Dialog>
    </Page>
  );
}

/** Pricing cards, shared by the marketing pricing page and in-app plan changes. */
export function PlanGrid({ cycle, current, currentCycle, onChoose, ctaFor }: { cycle: BillingCycle; current?: PlanId; currentCycle?: BillingCycle; onChoose: (id: PlanId) => void; ctaFor?: (id: PlanId) => string }) {
  const t = useTheme();
  const { atLeast } = useBreakpoint();
  // Keep 4 columns only when >= 1024px of actual pane width is available; wrap 2x2 from md..lg-1, stack on phones.
  const cols = atLeast('lg') ? 4 : atLeast('sm') ? 2 : 1;
  return (
    <View style={{ flexDirection: cols === 1 ? 'column' : 'row', gap: 16, flexWrap: cols === 2 ? 'wrap' : 'nowrap' }}>
      {PLANS.map((p) => {
        const price = planPrice(p, cycle);
        const isCurrent = current === p.id && currentCycle === cycle;
        return (
          <View
            key={p.id}
            style={[
              t.common.panel,
              { flex: 1, minWidth: cols === 2 ? '45%' : 0, padding: 24, gap: 14 },
              p.highlight && { borderColor: t.palette.brand, borderWidth: 1.5 },
            ]}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
              <Text style={t.type.h3}>{p.name}</Text>
              {isCurrent ? <Badge label="Current" tone="up" dot /> : p.highlight ? <Badge label="Most popular" tone="brand" /> : null}
            </View>
            <Text style={[t.type.meta, { minHeight: 36 }]}>{p.tagline}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', gap: 4 }}>
              <Text style={[t.type.h1, { fontSize: 34 }]}>{price === null ? 'Custom' : `$${price}`}</Text>
              {price !== null ? <Text style={t.type.meta}>/ month{price > 0 && cycle === 'yearly' ? ', billed yearly' : ''}</Text> : null}
            </View>
            <Button
              label={isCurrent ? 'Current plan' : (ctaFor?.(p.id) ?? (p.id === 'enterprise' ? 'Contact sales' : p.monthly === 0 ? 'Downgrade' : 'Choose ' + p.name))}
              variant={p.highlight ? 'primary' : 'secondary'}
              full
              disabled={isCurrent}
              onPress={() => onChoose(p.id)}
            />
            <View style={{ gap: 9, marginTop: 4 }}>
              {p.features.map((f) => (
                <View key={f} style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
                  <Icon name="check" size={15} color={t.palette.upText} />
                  <Text style={[t.type.meta, { flex: 1, color: t.palette.fg2 }]}>{f}</Text>
                </View>
              ))}
            </View>
          </View>
        );
      })}
    </View>
  );
}

export function InvoiceDetail() {
  const t = useTheme();
  const nav = useNav();
  const now = useNow();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state } = useWorkspace();
  const inv = useMemo(() => seedInvoices(now).find((i) => i.id === id), [id, now]);
  if (!inv) return <Page><EmptyState icon="reports" title="Invoice not found" action={{ label: 'Back to billing', href: nav.href('/settings/billing') }} /></Page>;
  const subtotal = invoiceTotal(inv);
  const tax = subtotal * 0.18;
  return (
    <Page width={860}>
      <PageHeader
        eyebrow="Billing"
        title={`Invoice ${inv.number}`}
        actions={
          <>
            <Button label="Back" variant="ghost" icon="chevronLeft" href={nav.href('/settings/billing')} />
            <Button label="Download PDF" icon="download" variant="secondary" onPress={() => Platform.OS === 'web' && typeof window !== 'undefined' && window.print()} />
          </>
        }
      />
      <Card>
        <View style={{ gap: 28, padding: 8 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 16 }}>
            <View style={{ gap: 8 }}>
              <Logo size={26} />
              <Text style={t.type.small}>Wake Labs Pvt. Ltd. (demo){'\n'}Bengaluru, India</Text>
            </View>
            <View style={{ alignItems: 'flex-end', gap: 4 }}>
              <Badge label={inv.status === 'paid' ? 'Paid' : 'Upcoming'} tone={inv.status === 'paid' ? 'up' : 'warn'} dot />
              <Text style={t.type.figureMeta}>Issued {fmtDayYear(inv.issuedAt)}</Text>
              <Text style={t.type.figureMeta}>
                Period {fmtDay(inv.periodStart)} – {fmtDay(inv.periodEnd)}
              </Text>
            </View>
          </View>
          <View style={{ gap: 4 }}>
            <Text style={t.type.section}>Billed to</Text>
            <Text style={[t.type.label, { color: t.palette.fg }]}>{state.workspace.name}</Text>
            <Text style={t.type.small}>
              {state.workspace.address}
              {'\n'}
              {state.workspace.taxId}
            </Text>
          </View>
          <View>
            <View style={{ flexDirection: 'row', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: t.palette.border }}>
              <Text style={[t.type.section, { flex: 3 }]}>Description</Text>
              <Text style={[t.type.section, { flex: 1, textAlign: 'right' }]}>Qty</Text>
              <Text style={[t.type.section, { flex: 1, textAlign: 'right' }]}>Unit</Text>
              <Text style={[t.type.section, { flex: 1, textAlign: 'right' }]}>Amount</Text>
            </View>
            {inv.lines.map((l) => (
              <View key={l.description} style={{ flexDirection: 'row', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: t.palette.line }}>
                <Text style={[t.type.meta, { flex: 3, color: t.palette.fg }]}>{l.description}</Text>
                <Text style={[t.type.figureMeta, { flex: 1, textAlign: 'right' }]}>{l.quantity}</Text>
                <Text style={[t.type.figureMeta, { flex: 1, textAlign: 'right' }]}>{fmtUsd(l.unit)}</Text>
                <Text style={[t.type.figureMeta, { flex: 1, textAlign: 'right', color: t.palette.fg }]}>{fmtUsd(l.unit * l.quantity)}</Text>
              </View>
            ))}
            <View style={{ alignSelf: 'flex-end', width: 280, maxWidth: '100%', marginTop: 12 }}>
              <KeyValue label="Subtotal" value={fmtUsd(subtotal)} mono />
              <KeyValue label="GST 18%" value={fmtUsd(tax)} mono />
              <KeyValue label="Total" value={fmtUsd(subtotal + tax)} mono />
            </View>
          </View>
          <Text style={t.type.small}>Charged to {state.workspace.card.brand} •••• {state.workspace.card.last4}. Questions? billing@wake.example</Text>
        </View>
      </Card>
    </Page>
  );
}

export function IntegrationsSettings() {
  const t = useTheme();
  const toast = useToast();
  const { state, ws } = useWorkspace();
  const { atLeast } = useBreakpoint();
  const cats = ['Messaging', 'Incident', 'Data', 'Automation'] as const;
  return (
    <Page width={1080}>
      <PageHeader eyebrow="Settings" title="Integrations" description="Send Wake events to the tools your desk already lives in." />
      {cats.map((c) => (
        <View key={c} style={{ gap: 12 }}>
          <Text style={t.type.section}>{c}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16 }}>
            {INTEGRATIONS.filter((i) => i.category === c).map((i) => {
              const on = state.connectedIntegrations.includes(i.id);
              return (
                <View key={i.id} style={[t.common.panel, { flexBasis: atLeast('md') ? '31%' : '100%', flexGrow: 1, padding: 18, gap: 10 }]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    <View style={{ width: 38, height: 38, borderRadius: 10, backgroundColor: t.palette.board, alignItems: 'center', justifyContent: 'center' }}>
                      <Text style={[t.type.title, { color: t.palette.accentText }]}>{i.glyph}</Text>
                    </View>
                    <Text style={[t.type.title, { flex: 1 }]}>{i.name}</Text>
                    <Switch value={on} onChange={() => (ws.toggleIntegration(i.id), toast.show({ title: `${i.name} ${on ? 'disconnected' : 'connected'}` }))} accessibilityLabel={`${i.name} connected`} />
                  </View>
                  <Text style={t.type.meta}>{i.description}</Text>
                  {on ? <Badge label="Connected" tone="up" dot /> : null}
                </View>
              );
            })}
          </View>
        </View>
      ))}
    </Page>
  );
}

export function AuditLogSettings() {
  const now = useNow();
  const { state } = useWorkspace();
  const [cat, setCat] = useState<'all' | AuditEvent['category']>('all');
  const [q, setQ] = useState('');
  const [limit, setLimit] = useState(40);
  const rows = state.audit.filter((e) => (cat === 'all' || e.category === cat) && (!q || `${e.actor} ${e.action} ${e.target}`.toLowerCase().includes(q.toLowerCase())));
  return (
    <Page width={1120}>
      <PageHeader eyebrow="Settings" title="Audit log" description="Who did what, when, from where. Kept for 365 days on Team plans." />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
        <TextField value={q} onChangeText={setQ} placeholder="Search actor, action or target" icon="search" style={{ flex: 1, minWidth: 220, maxWidth: 360 }} />
        <Pills
          size="sm"
          scrollable
          value={cat}
          onChange={setCat}
          options={[
            { value: 'all', label: 'All' },
            { value: 'auth', label: 'Auth' },
            { value: 'team', label: 'Team' },
            { value: 'billing', label: 'Billing' },
            { value: 'alerts', label: 'Alerts' },
            { value: 'developer', label: 'Developer' },
            { value: 'watchlists', label: 'Watchlists' },
            { value: 'settings', label: 'Settings' },
          ]}
        />
      </View>
      <Card padded={false}>
        <DataTable
          rows={rows.slice(0, limit)}
          keyOf={(e) => e.id}
          dense
          empty={<EmptyState compact icon="history" title="No events match" />}
          columns={[
            { key: 't', header: 'When', width: 110, render: (e) => <Cell mono muted>{formatAgo(e.at, now)}</Cell> },
            { key: 'a', header: 'Actor', render: (e) => <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Avatar name={e.actor} size={22} /><Cell strong>{e.actor}</Cell></View> },
            { key: 'x', header: 'Action', flex: 1.6, render: (e) => <Cell>{`${e.action} · ${e.target}`}</Cell> },
            { key: 'c', header: 'Category', hideBelow: 'md', render: (e) => <Badge label={e.category} /> },
            { key: 'i', header: 'IP', hideBelow: 'lg', render: (e) => <Cell mono muted>{e.ip}</Cell> },
          ]}
        />
        {rows.length > limit ? (
          <View style={{ padding: 16, alignItems: 'center' }}>
            <Button label="Load more" variant="secondary" onPress={() => setLimit((l) => l + 40)} />
          </View>
        ) : null}
      </Card>
    </Page>
  );
}

export function DangerSettings() {
  const t = useTheme();
  const toast = useToast();
  const router = useRouter();
  const { state, ws } = useWorkspace();
  const { signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState('');
  const exportAll = () => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return toast.show({ title: 'Exports download in the web app', tone: 'idle' });
    const url = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `wake-${state.workspace.slug}-export.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast.show({ title: 'Workspace exported', body: a.download });
  };
  return (
    <Page width={900}>
      <PageHeader eyebrow="Settings" title="Danger zone" description="Actions here are permanent. Each one asks before it does anything." />
      <Card>
        <FormSection title="Export workspace data" description="Everything: members, watchlists, notes, rules, audit log — as JSON." first>
          <Button label="Download export" icon="download" variant="secondary" onPress={exportAll} />
        </FormSection>
        <FormSection title="Reset demo data" description="Restore the seeded team, invoices and watchlists. Your live alert rules are kept.">
          <Button
            label="Reset demo"
            icon="refresh"
            variant="secondary"
            onPress={() => void confirmDestructive({ title: 'Reset demo data?', message: 'Watchlists, notes and settings go back to the seed.', confirmLabel: 'Reset' }).then(async (ok) => {
                if (!ok) return;
                await ws.reset();
                toast.show({ title: 'Demo data reset' });
              })}
          />
        </FormSection>
        <FormSection title="Delete workspace" description={`Permanently delete ${state.workspace.name}, its watchlists, notes and API keys. Members lose access.`} last>
          <Callout tone="bad" title="This can’t be undone" body="We keep nothing after 30 days. Export first if you might need it." />
          <Button label="Delete workspace" variant="danger" icon="trash" onPress={() => setOpen(true)} />
        </FormSection>
      </Card>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Delete workspace"
        description={`Type ${state.workspace.name} to confirm.`}
        dismissable={false}
        footer={
          <>
            <Button label="Cancel" variant="ghost" onPress={() => setOpen(false)} />
            <Button
              label="Delete forever"
              variant="danger"
              disabled={confirm !== state.workspace.name}
              onPress={() => {
                setOpen(false);
                void ws.reset().then(() => {
                  signOut('signout');
                  router.replace('/');
                });
              }}
            />
          </>
        }
      >
        <TextField label="Workspace name" value={confirm} onChangeText={setConfirm} autoCapitalize="none" placeholder={state.workspace.name} />
        <Text style={t.type.small}>In this demo, “delete” resets the seed and signs you out.</Text>
      </Dialog>
    </Page>
  );
}
