import { useEffect, useSyncExternalStore } from 'react';
import { DebouncedWriter, asyncStorageKV, safeJsonParse } from '../data/local/storage';
import { Store } from '../shared/store';
import { NEW_UI_URL } from '../viewmodels/newUiAnnouncement';
import { type BillingCycle, type PlanId, findPlan, planPrice } from './demo';
import { REWARD_MONTHS, TIERS, TRIAL_DAYS } from './rewardsProgram';

export { MIN_PAYOUT, REWARD_MONTHS, TIERS, TRIAL_DAYS, type Tier, tierFor } from './rewardsProgram';

/**
 * Rewards: invite people to Wake and earn a share of what they pay, plus points for learning
 * and practising that set your tier (and with it your share). The referrals are demo data; the
 * points come from what you have actually done in this browser.
 */

const DAY = 86_400_000;

// ------------------------------------------------------------------ points

export interface Activity {
  readonly lessons: number;
  readonly quizRight: number;
  readonly paperTrades: number;
  readonly copies: number;
  readonly alertRules: number;
  readonly subscribedReferrals: number;
}

export interface PointsRow {
  readonly id: keyof Activity | 'joined';
  readonly label: string;
  readonly each: number;
  readonly count: number;
  /** Most of this action that counts, if capped. */
  readonly cap: number | null;
  readonly points: number;
  /** Where to go to earn more. */
  readonly path: string;
}

const RULES: readonly Omit<PointsRow, 'count' | 'points'>[] = [
  { id: 'joined', label: 'Joined Wake', each: 100, cap: 1, path: '/' },
  { id: 'subscribedReferrals', label: 'Invite someone who subscribes', each: 500, cap: null, path: '/rewards' },
  { id: 'lessons', label: 'Finish an Academy lesson', each: 50, cap: null, path: '/learn' },
  { id: 'quizRight', label: 'Answer a lesson question right first time', each: 25, cap: null, path: '/learn' },
  { id: 'copies', label: 'Start a copy', each: 100, cap: 5, path: '/copy' },
  { id: 'paperTrades', label: 'Place a paper trade', each: 10, cap: 50, path: '/trade' },
  { id: 'alertRules', label: 'Set up an alert rule', each: 30, cap: 10, path: '/alerts/new' },
];

export function pointsFor(a: Activity): { rows: PointsRow[]; total: number } {
  const rows = RULES.map((r) => {
    const raw = r.id === 'joined' ? 1 : a[r.id];
    const count = r.cap === null ? raw : Math.min(raw, r.cap);
    return { ...r, count: raw, points: count * r.each };
  });
  return { rows, total: rows.reduce((s, r) => s + r.points, 0) };
}

// ------------------------------------------------------------------ referrals

export type ReferralStatus = 'trial' | 'active' | 'cancelled' | 'free';

export interface Referral {
  readonly id: string;
  readonly name: string;
  readonly joinedAt: number;
  readonly plan: PlanId;
  readonly cycle: BillingCycle;
  /** When they stopped paying, if they did. */
  readonly cancelledAt: number | null;
  /** Your share when they joined; it stays fixed for that person. */
  readonly share: number;
}

/** Whole paid months for one referral up to `now`, within the reward window. */
export function paidMonths(r: Referral, now: number): number {
  if (!(planPrice(findPlan(r.plan), r.cycle) ?? 0)) return 0;
  const start = r.joinedAt + TRIAL_DAYS * DAY;
  const end = Math.min(now, r.cancelledAt ?? now);
  if (end < start) return 0;
  // A month is paid at its start, so the first payment lands the day the trial ends.
  return Math.min(REWARD_MONTHS, Math.floor((end - start) / (30 * DAY)) + 1);
}

export function referralStatus(r: Referral, now: number): ReferralStatus {
  if (!(planPrice(findPlan(r.plan), r.cycle) ?? 0)) return 'free';
  if (r.cancelledAt !== null && r.cancelledAt <= now) return 'cancelled';
  return now < r.joinedAt + TRIAL_DAYS * DAY ? 'trial' : 'active';
}

export function referralEarned(r: Referral, now: number): number {
  return paidMonths(r, now) * (planPrice(findPlan(r.plan), r.cycle) ?? 0) * r.share;
}

/** Each payment as [time, amount], oldest first. */
export function referralPayments(r: Referral, now: number): (readonly [number, number])[] {
  const n = paidMonths(r, now);
  const amount = (planPrice(findPlan(r.plan), r.cycle) ?? 0) * r.share;
  const start = r.joinedAt + TRIAL_DAYS * DAY;
  return Array.from({ length: n }, (_, i) => [start + i * 30 * DAY, amount] as const);
}

export interface RewardsSummary {
  readonly invited: number;
  readonly subscribed: number;
  readonly trialing: number;
  readonly earned: number;
  readonly paidOut: number;
  readonly pending: number;
  /** What active subscribers pay you each month now. */
  readonly monthlyRunRate: number;
}

/** Earnings are paid out on the 1st of each month for the month before. */
export function summarizeReferrals(rs: readonly Referral[], now: number): RewardsSummary {
  const monthStart = startOfMonth(now);
  let earned = 0;
  let paidOut = 0;
  let monthlyRunRate = 0;
  for (const r of rs) {
    for (const [t, amt] of referralPayments(r, now)) {
      earned += amt;
      if (t < monthStart) paidOut += amt;
    }
    if (referralStatus(r, now) === 'active' && paidMonths(r, now) < REWARD_MONTHS) monthlyRunRate += (planPrice(findPlan(r.plan), r.cycle) ?? 0) * r.share;
  }
  const statuses = rs.map((r) => referralStatus(r, now));
  return {
    invited: rs.length,
    subscribed: statuses.filter((s) => s === 'active' || s === 'cancelled').length,
    trialing: statuses.filter((s) => s === 'trial').length,
    earned,
    paidOut,
    pending: earned - paidOut,
    monthlyRunRate,
  };
}

/** Earnings per calendar month for the last `months` months, oldest first. */
export function monthlyEarnings(rs: readonly Referral[], now: number, months = 6): { t: number; v: number }[] {
  const out: { t: number; v: number }[] = [];
  let m = startOfMonth(now);
  for (let i = 0; i < months; i++) {
    out.unshift({ t: m, v: 0 });
    m = startOfMonth(m - DAY);
  }
  for (const r of rs) {
    for (const [t, amt] of referralPayments(r, now)) {
      for (let b = out.length - 1; b >= 0; b--) {
        if (t >= out[b].t) {
          out[b].v += amt;
          break;
        }
      }
    }
  }
  return out;
}

export function startOfMonth(t: number): number {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth(), 1).getTime();
}

export function nextPayoutDate(now: number): number {
  const d = new Date(now);
  return new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime();
}

/** What a number of invitees on one plan would pay you over the reward window. */
export function estimateEarnings(friends: number, plan: PlanId, cycle: BillingCycle, share: number): { monthly: number; total: number } {
  const monthly = Math.max(0, friends) * (planPrice(findPlan(plan), cycle) ?? 0) * share;
  return { monthly, total: monthly * REWARD_MONTHS };
}

// ------------------------------------------------------------------ demo data

const FIRST = ['Priya', 'Marco', 'Lena', 'Kenji', 'Ade', 'Sofia', 'Tom', 'Aisha', 'Diego', 'Hana', 'Owen', 'Ravi', 'Mei', 'Lukas'];
const LAST = 'SDKTOBRMVNHAPL';

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

/**
 * Fourteen invitees over the last seven months: most on Pro, a few on Team, two still trialing,
 * two who cancelled and one who stayed on the free plan. Deterministic for a given day.
 */
export function seedReferrals(now: number): Referral[] {
  const r = rng(20261216);
  const plans: readonly [PlanId, BillingCycle][] = [
    ['pro', 'monthly'], ['pro', 'yearly'], ['team', 'monthly'], ['pro', 'monthly'], ['free', 'monthly'], ['pro', 'monthly'], ['team', 'yearly'],
    ['pro', 'monthly'], ['pro', 'yearly'], ['pro', 'monthly'], ['team', 'monthly'], ['pro', 'monthly'], ['pro', 'monthly'], ['pro', 'yearly'],
  ];
  const ages = [205, 188, 171, 150, 139, 126, 108, 93, 77, 61, 48, 33, 17, 6];
  return ages.map((age, i) => {
    const joinedAt = startOfDay(now - age * DAY) + Math.floor(r() * 12) * 3_600_000;
    const cancelled = i === 3 || i === 9;
    return {
      id: `ref-${i + 1}`,
      name: `${FIRST[i]} ${LAST[i]}.`,
      joinedAt,
      plan: plans[i][0],
      cycle: plans[i][1],
      cancelledAt: cancelled ? joinedAt + (TRIAL_DAYS + 30 * (i === 3 ? 2 : 1) + 4) * DAY : null,
      share: TIERS[1].share,
    };
  });
}

function startOfDay(t: number): number {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/** This month's top referrers across Wake (demo), with you placed by your points. */
export const TOP_REFERRERS: readonly { readonly name: string; readonly points: number; readonly invited: number }[] = [
  { name: 'Halcyon Desk', points: 23_850, invited: 41 },
  { name: 'Ines M.', points: 18_200, invited: 32 },
  { name: 'Kestrel Research', points: 14_900, invited: 26 },
  { name: 'Joao P.', points: 9_350, invited: 15 },
  { name: 'Aster Labs', points: 7_600, invited: 12 },
  { name: 'Yuki T.', points: 5_100, invited: 8 },
  { name: 'Brightline Capital', points: 3_400, invited: 5 },
  { name: 'Sam R.', points: 2_150, invited: 3 },
];

// ------------------------------------------------------------------ settings

export interface RewardsSettings {
  readonly code: string | null;
  readonly payoutAddress: string | null;
}

export const REWARDS_STORAGE_KEY = 'wake:v1:rewards';
const RESERVED = new Set(['admin', 'wake', 'support', 'help', 'api', 'app', 'www', 'official', 'team']);

/** Invite codes: 3–20 lowercase letters, digits or hyphens, not starting or ending with a hyphen. */
export function validateInviteCode(raw: string): string | null {
  const code = raw.trim().toLowerCase();
  if (code.length < 3) return 'Use at least 3 characters.';
  if (code.length > 20) return 'Use 20 characters or fewer.';
  if (!/^[a-z0-9-]+$/.test(code)) return 'Use letters, numbers and hyphens only.';
  if (code.startsWith('-') || code.endsWith('-')) return 'Start and end with a letter or number.';
  if (RESERVED.has(code)) return 'That code is reserved. Try another.';
  return null;
}

export function inviteLink(code: string): string {
  return `${NEW_UI_URL}/r/${code}`;
}

const store = new Store<RewardsSettings>({ code: null, payoutAddress: null });
const writer = new DebouncedWriter(asyncStorageKV, 300);
let loaded = false;

function load(): Promise<void> {
  if (loaded) return Promise.resolve();
  loaded = true;
  return asyncStorageKV
    .getMany([REWARDS_STORAGE_KEY])
    .then((r) => {
      const p = safeJsonParse(r[REWARDS_STORAGE_KEY]) as Partial<RewardsSettings> | undefined;
      if (!p) return;
      const now = store.get();
      store.set({ code: now.code ?? (typeof p.code === 'string' ? p.code : null), payoutAddress: now.payoutAddress ?? (typeof p.payoutAddress === 'string' ? p.payoutAddress : null) });
    })
    .catch(() => undefined);
}

/** Settings change only on an explicit save, so they are written at once. */
function save(next: RewardsSettings) {
  store.set(next);
  writer.schedule(REWARDS_STORAGE_KEY, () => JSON.stringify(store.get()));
  void writer.flush();
}

export const rewards = {
  get: store.get,
  load,
  setCode(code: string) {
    save({ ...store.get(), code: code.trim().toLowerCase() });
  },
  setPayoutAddress(address: string | null) {
    save({ ...store.get(), payoutAddress: address ? address.trim().toLowerCase() : null });
  },
};

export function useRewardsSettings(): RewardsSettings {
  useEffect(() => {
    void load();
  }, []);
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}
