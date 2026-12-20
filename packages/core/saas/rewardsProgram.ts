/**
 * The rewards programme's terms: trial length, reward window and tiers. Kept apart from the
 * referral model so the public site can show them without bundling the rest.
 */

/** How long an invited person's free Pro trial lasts before they pay (and you earn). */
export const TRIAL_DAYS = 30;
/** Months of their payments you earn a share of. */
export const REWARD_MONTHS = 12;
/** Smallest payout, in USDC. */
export const MIN_PAYOUT = 50;

// ------------------------------------------------------------------ tiers

export interface Tier {
  readonly id: 'drift' | 'swell' | 'current' | 'tide';
  readonly name: string;
  /** Points needed to reach it. */
  readonly min: number;
  /** Share of an invited subscriber's payments. */
  readonly share: number;
  readonly perks: readonly string[];
}

export const TIERS: readonly Tier[] = [
  { id: 'drift', name: 'Drift', min: 0, share: 0.15, perks: ['15% of what invitees pay', 'Your own invite link'] },
  { id: 'swell', name: 'Swell', min: 2_500, share: 0.2, perks: ['20% of what invitees pay', 'Custom invite code', 'Monthly USDC payouts'] },
  { id: 'current', name: 'Current', min: 7_500, share: 0.25, perks: ['25% of what invitees pay', '+5 live wallets on your plan', 'Early access to new markets'] },
  { id: 'tide', name: 'Tide', min: 15_000, share: 0.3, perks: ['30% of what invitees pay', 'Weekly payouts', 'A direct line to the team'] },
];

export function tierFor(points: number): { tier: Tier; next: Tier | null; progress: number; toNext: number } {
  let i = 0;
  while (i + 1 < TIERS.length && points >= TIERS[i + 1].min) i++;
  const tier = TIERS[i];
  const next = TIERS[i + 1] ?? null;
  const progress = next ? (points - tier.min) / (next.min - tier.min) : 1;
  return { tier, next, progress: Math.min(1, Math.max(0, progress)), toNext: next ? next.min - points : 0 };
}
