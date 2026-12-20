import { isAddress } from '@wallet-monitor/core/domain/config';
import { useAcademyProgress } from '@wallet-monitor/core/saas/academy';
import type { BillingCycle, PlanId } from '@wallet-monitor/core/saas/demo';
import { findPlan, planPrice } from '@wallet-monitor/core/saas/demo';
import { fmtDayYear, fmtNum, fmtPct, fmtUsd } from '@wallet-monitor/core/saas/format';
import {
  MIN_PAYOUT,
  REWARD_MONTHS,
  TIERS,
  TOP_REFERRERS,
  TRIAL_DAYS,
  type Referral,
  estimateEarnings,
  inviteLink,
  monthlyEarnings,
  nextPayoutDate,
  pointsFor,
  referralEarned,
  referralStatus,
  rewards,
  seedReferrals,
  summarizeReferrals,
  tierFor,
  useRewardsSettings,
  validateInviteCode,
} from '@wallet-monitor/core/saas/rewards';
import { useWorkspace } from '@wallet-monitor/core/saas/workspace';
import { useNow, useStore } from '@wallet-monitor/core/state/hooks';
import { useSession } from '@wallet-monitor/core/state/SessionProvider';
import { usePaper } from '@wallet-monitor/core/trade/store';
import * as Clipboard from 'expo-clipboard';
import React, { useMemo, useState } from 'react';
import { Linking, Share, Text, View } from 'react-native';
import { Icon } from '../../components';
import { Badge, type BadgeTone } from '../../ds/Badge';
import { Button } from '../../ds/Button';
import { Callout, Stat } from '../../ds/Feedback';
import { TextField } from '../../ds/Field';
import { Dialog, useToast } from '../../ds/Overlay';
import { type LinkPressState, PressableLink } from '../../ds/PressableLink';
import { BarChart, useFillHeight } from '../../ds/charts';
import { Card, Grid, PageHeader, Split } from '../../ds/Surface';
import { Cell, type Column, DataTable } from '../../ds/Table';
import { Pills } from '../../ds/Tabs';
import { AnimatedNumber, wakeTag } from '../../motion';
import { useBreakpoint } from '../../responsive';
import { radius, space } from '../../theme';
import { useTheme } from '../../ThemeProvider';
import { Page, useNav } from '../Page';

const DAY = 86_400_000;
const planPriceOf = (plan: PlanId, cycle: BillingCycle) => planPrice(findPlan(plan), cycle) ?? 0;

const STATUS: Record<ReturnType<typeof referralStatus>, { label: string; tone: BadgeTone }> = {
  trial: { label: 'On trial', tone: 'warn' },
  active: { label: 'Subscribed', tone: 'up' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
  free: { label: 'Free plan', tone: 'neutral' },
};

/**
 * Rewards: invite people, earn a share of what they pay, and climb tiers with points earned by
 * learning and practising. The invitees are demo data; the points are real, counted from what
 * you have done in this browser, so the page answers "what do I do next?" with a link.
 */
export default function Rewards() {
  const t = useTheme();
  const toast = useToast();
  const now = useNow();
  const session = useSession();
  const alerts = useStore(session.alerts.state);
  const { state: ws } = useWorkspace();
  const progress = useAcademyProgress();
  const { state: paper } = usePaper();
  const settings = useRewardsSettings();
  const [payoutOpen, setPayoutOpen] = useState(false);

  const today = Math.floor(now / DAY) * DAY;
  const referrals = useMemo(() => seedReferrals(today), [today]);
  const summary = summarizeReferrals(referrals, now);
  const months = monthlyEarnings(referrals, now, 6);

  const activity = {
    lessons: progress.completed.length,
    quizRight: Object.values(progress.quiz).filter(Boolean).length,
    paperTrades: paper.account.fills.filter((f) => (f.reason === 'market' || f.reason === 'limit') && !f.copyId).length,
    copies: paper.copies.length,
    alertRules: Object.keys(alerts.rules).length,
    subscribedReferrals: summary.subscribed,
  };
  const points = pointsFor(activity);
  const level = tierFor(points.total);
  const code = settings.code ?? ws.workspace.slug;
  const link = inviteLink(code);

  const copyLink = () => {
    void Clipboard.setStringAsync(link);
    toast.show({ title: 'Invite link copied', body: link });
  };

  return (
    <Page>
      <PageHeader
        eyebrow="Learn & earn"
        title="Rewards"
        description={`Invite traders to Wake. They get ${TRIAL_DAYS} days of Pro free; when they subscribe, you earn a share of what they pay for ${REWARD_MONTHS} months, in USDC. Points from learning and practising raise your tier and your share.`}
        actions={
          <>
            <Button label="Payout settings" variant="secondary" icon="bank" onPress={() => setPayoutOpen(true)} />
            <Button label="Copy invite link" icon="link" onPress={copyLink} />
          </>
        }
      />

      <Grid cols={4} min={2} stagger>
        <Card tone="up">
          <Stat label="Earned to date" value={fmtUsd(summary.earned)} numeric={{ value: summary.earned, format: (v) => fmtUsd(v) }} caption={`${fmtUsd(summary.paidOut)} paid out so far`} icon="coins" />
        </Card>
        <Card>
          <Stat label="Next payout" value={fmtUsd(summary.pending)} numeric={{ value: summary.pending, format: (v) => fmtUsd(v) }} caption={summary.pending >= MIN_PAYOUT ? `On ${fmtDayYear(nextPayoutDate(now))}` : `Paid once it reaches ${fmtUsd(MIN_PAYOUT, { dp: 0 })}`} icon="bank" />
        </Card>
        <Card>
          <Stat label="Subscribers" value={String(summary.subscribed)} numeric={{ value: summary.subscribed, format: (v) => String(Math.round(v)) }} caption={`${summary.invited} invited · ${summary.trialing} on trial`} icon="team" />
        </Card>
        <Card tone="brand">
          <Stat label="Your tier" value={`${level.tier.name} · ${fmtPct(level.tier.share, { dp: 0 })}`} caption={`${fmtNum(points.total, 0)} points`} icon="trophy" />
        </Card>
      </Grid>

      <Split ratio={[3, 2]}>
        <InviteCard
          link={link}
          code={code}
          custom={!!settings.code}
          canCustomise={level.tier.min >= TIERS[1].min}
          onCopy={copyLink}
          share={level.tier.share}
          payoutAddress={settings.payoutAddress}
          pending={summary.pending}
          onPayout={() => setPayoutOpen(true)}
        />
        <TierCard total={points.total} level={level} />
      </Split>

      <Split ratio={[3, 2]}>
        <EarningsCard months={months} runRate={summary.monthlyRunRate} />
        <PointsCard rows={points.rows} total={points.total} />
      </Split>

      <InviteesCard referrals={referrals} now={now} />

      <Split ratio={[3, 2]}>
        <Calculator share={level.tier.share} tierName={level.tier.name} />
        <Leaderboard myPoints={points.total} myInvited={summary.invited} me={ws.workspace.name} />
      </Split>

      <Card title="How rewards work">
        <Grid cols={2} min={1} gap="xl">
          {[
            ['Who counts as your invitee?', 'Anyone who signs up through your link or enters your code within 30 days of clicking it. The last link they clicked wins.'],
            ['When do I get paid?', `On the 1st of each month, in USDC on Hyperliquid, for what invitees paid the month before. Balances under ${fmtUsd(MIN_PAYOUT, { dp: 0 })} roll over.`],
            ['Does my share change if my tier changes?', 'Your share is fixed for each invitee on the day they join, so a new tier raises what you earn from everyone you invite after it.'],
            ['What do points cost me?', 'Nothing. Points come from finishing lessons, answering questions, practising on paper and inviting people. They never expire.'],
          ].map(([q, a]) => (
            <View key={q} style={{ gap: 4 }}>
              <Text style={[t.type.label, { color: t.palette.fg, fontSize: 14, fontWeight: '600' }]}>{q}</Text>
              <Text style={[t.type.meta, { color: t.palette.fg2, fontSize: 14, lineHeight: 21 }]}>{a}</Text>
            </View>
          ))}
        </Grid>
        <View style={{ marginTop: space.xl }}>
          <Callout tone="idle" icon="info" title="This is a demo" body="Invitees, earnings and payouts are simulated. Your points are real: they count the lessons, paper trades, copies and alert rules in this browser." />
        </View>
      </Card>

      <PayoutDialog key={settings.payoutAddress ?? 'none'} open={payoutOpen} onClose={() => setPayoutOpen(false)} current={settings.payoutAddress} />
    </Page>
  );
}

function InviteCard({
  link,
  code,
  custom,
  canCustomise,
  onCopy,
  share,
  payoutAddress,
  pending,
  onPayout,
}: {
  link: string;
  code: string;
  custom: boolean;
  canCustomise: boolean;
  onCopy: () => void;
  share: number;
  payoutAddress: string | null;
  pending: number;
  onPayout: () => void;
}) {
  const t = useTheme();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(code);
  const [touched, setTouched] = useState(false);
  const error = validateInviteCode(draft);
  const message = `I follow Hyperliquid’s smart money with Wake. Here are ${TRIAL_DAYS} days of Pro, free: ${link}`;

  const saveCode = () => {
    setTouched(true);
    if (error) return;
    rewards.setCode(draft);
    setEditing(false);
    toast.show({ title: 'Invite code updated', body: inviteLink(draft.trim().toLowerCase()) });
  };

  const shareLink = async () => {
    try {
      await Share.share({ message, url: link, title: 'Wake invite' });
    } catch {
      onCopy();
    }
  };

  return (
    <Card
      tone="brand"
      title="Your invite link"
      subtitle={custom ? 'Custom code' : 'Based on your workspace name'}
      footer={
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.md }}>
          <Icon name="bank" size={16} color={payoutAddress ? t.palette.upText : t.palette.gold} />
          <Text style={[t.type.meta, { flex: 1, minWidth: 180 }]} numberOfLines={2}>
            {payoutAddress ? `Payouts go to ${payoutAddress.slice(0, 6)}…${payoutAddress.slice(-4)} on Hyperliquid.` : `Add a payout address to receive your ${fmtUsd(pending)} pending.`}
          </Text>
          <Button label={payoutAddress ? 'Change' : 'Add address'} size="sm" variant={payoutAddress ? 'ghost' : 'secondary'} flush={payoutAddress ? 'end' : undefined} onPress={onPayout} />
        </View>
      }
    >
      <View style={{ gap: space.lg }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.xs, paddingLeft: space.md, borderRadius: radius.md, borderWidth: 1, borderColor: t.palette.border, backgroundColor: t.palette.board }}>
          <Icon name="link" size={16} color={t.palette.muted} />
          <Text style={[t.type.label, t.common.mono, { flex: 1, color: t.palette.fg }]} numberOfLines={1} selectable>
            {link}
          </Text>
          <Button label="Copy" size="sm" icon="copy" onPress={onCopy} />
        </View>

        {editing ? (
          <View style={{ gap: space.sm }}>
            <TextField
              label="Invite code"
              value={draft}
              onChangeText={setDraft}
              onBlur={() => setTouched(true)}
              onSubmitEditing={saveCode}
              autoCapitalize="none"
              mono
              autoFocus
              hint="3–20 letters, numbers or hyphens"
              error={touched ? error : null}
            />
            <View style={{ flexDirection: 'row', gap: space.sm }}>
              <Button label="Save code" size="sm" onPress={saveCode} />
              <Button label="Cancel" size="sm" variant="ghost" onPress={() => (setEditing(false), setDraft(code), setTouched(false))} />
            </View>
          </View>
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' }}>
            <Button label="Share" variant="secondary" size="sm" icon="share" onPress={() => void shareLink()} />
            <Button label="Email" variant="secondary" size="sm" icon="mail" onPress={() => void Linking.openURL(`mailto:?subject=${encodeURIComponent('Try Wake: follow the smart money on Hyperliquid')}&body=${encodeURIComponent(message)}`)} />
            <Button label="Post on X" variant="secondary" size="sm" icon="send" onPress={() => void Linking.openURL(`https://x.com/intent/post?text=${encodeURIComponent(message)}`)} />
            <View style={{ flex: 1 }} />
            <Button
              label="Change code"
              variant="ghost"
              size="sm"
              icon="edit"
              flush="end"
              disabled={!canCustomise}
              accessibilityHint={canCustomise ? undefined : 'Custom codes unlock at the Swell tier'}
              onPress={() => (setDraft(code), setEditing(true))}
            />
          </View>
        )}

        <View style={{ flexDirection: 'row', gap: space.md, flexWrap: 'wrap' }}>
          {[
            { icon: 'share' as const, title: 'Share your link', body: 'With your desk, your group chat or your followers.' },
            { icon: 'gift' as const, title: `They get ${TRIAL_DAYS} days of Pro`, body: 'Free, with no card needed to start.' },
            { icon: 'coins' as const, title: `You earn ${fmtPct(share, { dp: 0 })}`, body: `Of what they pay for ${REWARD_MONTHS} months, in USDC.` },
          ].map((s, i) => (
            <View key={s.title} style={{ flex: 1, minWidth: 160, gap: 6, padding: space.md, borderRadius: radius.md, backgroundColor: t.palette.board }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
                <Text style={[t.type.small, t.common.mono, { color: t.palette.accentText }]}>{i + 1}</Text>
                <Icon name={s.icon} size={16} color={t.palette.accentText} />
              </View>
              <Text style={[t.type.label, { color: t.palette.fg }]}>{s.title}</Text>
              <Text style={t.type.small}>{s.body}</Text>
            </View>
          ))}
        </View>
      </View>
    </Card>
  );
}

function EarningsCard({ months, runRate }: { months: readonly { t: number; v: number }[]; runRate: number }) {
  const chart = useFillHeight(200);
  return (
    <Card title="Earnings" subtitle="Your share of invitees’ payments, by month" action={<Badge label={`${fmtUsd(runRate)}/mo now`} tone="up" />}>
      <View {...chart.box}>
        <BarChart data={months} height={chart.height} format={(v) => fmtUsd(v, { dp: 0 })} label="Referral earnings by month" />
      </View>
    </Card>
  );
}

function TierCard({ total, level }: { total: number; level: ReturnType<typeof tierFor> }) {
  const t = useTheme();
  return (
    <Card title="Your tier" subtitle={level.next ? `${fmtNum(level.toNext, 0)} points to ${level.next.name}` : 'The top tier'}>
      <View style={{ gap: space.lg }}>
        <View style={{ gap: space.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
            <Text style={[t.type.h2, { fontSize: 28, lineHeight: 34 }]}>{level.tier.name}</Text>
            <Text style={[t.type.label, t.common.mono]}>{fmtNum(total, 0)} pts</Text>
          </View>
          <View
            style={{ height: 8, borderRadius: radius.pill, backgroundColor: t.palette.raised, overflow: 'hidden' }}
            accessibilityRole="progressbar"
            accessibilityLabel={level.next ? `Progress to ${level.next.name}` : 'Top tier reached'}
            accessibilityValue={{ min: 0, max: 100, now: Math.round(level.progress * 100) }}
          >
            <View {...wakeTag('bar-fill')} style={{ width: `${level.progress * 100}%`, height: '100%', backgroundColor: t.palette.brand, borderRadius: radius.pill }} />
          </View>
        </View>
        <View>
          {TIERS.map((tier) => {
            const here = tier.id === level.tier.id;
            const reached = total >= tier.min;
            return (
              <View
                key={tier.id}
                style={{
                  flexDirection: 'row',
                  alignItems: 'flex-start',
                  gap: space.md,
                  paddingVertical: space.sm,
                  paddingHorizontal: space.md,
                  marginHorizontal: -space.md,
                  borderRadius: radius.md,
                  backgroundColor: here ? t.palette.accentTint : 'transparent',
                }}
              >
                <View style={{ paddingTop: 2 }}>
                  <Icon name={reached ? 'checkCircle' : 'lock'} size={16} color={here ? t.palette.accentText : reached ? t.palette.upText : t.palette.faint} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.sm }}>
                    <Text style={[t.type.label, { color: here ? t.palette.fg : reached ? t.palette.fg2 : t.palette.muted, fontWeight: here ? '600' : '500' }]}>
                      {tier.name} · {fmtPct(tier.share, { dp: 0 })}
                    </Text>
                    <Text style={[t.type.small, t.common.mono]}>{tier.min ? `${fmtNum(tier.min, 0)} pts` : 'Start'}</Text>
                  </View>
                  {here || tier.id === level.next?.id ? <Text style={t.type.small}>{tier.perks.slice(1).join(' · ')}</Text> : null}
                </View>
              </View>
            );
          })}
        </View>
      </View>
    </Card>
  );
}

function PointsCard({ rows, total }: { rows: ReturnType<typeof pointsFor>['rows']; total: number }) {
  const t = useTheme();
  const nav = useNav();
  const { atLeast } = useBreakpoint();
  const padX = atLeast('sm') ? space.xl : space.lg;
  return (
    <Card title="Earn points" subtitle={`${fmtNum(total, 0)} so far, counted from this browser`} padded={false}>
      {rows.map((r) => {
        const capped = r.cap !== null && r.cap > 1;
        const maxed = r.cap !== null && r.count >= r.cap;
        const content = (
          <>
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Text style={[t.type.label, { color: t.palette.fg }]} numberOfLines={2}>
                {r.label}
              </Text>
              <Text style={t.type.small}>
                +{r.each} each{capped ? ` · ${Math.min(r.count, r.cap!)} of ${r.cap}` : r.id === 'joined' ? '' : ` · ${r.count} so far`}
              </Text>
            </View>
            <Text style={[t.type.label, t.common.mono, { color: r.points ? t.palette.upText : t.palette.muted }]}>{r.points ? `+${fmtNum(r.points, 0)}` : '0'}</Text>
            {r.id === 'joined' || maxed ? <Icon name="check" size={15} color={t.palette.upText} /> : <Icon name="chevronRight" size={15} color={t.palette.muted} />}
          </>
        );
        const row = { flexDirection: 'row' as const, alignItems: 'center' as const, gap: space.md, paddingHorizontal: padX, paddingVertical: space.md, borderTopWidth: 1, borderTopColor: t.palette.line };
        return r.id === 'joined' || maxed ? (
          <View key={r.id} style={row}>
            {content}
          </View>
        ) : (
          <PressableLink
            key={r.id}
            href={nav.href(r.path)}
            style={({ hovered, focused }: LinkPressState) => ({
              ...row,
              backgroundColor: hovered ? t.palette.board : 'transparent',
              ...(focused ? { outlineColor: t.palette.brand, outlineWidth: 2, outlineStyle: 'solid' as const, outlineOffset: -2 } : null),
            })}
          >
            {content}
          </PressableLink>
        );
      })}
    </Card>
  );
}

function InviteesCard({ referrals, now }: { referrals: readonly Referral[]; now: number }) {
  const rows = [...referrals].sort((a, b) => b.joinedAt - a.joinedAt);
  const columns: Column<Referral>[] = [
    { key: 'name', header: 'Invitee', flex: 1.4, render: (r) => <Cell strong>{r.name}</Cell> },
    { key: 'joined', header: 'Joined', flex: 1, hideBelow: 'sm', render: (r) => <Cell muted>{fmtDayYear(r.joinedAt)}</Cell> },
    { key: 'plan', header: 'Plan', flex: 1, render: (r) => <Cell>{`${findPlan(r.plan).name}${r.plan === 'free' ? '' : r.cycle === 'yearly' ? ' · yearly' : ' · monthly'}`}</Cell> },
    {
      key: 'status',
      header: 'Status',
      flex: 1,
      render: (r) => {
        const s = STATUS[referralStatus(r, now)];
        return <Badge label={s.label} tone={s.tone} dot={s.tone === 'up'} />;
      },
    },
    { key: 'share', header: 'Your share', flex: 0.8, align: 'right', hideBelow: 'md', render: (r) => <Cell mono align="right">{fmtPct(r.share, { dp: 0 })}</Cell> },
    { key: 'earned', header: 'Earned', flex: 0.9, align: 'right', render: (r) => <Cell mono strong align="right">{fmtUsd(referralEarned(r, now))}</Cell> },
  ];
  return (
    <Card title="Your invitees" subtitle={`${referrals.length} people · names shortened for their privacy`} padded={false}>
      <DataTable columns={columns} rows={rows} keyOf={(r) => r.id} rowLabel={(r) => `${r.name}, ${STATUS[referralStatus(r, now)].label}`} />
    </Card>
  );
}

function Calculator({ share, tierName }: { share: number; tierName: string }) {
  const t = useTheme();
  const [friends, setFriends] = useState<'5' | '10' | '25' | '50'>('10');
  const [plan, setPlan] = useState<Extract<PlanId, 'pro' | 'team'>>('pro');
  const [cycle, setCycle] = useState<BillingCycle>('monthly');
  const est = estimateEarnings(Number(friends), plan, cycle, share);
  const top = estimateEarnings(Number(friends), plan, cycle, TIERS[TIERS.length - 1].share);
  return (
    <Card title="Estimate your earnings" subtitle={`At your ${tierName} share of ${fmtPct(share, { dp: 0 })}`}>
      <View style={{ gap: space.lg }}>
        <View style={{ gap: space.md }}>
          <Field label="People who subscribe">
            <Pills size="sm" accessibilityLabel="People who subscribe" value={friends} onChange={setFriends} options={(['5', '10', '25', '50'] as const).map((v) => ({ value: v, label: v }))} />
          </Field>
          <Field label="Their plan">
            <Pills size="sm" accessibilityLabel="Their plan" value={plan} onChange={setPlan} options={[{ value: 'pro', label: `Pro · $${findPlan('pro').monthly}` }, { value: 'team', label: `Team · $${findPlan('team').monthly}` }]} />
          </Field>
          <Field label="Billing">
            <Pills size="sm" accessibilityLabel="Billing" value={cycle} onChange={setCycle} options={[{ value: 'monthly', label: 'Monthly' }, { value: 'yearly', label: 'Yearly' }]} />
          </Field>
        </View>
        <View style={{ flexDirection: 'row', gap: space.md, flexWrap: 'wrap' }}>
          <View style={{ flex: 1, minWidth: 150, padding: space.lg, borderRadius: radius.md, backgroundColor: t.palette.board, gap: 4 }}>
            <Text style={t.type.section}>Each month</Text>
            <AnimatedNumber value={est.monthly} format={(v) => fmtUsd(v, { dp: 0 })} style={[t.type.h2, t.common.mono, { fontSize: 26 }]} />
          </View>
          <View style={{ flex: 1, minWidth: 150, padding: space.lg, borderRadius: radius.md, backgroundColor: t.palette.accentTint, gap: 4 }}>
            <Text style={t.type.section}>Over {REWARD_MONTHS} months</Text>
            <AnimatedNumber value={est.total} format={(v) => fmtUsd(v, { dp: 0 })} style={[t.type.h2, t.common.mono, { fontSize: 26, color: t.palette.accentText }]} />
          </View>
        </View>
        <Text style={[t.type.small, t.common.mono]}>
          {friends} × {fmtUsd(planPriceOf(plan, cycle), { dp: 0 })}/mo × {fmtPct(share, { dp: 0 })} × {REWARD_MONTHS} months
        </Text>
        {share < TIERS[TIERS.length - 1].share ? <Text style={t.type.small}>At the {TIERS[TIERS.length - 1].name} tier, the same invites would earn {fmtUsd(top.total, { dp: 0 })}.</Text> : null}
      </View>
    </Card>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  const t = useTheme();
  const { atLeast } = useBreakpoint();
  return (
    <View style={{ flexDirection: atLeast('sm') ? 'row' : 'column', alignItems: atLeast('sm') ? 'center' : 'flex-start', gap: atLeast('sm') ? space.md : 6 }}>
      <Text style={[t.type.label, atLeast('sm') && { width: 160 }]}>{label}</Text>
      {children}
    </View>
  );
}

function Leaderboard({ myPoints, myInvited, me }: { myPoints: number; myInvited: number; me: string }) {
  const t = useTheme();
  const { atLeast } = useBreakpoint();
  const rows = [...TOP_REFERRERS.map((r) => ({ ...r, you: false })), { name: me, points: myPoints, invited: myInvited, you: true }].sort((a, b) => b.points - a.points);
  return (
    <Card title="Top referrers" subtitle="This month, across Wake" padded={false}>
      {rows.map((r, i) => (
        <View
          key={r.name}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: space.md,
            paddingHorizontal: atLeast('sm') ? space.xl : space.lg,
            paddingVertical: 10,
            borderTopWidth: 1,
            borderTopColor: t.palette.line,
            backgroundColor: r.you ? t.palette.accentTint : 'transparent',
          }}
        >
          <Text style={[t.type.small, t.common.mono, { width: 18, color: i < 3 ? t.palette.accentText : t.palette.muted }]}>{i + 1}</Text>
          <Text style={[t.type.label, { flex: 1, color: t.palette.fg, fontWeight: r.you ? '600' : '500' }]} numberOfLines={1}>
            {r.name}
            {r.you ? ' (you)' : ''}
          </Text>
          <Text style={t.type.small}>{r.invited} invited</Text>
          <Text style={[t.type.label, t.common.mono, { width: 64, textAlign: 'right' }]}>{fmtNum(r.points, 0)}</Text>
        </View>
      ))}
    </Card>
  );
}

function PayoutDialog({ open, onClose, current }: { open: boolean; onClose: () => void; current: string | null }) {
  const toast = useToast();
  const [address, setAddress] = useState(current ?? '');
  const [touched, setTouched] = useState(false);
  const value = address.trim().toLowerCase();
  const error = !value ? 'Enter the address to pay.' : isAddress(value) ? null : 'That is not a valid address (0x followed by 40 hex characters).';
  const save = () => {
    setTouched(true);
    if (error) return;
    rewards.setPayoutAddress(value);
    toast.show({ title: 'Payout address saved', body: `${value.slice(0, 6)}…${value.slice(-4)}` });
    onClose();
  };
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Payout settings"
      description={`Earnings are paid in USDC to a Hyperliquid address on the 1st of each month, once they reach ${fmtUsd(MIN_PAYOUT, { dp: 0 })}.`}
      footer={
        <>
          <Button label="Cancel" variant="ghost" onPress={onClose} />
          <Button label="Save address" onPress={save} />
        </>
      }
    >
      <TextField
        label="Payout address"
        value={address}
        onChangeText={setAddress}
        onBlur={() => setTouched(true)}
        onSubmitEditing={save}
        placeholder="0x…"
        autoCapitalize="none"
        mono
        hint="Use an address you control on Hyperliquid. Payouts cannot be reversed."
        error={touched ? error : null}
      />
    </Dialog>
  );
}
