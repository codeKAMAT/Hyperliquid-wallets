import { findPlan } from '../demo';
import {
  REWARD_MONTHS,
  TIERS,
  TRIAL_DAYS,
  type Referral,
  estimateEarnings,
  monthlyEarnings,
  paidMonths,
  pointsFor,
  referralEarned,
  referralStatus,
  seedReferrals,
  summarizeReferrals,
  tierFor,
  validateInviteCode,
} from '../rewards';

const DAY = 86_400_000;
const NOW = new Date(2026, 11, 16, 12).getTime();
const ref = (over: Partial<Referral> = {}): Referral => ({ id: 'r', name: 'A B.', joinedAt: NOW - 100 * DAY, plan: 'pro', cycle: 'monthly', cancelledAt: null, share: 0.2, ...over });

describe('tiers', () => {
  it('places points in the right tier with progress to the next', () => {
    expect(tierFor(0).tier.id).toBe('drift');
    const mid = tierFor(5_000);
    expect(mid.tier.id).toBe('swell');
    expect(mid.next?.id).toBe('current');
    expect(mid.progress).toBeCloseTo((5_000 - 2_500) / (7_500 - 2_500));
    expect(mid.toNext).toBe(2_500);
    const top = tierFor(99_999);
    expect(top.tier.id).toBe('tide');
    expect(top.next).toBeNull();
    expect(top.progress).toBe(1);
  });

  it('pays a larger share at each tier', () => {
    for (let i = 1; i < TIERS.length; i++) expect(TIERS[i].share).toBeGreaterThan(TIERS[i - 1].share);
  });
});

describe('points', () => {
  it('caps repeatable actions and counts the rest in full', () => {
    const { rows, total } = pointsFor({ lessons: 3, quizRight: 2, paperTrades: 120, copies: 1, alertRules: 2, subscribedReferrals: 1 });
    const trades = rows.find((r) => r.id === 'paperTrades')!;
    expect(trades.count).toBe(120);
    expect(trades.points).toBe(50 * 10);
    expect(total).toBe(100 + 500 + 150 + 50 + 100 + 500 + 60);
  });
});

describe('referral earnings', () => {
  it('earns nothing during the trial, then once a month from the day it ends', () => {
    expect(paidMonths(ref({ joinedAt: NOW - (TRIAL_DAYS - 1) * DAY }), NOW)).toBe(0);
    expect(referralStatus(ref({ joinedAt: NOW - (TRIAL_DAYS - 1) * DAY }), NOW)).toBe('trial');
    expect(paidMonths(ref({ joinedAt: NOW - TRIAL_DAYS * DAY }), NOW)).toBe(1);
    expect(paidMonths(ref({ joinedAt: NOW - (TRIAL_DAYS + 61) * DAY }), NOW)).toBe(3);
  });

  it('stops at cancellation and after the reward window', () => {
    const joinedAt = NOW - 200 * DAY;
    expect(paidMonths(ref({ joinedAt, cancelledAt: joinedAt + (TRIAL_DAYS + 35) * DAY }), NOW)).toBe(2);
    expect(paidMonths(ref({ joinedAt: NOW - 900 * DAY }), NOW)).toBe(REWARD_MONTHS);
  });

  it('pays the plan price times the share fixed at signup; free plans earn nothing', () => {
    const r = ref({ joinedAt: NOW - (TRIAL_DAYS + 61) * DAY, plan: 'team', share: 0.25 });
    expect(referralEarned(r, NOW)).toBeCloseTo(3 * findPlan('team').monthly! * 0.25);
    expect(referralEarned(ref({ plan: 'free' }), NOW)).toBe(0);
    expect(referralStatus(ref({ plan: 'free' }), NOW)).toBe('free');
  });

  it('reconciles the demo: earned = paid out + pending = sum of each referral = monthly buckets', () => {
    const rs = seedReferrals(NOW);
    const s = summarizeReferrals(rs, NOW);
    const perRef = rs.reduce((acc, r) => acc + referralEarned(r, NOW), 0);
    expect(s.earned).toBeCloseTo(perRef, 6);
    expect(s.paidOut + s.pending).toBeCloseTo(s.earned, 6);
    expect(monthlyEarnings(rs, NOW, 12).reduce((acc, m) => acc + m.v, 0)).toBeCloseTo(s.earned, 6);
    expect(s.invited).toBe(14);
    expect(s.trialing).toBe(2);
    expect(s.subscribed).toBe(11);
    expect(s.pending).toBeGreaterThan(0);
  });

  it('estimates a year of earnings for invitees on one plan', () => {
    expect(estimateEarnings(10, 'pro', 'monthly', 0.2)).toEqual({ monthly: 58, total: 696 });
    expect(estimateEarnings(-3, 'pro', 'monthly', 0.2).total).toBe(0);
  });
});

describe('invite codes', () => {
  it('accepts short slugs and explains what is wrong otherwise', () => {
    expect(validateInviteCode('northwind')).toBeNull();
    expect(validateInviteCode('  Desk-7 ')).toBeNull();
    expect(validateInviteCode('ab')).toMatch(/at least 3/);
    expect(validateInviteCode('has space')).toMatch(/letters, numbers/);
    expect(validateInviteCode('-edge')).toMatch(/Start and end/);
    expect(validateInviteCode('admin')).toMatch(/reserved/);
  });
});
