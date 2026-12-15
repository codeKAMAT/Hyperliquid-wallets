import { WALLETS } from '../domain/config';
import { LEADERBOARD } from './leaderboard';

/**
 * Seed data for the parts of the product that would normally live on a server: team, billing,
 * API keys, webhooks, audit trail, notifications. Generated deterministically relative to the
 * first load, so the demo always looks lived-in and recent. Everything market-related (prices,
 * positions, fills, leaderboard) is real Hyperliquid data, not seeded.
 */

const DAY = 86_400_000;
const HOUR = 3_600_000;

/** Deterministic PRNG (mulberry32), so seeds are stable across reloads. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ------------------------------------------------------------------ plans

export type PlanId = 'free' | 'pro' | 'team' | 'enterprise';
export type BillingCycle = 'monthly' | 'yearly';

export interface Plan {
  readonly id: PlanId;
  readonly name: string;
  readonly tagline: string;
  /** USD per month; null = contact sales. */
  readonly monthly: number | null;
  readonly yearly: number | null;
  readonly highlight?: boolean;
  readonly limits: {
    readonly trackedWallets: number | null;
    readonly liveWallets: number;
    readonly rules: number | null;
    readonly seats: number | null;
    readonly historyDays: number | null;
    readonly apiCallsPerDay: number;
  };
  readonly features: readonly string[];
}

export const PLANS: readonly Plan[] = [
  {
    id: 'free',
    name: 'Starter',
    tagline: 'Follow a few wallets and get pinged on big trades.',
    monthly: 0,
    yearly: 0,
    limits: { trackedWallets: 3, liveWallets: 3, rules: 3, seats: 1, historyDays: 7, apiCallsPerDay: 0 },
    features: ['3 live wallets', '3 alert rules', 'Email + in-app alerts', '7-day trade history', 'Markets & leaderboard'],
  },
  {
    id: 'pro',
    name: 'Pro',
    tagline: 'For active traders who copy-check the smart money daily.',
    monthly: 29,
    yearly: 24,
    highlight: true,
    limits: { trackedWallets: 50, liveWallets: 10, rules: null, seats: 1, historyDays: 90, apiCallsPerDay: 5_000 },
    features: ['10 live + 50 tracked wallets', 'Unlimited alert rules', 'Slack, Telegram, Discord, webhooks', '90-day history & CSV export', 'Wallet compare & notes', 'API access (5k calls/day)'],
  },
  {
    id: 'team',
    name: 'Team',
    tagline: 'Shared watchlists and alert routing for desks and funds.',
    monthly: 99,
    yearly: 79,
    limits: { trackedWallets: 250, liveWallets: 10, rules: null, seats: 10, historyDays: 365, apiCallsPerDay: 50_000 },
    features: ['Everything in Pro', '10 seats, roles & permissions', 'Shared watchlists & notes', 'Audit log', 'Scheduled reports', 'API access (50k calls/day)'],
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    tagline: 'Dedicated infrastructure, SSO and a support SLA.',
    monthly: null,
    yearly: null,
    limits: { trackedWallets: null, liveWallets: 10, rules: null, seats: null, historyDays: null, apiCallsPerDay: 1_000_000 },
    features: ['Everything in Team', 'SAML SSO & SCIM', 'Dedicated ingest node', 'Unlimited history', '99.95% uptime SLA', 'Named support engineer'],
  },
];

export function findPlan(id: PlanId): Plan {
  return PLANS.find((p) => p.id === id) ?? PLANS[1];
}

export function planPrice(plan: Plan, cycle: BillingCycle): number | null {
  return cycle === 'yearly' ? plan.yearly : plan.monthly;
}

// ------------------------------------------------------------------ team

export type Role = 'owner' | 'admin' | 'member' | 'viewer';
export const ROLES: readonly { id: Role; name: string; description: string }[] = [
  { id: 'owner', name: 'Owner', description: 'Full access, including billing and deleting the workspace.' },
  { id: 'admin', name: 'Admin', description: 'Manage members, integrations, API keys and every watchlist.' },
  { id: 'member', name: 'Member', description: 'Create watchlists, alert rules and reports.' },
  { id: 'viewer', name: 'Viewer', description: 'Read-only access to shared watchlists and dashboards.' },
];

export interface Member {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly role: Role;
  readonly lastActive: number;
  readonly twoFactor: boolean;
  readonly you?: boolean;
}

export interface Invite {
  readonly id: string;
  readonly email: string;
  readonly role: Role;
  readonly sentAt: number;
  readonly invitedBy: string;
}

export function seedMembers(now: number): Member[] {
  return [
    { id: 'm-maya', name: 'Maya Chen', email: 'maya@northwind.capital', role: 'admin', lastActive: now - 12 * 60_000, twoFactor: true },
    { id: 'm-diego', name: 'Diego Alvarez', email: 'diego@northwind.capital', role: 'member', lastActive: now - 3 * HOUR, twoFactor: true },
    { id: 'm-priya', name: 'Priya Raman', email: 'priya@northwind.capital', role: 'member', lastActive: now - 26 * HOUR, twoFactor: false },
    { id: 'm-tom', name: 'Tom Becker', email: 'tom@northwind.capital', role: 'viewer', lastActive: now - 6 * DAY, twoFactor: false },
  ];
}

export function seedInvites(now: number): Invite[] {
  return [
    { id: 'i-sam', email: 'sam@northwind.capital', role: 'member', sentAt: now - 2 * DAY, invitedBy: 'Maya Chen' },
    { id: 'i-risk', email: 'risk@northwind.capital', role: 'viewer', sentAt: now - 5 * HOUR, invitedBy: 'You' },
  ];
}

// ------------------------------------------------------------------ billing

export interface Invoice {
  readonly id: string;
  readonly number: string;
  readonly issuedAt: number;
  readonly periodStart: number;
  readonly periodEnd: number;
  readonly status: 'paid' | 'open' | 'void';
  readonly lines: readonly { readonly description: string; readonly quantity: number; readonly unit: number }[];
}

export function invoiceTotal(inv: Invoice): number {
  return inv.lines.reduce((s, l) => s + l.quantity * l.unit, 0);
}

export function seedInvoices(now: number): Invoice[] {
  const out: Invoice[] = [];
  const d = new Date(now);
  for (let i = 0; i < 12; i++) {
    const start = new Date(d.getFullYear(), d.getMonth() - i, 1).getTime();
    const end = new Date(d.getFullYear(), d.getMonth() - i + 1, 0).getTime();
    const seats = i < 4 ? 5 : i < 8 ? 4 : 3;
    const lines = [
      { description: 'Team plan — base (includes 3 seats)', quantity: 1, unit: 99 },
      ...(seats > 3 ? [{ description: 'Additional seat', quantity: seats - 3, unit: 15 }] : []),
      ...(i % 3 === 1 ? [{ description: 'API overage (10k calls)', quantity: 2, unit: 4 }] : []),
    ];
    const y = new Date(start).getFullYear();
    const m = String(new Date(start).getMonth() + 1).padStart(2, '0');
    out.push({ id: `inv_${y}${m}`, number: `WK-${y}-${m}`, issuedAt: start + HOUR * 9, periodStart: start, periodEnd: end, status: i === 0 ? 'open' : 'paid', lines });
  }
  return out;
}

export interface UsageMeter {
  readonly id: string;
  readonly label: string;
  readonly used: number;
  readonly limit: number | null;
  readonly unit?: string;
  readonly hint?: string;
}

// ------------------------------------------------------------------ developer

export type ApiScope = 'read:wallets' | 'read:alerts' | 'write:alerts' | 'read:markets' | 'webhooks';
export const API_SCOPES: readonly { id: ApiScope; label: string }[] = [
  { id: 'read:wallets', label: 'Read wallets & fills' },
  { id: 'read:markets', label: 'Read markets' },
  { id: 'read:alerts', label: 'Read alerts' },
  { id: 'write:alerts', label: 'Manage alert rules' },
  { id: 'webhooks', label: 'Manage webhooks' },
];

export interface ApiKey {
  readonly id: string;
  readonly name: string;
  readonly prefix: string;
  readonly scopes: readonly ApiScope[];
  readonly createdAt: number;
  readonly lastUsed: number | null;
  readonly createdBy: string;
  readonly revokedAt?: number;
}

export function seedApiKeys(now: number): ApiKey[] {
  return [
    { id: 'k1', name: 'Research notebook', prefix: 'wk_live_8f3a', scopes: ['read:wallets', 'read:markets'], createdAt: now - 41 * DAY, lastUsed: now - 2 * HOUR, createdBy: 'Maya Chen' },
    { id: 'k2', name: 'Risk dashboard (Grafana)', prefix: 'wk_live_c21e', scopes: ['read:wallets', 'read:alerts'], createdAt: now - 17 * DAY, lastUsed: now - 9 * 60_000, createdBy: 'You' },
    { id: 'k3', name: 'Old CI token', prefix: 'wk_live_07bd', scopes: ['read:markets'], createdAt: now - 120 * DAY, lastUsed: now - 64 * DAY, createdBy: 'Diego Alvarez', revokedAt: now - 60 * DAY },
  ];
}

export type WebhookEvent = 'alert.fired' | 'wallet.trade' | 'rule.updated' | 'report.ready';
export const WEBHOOK_EVENTS: readonly WebhookEvent[] = ['alert.fired', 'wallet.trade', 'rule.updated', 'report.ready'];

export interface Delivery {
  readonly id: string;
  readonly at: number;
  readonly event: WebhookEvent;
  readonly status: number;
  readonly ms: number;
}

export interface Webhook {
  readonly id: string;
  readonly url: string;
  readonly events: readonly WebhookEvent[];
  readonly enabled: boolean;
  readonly createdAt: number;
  readonly secretPrefix: string;
  readonly deliveries: readonly Delivery[];
}

export function seedDeliveries(seed: number, now: number, count = 14): Delivery[] {
  const r = rng(seed);
  // Gaps accumulate so the log reads newest first, like a real delivery history.
  let at = now;
  return Array.from({ length: count }, (_, i) => {
    const fail = r() < 0.08;
    if (i > 0) at -= Math.round(HOUR * (0.5 + r() * 3));
    return {
      id: `d${seed}-${i}`,
      at,
      event: WEBHOOK_EVENTS[Math.floor(r() * 2)],
      status: fail ? (r() < 0.5 ? 500 : 408) : 200,
      ms: Math.round(60 + r() * 340),
    };
  });
}

export function seedWebhooks(now: number): Webhook[] {
  return [
    { id: 'wh1', url: 'https://hooks.northwind.capital/wake/alerts', events: ['alert.fired'], enabled: true, createdAt: now - 33 * DAY, secretPrefix: 'whsec_4b1f', deliveries: seedDeliveries(11, now) },
    { id: 'wh2', url: 'https://risk.internal.northwind.capital/ingest', events: ['wallet.trade', 'alert.fired'], enabled: false, createdAt: now - 8 * DAY, secretPrefix: 'whsec_9a02', deliveries: seedDeliveries(23, now, 6) },
  ];
}

// ------------------------------------------------------------------ channels & integrations

export type ChannelId = 'inapp' | 'email' | 'push' | 'slack' | 'telegram' | 'discord' | 'webhook';

export interface Channel {
  readonly id: ChannelId;
  readonly name: string;
  readonly connected: boolean;
  readonly target: string;
}

export function seedChannels(email: string): Record<ChannelId, Channel> {
  return {
    inapp: { id: 'inapp', name: 'In-app', connected: true, target: 'This workspace' },
    email: { id: 'email', name: 'Email', connected: true, target: email },
    push: { id: 'push', name: 'Mobile push', connected: true, target: 'iPhone 17 Pro · Pixel 10' },
    slack: { id: 'slack', name: 'Slack', connected: true, target: '#desk-flow' },
    telegram: { id: 'telegram', name: 'Telegram', connected: false, target: '' },
    discord: { id: 'discord', name: 'Discord', connected: false, target: '' },
    webhook: { id: 'webhook', name: 'Webhook', connected: true, target: '1 endpoint' },
  };
}

export type NotifyEvent = 'alert' | 'digest' | 'mention' | 'billing' | 'security' | 'product';
export const NOTIFY_EVENTS: readonly { id: NotifyEvent; label: string; hint: string }[] = [
  { id: 'alert', label: 'Alert fired', hint: 'A tracked wallet made a trade that matched one of your rules.' },
  { id: 'digest', label: 'Daily digest', hint: 'Yesterday’s biggest moves across your watchlists, at 08:00.' },
  { id: 'mention', label: 'Mentions & notes', hint: 'Someone mentioned you in a wallet note.' },
  { id: 'billing', label: 'Billing', hint: 'Invoices, failed payments and plan changes.' },
  { id: 'security', label: 'Security', hint: 'New sign-ins, API keys and 2FA changes. Always on by email.' },
  { id: 'product', label: 'Product updates', hint: 'New features, at most twice a month.' },
];

export interface Integration {
  readonly id: string;
  readonly name: string;
  readonly category: 'Messaging' | 'Automation' | 'Data' | 'Incident';
  readonly description: string;
  readonly glyph: string;
}

export const INTEGRATIONS: readonly Integration[] = [
  { id: 'slack', name: 'Slack', category: 'Messaging', description: 'Post alerts and daily digests to any channel.', glyph: 'S' },
  { id: 'telegram', name: 'Telegram', category: 'Messaging', description: 'Instant alerts from the Wake bot, per user or group.', glyph: 'T' },
  { id: 'discord', name: 'Discord', category: 'Messaging', description: 'Route alerts to a server channel via webhook.', glyph: 'D' },
  { id: 'pagerduty', name: 'PagerDuty', category: 'Incident', description: 'Page the on-call trader when a risk rule fires.', glyph: 'P' },
  { id: 'sheets', name: 'Google Sheets', category: 'Data', description: 'Append every fill from a watchlist to a sheet.', glyph: 'G' },
  { id: 'notion', name: 'Notion', category: 'Data', description: 'Sync wallet notes and weekly reports to a database.', glyph: 'N' },
  { id: 'zapier', name: 'Zapier', category: 'Automation', description: 'Trigger 6,000+ apps from Wake events.', glyph: 'Z' },
  { id: 'webhooks', name: 'Webhooks', category: 'Automation', description: 'Signed JSON POSTs for every event you subscribe to.', glyph: 'W' },
];

// ------------------------------------------------------------------ sessions

export interface DeviceSession {
  readonly id: string;
  readonly device: string;
  readonly client: string;
  readonly location: string;
  readonly ip: string;
  readonly lastActive: number;
  readonly current?: boolean;
}

export function seedSessions(now: number): DeviceSession[] {
  return [
    { id: 's-current', device: 'This browser', client: 'Wake Web', location: 'Bengaluru, IN', ip: '103.21.x.x', lastActive: now, current: true },
    { id: 's-iphone', device: 'iPhone 17 Pro', client: 'Wake iOS 1.4', location: 'Bengaluru, IN', ip: '49.37.x.x', lastActive: now - 40 * 60_000 },
    { id: 's-pixel', device: 'Pixel 10', client: 'Wake Android 1.4', location: 'Mumbai, IN', ip: '27.58.x.x', lastActive: now - 2 * DAY },
    { id: 's-mac', device: 'MacBook Pro', client: 'Chrome 143', location: 'Singapore, SG', ip: '175.41.x.x', lastActive: now - 9 * DAY },
  ];
}

// ------------------------------------------------------------------ audit & notifications

export interface AuditEvent {
  readonly id: string;
  readonly at: number;
  readonly actor: string;
  readonly action: string;
  readonly target: string;
  readonly category: 'auth' | 'team' | 'billing' | 'alerts' | 'developer' | 'watchlists' | 'settings';
  readonly ip: string;
}

export function seedAudit(now: number): AuditEvent[] {
  const r = rng(7);
  const actors = ['Maya Chen', 'Diego Alvarez', 'Priya Raman', 'You'];
  const templates: readonly [AuditEvent['category'], string, string][] = [
    ['auth', 'signed in', 'Wake Web · Chrome'],
    ['alerts', 'updated alert rule', 'Trader 2 · ≥ $50,000'],
    ['watchlists', 'added wallet to watchlist', 'Funding farmers'],
    ['developer', 'created API key', 'Risk dashboard (Grafana)'],
    ['team', 'changed role', 'Tom Becker → Viewer'],
    ['billing', 'downloaded invoice', 'WK-2026-11'],
    ['settings', 'connected integration', 'Slack · #desk-flow'],
    ['alerts', 'paused alert rule', 'Trader 4'],
    ['auth', 'enabled two-factor authentication', 'Authenticator app'],
    ['watchlists', 'created watchlist', 'ETH majors'],
    ['team', 'invited member', 'sam@northwind.capital'],
    ['developer', 'rotated webhook secret', 'hooks.northwind.capital'],
  ];
  let t = now - 20 * 60_000;
  return Array.from({ length: 48 }, (_, i) => {
    const [category, action, target] = templates[Math.floor(r() * templates.length)];
    t -= Math.round(HOUR * (0.3 + r() * 9));
    return { id: `a${i}`, at: t, actor: actors[Math.floor(r() * actors.length)], action, target, category, ip: `10.4.${Math.floor(r() * 255)}.${Math.floor(r() * 255)}` };
  });
}

export interface AppNotification {
  readonly id: string;
  readonly at: number;
  readonly kind: 'alert' | 'team' | 'billing' | 'report' | 'security' | 'product';
  readonly title: string;
  readonly body: string;
  /** App-relative path to open. */
  readonly href?: string;
}

export function seedNotifications(now: number): AppNotification[] {
  const w = WALLETS;
  return [
    { id: 'n1', at: now - 6 * 60_000, kind: 'report', title: 'Weekly flow report is ready', body: 'Net buying in BTC across 4 of 5 live wallets; ETH flipped to net selling.', href: '/reports' },
    { id: 'n2', at: now - 48 * 60_000, kind: 'team', title: 'Maya Chen added a note', body: `On ${w[1]?.label ?? 'Trader 2'}: “Scaling into SOL shorts ahead of the unlock — watch size.”`, href: w[1] ? `/wallets/${w[1].address}` : undefined },
    { id: 'n3', at: now - 3 * HOUR, kind: 'security', title: 'New sign-in from Pixel 10', body: 'Mumbai, IN · Wake Android 1.4. If this wasn’t you, revoke the session.', href: '/settings/security' },
    { id: 'n4', at: now - 9 * HOUR, kind: 'billing', title: 'Invoice paid', body: 'WK invoice for $144.00 was charged to Visa •••• 4242.', href: '/settings/billing' },
    { id: 'n5', at: now - 26 * HOUR, kind: 'team', title: 'Diego Alvarez joined Northwind Capital', body: 'They accepted your invite as Member.', href: '/settings/team' },
    { id: 'n6', at: now - 2 * DAY, kind: 'product', title: 'New: wallet compare', body: 'Put up to four wallets side by side — equity, PnL and positions.', href: '/compare' },
    { id: 'n7', at: now - 3 * DAY, kind: 'alert', title: 'Rule paused automatically', body: 'Trader 4 fired 40 alerts in an hour; we paused the rule to protect your inbox.', href: '/alerts/rules' },
    { id: 'n8', at: now - 5 * DAY, kind: 'security', title: 'API key created', body: '“Risk dashboard (Grafana)” with read:wallets, read:alerts.', href: '/settings/api-keys' },
  ];
}

// ------------------------------------------------------------------ watchlists & reports

export interface Watchlist {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly addresses: readonly string[];
  readonly color: 'brand' | 'up' | 'gold' | 'violet' | 'cyan';
  readonly shared: boolean;
  readonly createdAt: number;
  /** The live list mirrors the monitored wallets and cannot be edited here. */
  readonly live?: boolean;
}

export function seedWatchlists(now: number): Watchlist[] {
  const top = LEADERBOARD.rows;
  return [
    { id: 'live', name: 'Live desk', description: 'Streamed over WebSocket in real time.', addresses: WALLETS.map((x) => x.address), color: 'brand', shared: true, createdAt: now - 60 * DAY, live: true },
    { id: 'wl-top', name: 'Top 30d PnL', description: 'Leaderboard leaders worth copy-checking.', addresses: top.slice(0, 8).map((r) => r.address), color: 'up', shared: true, createdAt: now - 21 * DAY },
    { id: 'wl-whales', name: 'Whales > $10M', description: 'Largest accounts by equity.', addresses: [...top].sort((a, b) => b.accountValue - a.accountValue).slice(0, 6).map((r) => r.address), color: 'violet', shared: false, createdAt: now - 9 * DAY },
  ];
}

export interface ReportSchedule {
  readonly id: string;
  readonly name: string;
  readonly cadence: 'daily' | 'weekly' | 'monthly';
  readonly format: 'pdf' | 'csv';
  readonly recipients: readonly string[];
  readonly watchlistId: string;
  readonly enabled: boolean;
  readonly nextRun: number;
}

export interface ExportJob {
  readonly id: string;
  readonly name: string;
  readonly createdAt: number;
  readonly rows: number;
  readonly sizeKb: number;
  readonly status: 'ready' | 'running' | 'failed';
  readonly format: 'csv' | 'pdf' | 'json';
}

export function seedReports(now: number): { schedules: ReportSchedule[]; exports: ExportJob[] } {
  return {
    schedules: [
      { id: 'r1', name: 'Weekly flow report', cadence: 'weekly', format: 'pdf', recipients: ['desk@northwind.capital'], watchlistId: 'live', enabled: true, nextRun: now + 3 * DAY },
      { id: 'r2', name: 'Daily fills export', cadence: 'daily', format: 'csv', recipients: ['data@northwind.capital'], watchlistId: 'wl-top', enabled: true, nextRun: now + 9 * HOUR },
      { id: 'r3', name: 'Monthly PnL review', cadence: 'monthly', format: 'pdf', recipients: ['partners@northwind.capital'], watchlistId: 'wl-whales', enabled: false, nextRun: now + 17 * DAY },
    ],
    exports: [
      { id: 'e1', name: 'Live desk — fills (7d)', createdAt: now - 2 * HOUR, rows: 4_812, sizeKb: 612, status: 'ready', format: 'csv' },
      { id: 'e2', name: 'Weekly flow report', createdAt: now - 4 * DAY, rows: 0, sizeKb: 1_420, status: 'ready', format: 'pdf' },
      { id: 'e3', name: 'Top 30d PnL — positions', createdAt: now - 5 * DAY, rows: 214, sizeKb: 38, status: 'ready', format: 'json' },
      { id: 'e4', name: 'Whales — fills (90d)', createdAt: now - 6 * DAY, rows: 0, sizeKb: 0, status: 'failed', format: 'csv' },
    ],
  };
}

export const ALERT_KINDS = [
  { id: 'trade-size', name: 'Large trade', description: 'A single fill at or above a notional size (optional market & side filter).', live: true },
  { id: 'flip', name: 'Direction flip', description: 'Net position flips from long to short, or short to long, on a live fill.', live: true },
  { id: 'position-open', name: 'New position', description: 'The wallet opens a position in a market it had none in.', live: false },
  { id: 'leverage', name: 'Leverage above', description: 'Effective leverage crosses a threshold.', live: false },
  { id: 'liquidation', name: 'Near liquidation', description: 'Mark price within N% of a position’s liquidation price.', live: false },
] as const;
