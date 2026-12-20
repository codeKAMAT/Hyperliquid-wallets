import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { DebouncedWriter, type KV, asyncStorageKV, safeJsonParse } from '../data/local/storage';
import { Store } from '../shared/store';
import { useStore } from '../state/hooks';
import {
  type ApiKey,
  type ApiScope,
  type AppNotification,
  type AuditEvent,
  type BillingCycle,
  type Channel,
  type ChannelId,
  type DeviceSession,
  type ExportJob,
  type Invite,
  type Member,
  type NotifyEvent,
  type PlanId,
  type ReportSchedule,
  type Role,
  type Watchlist,
  type Webhook,
  type WebhookEvent,
  seedApiKeys,
  seedAudit,
  seedChannels,
  seedDeliveries,
  seedInvites,
  seedMembers,
  seedNotifications,
  seedReports,
  seedSessions,
  seedWatchlists,
  seedWebhooks,
} from './demo';

/**
 * Everything a real SaaS would keep server-side for the signed-in user and their workspace,
 * kept on the device instead (this is a static demo). One immutable state object in a Store,
 * changed only through the actions below, persisted with a short write-behind, and every
 * meaningful change appended to the audit log.
 */
export interface WorkspaceState {
  readonly version: 1;
  readonly user: {
    readonly name: string;
    readonly email: string;
    readonly title: string;
    readonly timezone: string;
    readonly emailVerified: boolean;
  };
  readonly workspace: {
    readonly name: string;
    readonly slug: string;
    readonly plan: PlanId;
    readonly cycle: BillingCycle;
    readonly billingEmail: string;
    readonly card: { readonly brand: string; readonly last4: string; readonly exp: string };
    readonly taxId: string;
    readonly address: string;
  };
  readonly onboarded: boolean;
  readonly security: { readonly twoFactor: boolean; readonly recoveryCodesViewed: boolean };
  readonly prefs: {
    readonly density: 'comfortable' | 'compact';
    readonly reduceMotion: boolean;
    readonly digest: 'off' | 'daily' | 'weekly';
    readonly quietHours: boolean;
    readonly routing: Readonly<Record<NotifyEvent, readonly ChannelId[]>>;
  };
  readonly channels: Readonly<Record<ChannelId, Channel>>;
  readonly members: readonly Member[];
  readonly invites: readonly Invite[];
  readonly apiKeys: readonly ApiKey[];
  readonly webhooks: readonly Webhook[];
  readonly sessions: readonly DeviceSession[];
  readonly watchlists: readonly Watchlist[];
  readonly walletAliases: Readonly<Record<string, string>>;
  readonly favoriteMarkets: readonly string[];
  readonly notes: Readonly<Record<string, { readonly text: string; readonly updatedAt: number; readonly author: string }>>;
  readonly notifications: readonly AppNotification[];
  readonly readNotifications: readonly string[];
  readonly audit: readonly AuditEvent[];
  readonly schedules: readonly ReportSchedule[];
  readonly exports: readonly ExportJob[];
  readonly connectedIntegrations: readonly string[];
}

export const WORKSPACE_STORAGE_KEY = 'wake:v1:workspace';
const STORAGE_KEY = WORKSPACE_STORAGE_KEY;

export function seedWorkspace(now = Date.now()): WorkspaceState {
  const email = 'alex@northwind.capital';
  const reports = seedReports(now);
  return {
    version: 1,
    user: { name: 'Alex Morgan', email, title: 'Head of Trading', timezone: 'Asia/Kolkata', emailVerified: true },
    workspace: {
      name: 'Northwind Capital',
      slug: 'northwind',
      plan: 'team',
      cycle: 'monthly',
      billingEmail: 'finance@northwind.capital',
      card: { brand: 'Visa', last4: '4242', exp: '08/29' },
      taxId: 'GSTIN 29ABCDE1234F1Z5',
      address: '12 Residency Rd, Bengaluru 560025, IN',
    },
    onboarded: true,
    security: { twoFactor: false, recoveryCodesViewed: false },
    prefs: {
      density: 'comfortable',
      reduceMotion: false,
      digest: 'daily',
      quietHours: false,
      routing: {
        alert: ['inapp', 'push', 'slack'],
        digest: ['email'],
        mention: ['inapp', 'email'],
        billing: ['email'],
        security: ['email', 'inapp'],
        product: ['inapp'],
      },
    },
    channels: seedChannels(email),
    members: seedMembers(now),
    invites: seedInvites(now),
    apiKeys: seedApiKeys(now),
    webhooks: seedWebhooks(now),
    sessions: seedSessions(now),
    watchlists: seedWatchlists(now),
    walletAliases: {},
    favoriteMarkets: ['BTC', 'ETH', 'HYPE', 'SOL'],
    notes: {},
    notifications: seedNotifications(now),
    readNotifications: [],
    audit: seedAudit(now),
    schedules: reports.schedules,
    exports: reports.exports,
    connectedIntegrations: ['slack', 'webhooks'],
  };
}

let seq = 0;
const uid = (p: string) => `${p}_${Date.now().toString(36)}${(seq++).toString(36)}`;

function randomToken(len: number): string {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let s = '';
  for (let i = 0; i < len; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}

export function slugify(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32) || 'workspace'
  );
}

/**
 * Canonical market id for storage: tickers upper-case ('doge' → 'DOGE'), but a builder venue
 * prefix stays lower-case ('xyz:nvda' → 'xyz:NVDA') and the 1000× 'k' prefix survives ('kPEPE').
 */
export function normalizeCoin(coin: string): string {
  const c = coin.trim();
  const i = c.indexOf(':');
  if (i > 0) return `${c.slice(0, i).toLowerCase()}:${c.slice(i + 1).toUpperCase()}`;
  return /^k[A-Z0-9]{2,}$/.test(c) ? c : c.toUpperCase();
}

export class WorkspaceStore {
  readonly state: Store<WorkspaceState>;
  private writer: DebouncedWriter;

  constructor(
    initial: WorkspaceState,
    private readonly kv: KV,
  ) {
    this.state = new Store(initial);
    this.writer = new DebouncedWriter(kv, 400);
  }

  private commit(fn: (s: WorkspaceState) => WorkspaceState, audit?: Pick<AuditEvent, 'action' | 'target' | 'category'>) {
    this.state.update((s) => {
      const next = fn(s);
      if (!audit) return next;
      const ev: AuditEvent = { id: uid('a'), at: Date.now(), actor: 'You', ip: '103.21.x.x', ...audit };
      return { ...next, audit: [ev, ...next.audit].slice(0, 200) };
    });
    this.writer.schedule(STORAGE_KEY, () => JSON.stringify(this.state.get()));
  }

  flush(): Promise<void> {
    return this.writer.flush();
  }

  // ---------------------------------------------------------------- account

  register(input: { name: string; email: string; workspace: string }) {
    const fresh = seedWorkspace();
    this.commit(
      () => ({
        ...fresh,
        user: { ...fresh.user, name: input.name, email: input.email, emailVerified: false },
        workspace: { ...fresh.workspace, name: input.workspace, slug: slugify(input.workspace), plan: 'pro', billingEmail: input.email },
        channels: { ...fresh.channels, email: { ...fresh.channels.email, target: input.email } },
        onboarded: false,
      }),
      { action: 'created workspace', target: input.workspace, category: 'settings' },
    );
  }

  verifyEmail() {
    this.commit((s) => ({ ...s, user: { ...s.user, emailVerified: true } }), { action: 'verified email', target: this.state.get().user.email, category: 'auth' });
  }

  updateProfile(patch: Partial<WorkspaceState['user']>) {
    this.commit((s) => ({ ...s, user: { ...s.user, ...patch } }), { action: 'updated profile', target: patch.name ?? 'Profile', category: 'settings' });
  }

  updateWorkspace(patch: Partial<WorkspaceState['workspace']>) {
    const target = patch.name ?? this.state.get().workspace.name;
    this.commit((s) => ({ ...s, workspace: { ...s.workspace, ...patch } }), { action: 'updated workspace', target, category: 'settings' });
  }

  completeOnboarding() {
    this.commit((s) => ({ ...s, onboarded: true }), { action: 'finished onboarding', target: this.state.get().workspace.name, category: 'settings' });
  }

  setPlan(plan: PlanId, cycle: BillingCycle) {
    this.commit((s) => ({ ...s, workspace: { ...s.workspace, plan, cycle } }), { action: 'changed plan', target: `${plan} · ${cycle}`, category: 'billing' });
  }

  updateCard(card: WorkspaceState['workspace']['card']) {
    this.commit((s) => ({ ...s, workspace: { ...s.workspace, card } }), { action: 'updated payment method', target: `${card.brand} •••• ${card.last4}`, category: 'billing' });
  }

  // ---------------------------------------------------------------- security

  setTwoFactor(on: boolean) {
    this.commit((s) => ({ ...s, security: { ...s.security, twoFactor: on } }), {
      action: on ? 'enabled two-factor authentication' : 'disabled two-factor authentication',
      target: 'Authenticator app',
      category: 'auth',
    });
  }

  revokeSession(id: string) {
    const target = this.state.get().sessions.find((x) => x.id === id)?.device ?? id;
    this.commit((s) => ({ ...s, sessions: s.sessions.filter((x) => x.id !== id) }), { action: 'revoked session', target, category: 'auth' });
  }

  revokeOtherSessions() {
    this.commit((s) => ({ ...s, sessions: s.sessions.filter((x) => x.current) }), { action: 'signed out other sessions', target: 'All devices', category: 'auth' });
  }

  // ---------------------------------------------------------------- preferences & channels

  setPrefs(patch: Partial<WorkspaceState['prefs']>) {
    this.commit((s) => ({ ...s, prefs: { ...s.prefs, ...patch } }));
  }

  toggleRoute(event: NotifyEvent, channel: ChannelId) {
    this.commit((s) => {
      const cur = s.prefs.routing[event];
      const next = cur.includes(channel) ? cur.filter((c) => c !== channel) : [...cur, channel];
      return { ...s, prefs: { ...s.prefs, routing: { ...s.prefs.routing, [event]: next } } };
    });
  }

  connectChannel(id: ChannelId, target: string) {
    this.commit((s) => ({ ...s, channels: { ...s.channels, [id]: { ...s.channels[id], connected: true, target } } }), {
      action: 'connected channel',
      target: `${this.state.get().channels[id].name} · ${target}`,
      category: 'settings',
    });
  }

  disconnectChannel(id: ChannelId) {
    this.commit((s) => ({ ...s, channels: { ...s.channels, [id]: { ...s.channels[id], connected: false, target: '' } } }), {
      action: 'disconnected channel',
      target: this.state.get().channels[id].name,
      category: 'settings',
    });
  }

  toggleIntegration(id: string) {
    const on = this.state.get().connectedIntegrations.includes(id);
    this.commit(
      (s) => ({ ...s, connectedIntegrations: on ? s.connectedIntegrations.filter((x) => x !== id) : [...s.connectedIntegrations, id] }),
      { action: on ? 'disconnected integration' : 'connected integration', target: id, category: 'settings' },
    );
  }

  // ---------------------------------------------------------------- team

  invite(email: string, role: Role) {
    this.commit((s) => ({ ...s, invites: [{ id: uid('i'), email, role, sentAt: Date.now(), invitedBy: 'You' }, ...s.invites] }), {
      action: 'invited member',
      target: `${email} · ${role}`,
      category: 'team',
    });
  }

  revokeInvite(id: string) {
    const inv = this.state.get().invites.find((i) => i.id === id);
    this.commit((s) => ({ ...s, invites: s.invites.filter((i) => i.id !== id) }), { action: 'revoked invite', target: inv?.email ?? id, category: 'team' });
  }

  resendInvite(id: string) {
    const inv = this.state.get().invites.find((i) => i.id === id);
    this.commit((s) => ({ ...s, invites: s.invites.map((i) => (i.id === id ? { ...i, sentAt: Date.now() } : i)) }), { action: 'resent invite', target: inv?.email ?? id, category: 'team' });
  }

  acceptInvite(name: string, email: string) {
    this.commit(
      (s) => ({
        ...s,
        invites: s.invites.filter((i) => i.email !== email),
        members: s.members.some((m) => m.email === email) ? s.members : [...s.members, { id: uid('m'), name, email, role: 'member', lastActive: Date.now(), twoFactor: false }],
      }),
      { action: 'accepted invite', target: email, category: 'team' },
    );
  }

  setRole(memberId: string, role: Role) {
    const m = this.state.get().members.find((x) => x.id === memberId);
    this.commit((s) => ({ ...s, members: s.members.map((x) => (x.id === memberId ? { ...x, role } : x)) }), { action: 'changed role', target: `${m?.name ?? memberId} → ${role}`, category: 'team' });
  }

  removeMember(memberId: string) {
    const m = this.state.get().members.find((x) => x.id === memberId);
    this.commit((s) => ({ ...s, members: s.members.filter((x) => x.id !== memberId) }), { action: 'removed member', target: m?.name ?? memberId, category: 'team' });
  }

  // ---------------------------------------------------------------- developer

  /** Returns the full secret once; only its prefix is stored. */
  createApiKey(name: string, scopes: readonly ApiScope[]): string {
    const secret = `wk_live_${randomToken(32)}`;
    const key: ApiKey = { id: uid('k'), name, prefix: secret.slice(0, 12), scopes, createdAt: Date.now(), lastUsed: null, createdBy: 'You' };
    this.commit((s) => ({ ...s, apiKeys: [key, ...s.apiKeys] }), { action: 'created API key', target: name, category: 'developer' });
    return secret;
  }

  revokeApiKey(id: string) {
    const k = this.state.get().apiKeys.find((x) => x.id === id);
    this.commit((s) => ({ ...s, apiKeys: s.apiKeys.map((x) => (x.id === id ? { ...x, revokedAt: Date.now() } : x)) }), { action: 'revoked API key', target: k?.name ?? id, category: 'developer' });
  }

  addWebhook(url: string, events: readonly WebhookEvent[]) {
    const hook: Webhook = { id: uid('wh'), url, events, enabled: true, createdAt: Date.now(), secretPrefix: `whsec_${randomToken(4)}`, deliveries: [] };
    this.commit((s) => ({ ...s, webhooks: [hook, ...s.webhooks] }), { action: 'added webhook', target: url, category: 'developer' });
  }

  toggleWebhook(id: string) {
    this.commit((s) => ({ ...s, webhooks: s.webhooks.map((w) => (w.id === id ? { ...w, enabled: !w.enabled } : w)) }));
  }

  removeWebhook(id: string) {
    const w = this.state.get().webhooks.find((x) => x.id === id);
    this.commit((s) => ({ ...s, webhooks: s.webhooks.filter((x) => x.id !== id) }), { action: 'deleted webhook', target: w?.url ?? id, category: 'developer' });
  }

  /** Simulates a test delivery and records it. */
  testWebhook(id: string) {
    const d = { ...seedDeliveries(Date.now() % 997, Date.now(), 1)[0], status: 200, event: 'alert.fired' as const };
    this.commit((s) => ({ ...s, webhooks: s.webhooks.map((w) => (w.id === id ? { ...w, deliveries: [d, ...w.deliveries].slice(0, 30) } : w)) }));
  }

  // ---------------------------------------------------------------- watchlists & notes

  createWatchlist(name: string, description = '', addresses: readonly string[] = []): string {
    const id = uid('wl');
    const colors: Watchlist['color'][] = ['brand', 'up', 'gold', 'violet', 'cyan'];
    this.commit(
      (s) => ({
        ...s,
        watchlists: [...s.watchlists, { id, name, description, addresses, color: colors[s.watchlists.length % colors.length], shared: false, createdAt: Date.now() }],
      }),
      { action: 'created watchlist', target: name, category: 'watchlists' },
    );
    return id;
  }

  updateWatchlist(id: string, patch: Partial<Pick<Watchlist, 'name' | 'description' | 'shared'>>) {
    this.commit((s) => ({ ...s, watchlists: s.watchlists.map((w) => (w.id === id && !w.live ? { ...w, ...patch } : w)) }), {
      action: 'updated watchlist',
      target: patch.name ?? id,
      category: 'watchlists',
    });
  }

  deleteWatchlist(id: string) {
    const w = this.state.get().watchlists.find((x) => x.id === id);
    if (!w || w.live) return;
    this.commit((s) => ({ ...s, watchlists: s.watchlists.filter((x) => x.id !== id) }), { action: 'deleted watchlist', target: w.name, category: 'watchlists' });
  }

  toggleInWatchlist(id: string, address: string) {
    const a = address.toLowerCase();
    const w = this.state.get().watchlists.find((x) => x.id === id);
    if (!w || w.live) return;
    const has = w.addresses.includes(a);
    this.commit(
      (s) => ({ ...s, watchlists: s.watchlists.map((x) => (x.id === id ? { ...x, addresses: has ? x.addresses.filter((y) => y !== a) : [...x.addresses, a] } : x)) }),
      { action: has ? 'removed wallet from watchlist' : 'added wallet to watchlist', target: w.name, category: 'watchlists' },
    );
  }

  setNote(address: string, text: string) {
    const a = address.toLowerCase();
    this.commit((s) => {
      const notes = { ...s.notes };
      if (text.trim()) notes[a] = { text, updatedAt: Date.now(), author: s.user.name };
      else delete notes[a];
      return { ...s, notes };
    });
  }

  setWalletAlias(address: string, alias: string) {
    const a = address.toLowerCase();
    const clean = alias.trim().slice(0, 40);
    this.commit(
      (s) => {
        const walletAliases = { ...s.walletAliases };
        if (clean) walletAliases[a] = clean;
        else delete walletAliases[a];
        return { ...s, walletAliases };
      },
      { action: clean ? 'renamed wallet' : 'cleared wallet alias', target: clean || a.slice(0, 10), category: 'watchlists' },
    );
  }

  toggleFavoriteMarket(coin: string) {
    const c = normalizeCoin(coin);
    if (!c) return;
    const had = this.state.get().favoriteMarkets.includes(c);
    this.commit(
      (s) => ({
        ...s,
        favoriteMarkets: had ? s.favoriteMarkets.filter((x) => x !== c) : [c, ...s.favoriteMarkets],
      }),
      { action: had ? 'unpinned market' : 'pinned market', target: c, category: 'settings' },
    );
  }

  // ---------------------------------------------------------------- notifications & reports

  markNotificationRead(id: string) {
    this.commit((s) => (s.readNotifications.includes(id) ? s : { ...s, readNotifications: [...s.readNotifications, id] }));
  }

  markAllNotificationsRead() {
    this.commit((s) => ({ ...s, readNotifications: s.notifications.map((n) => n.id) }));
  }

  toggleSchedule(id: string) {
    this.commit((s) => ({ ...s, schedules: s.schedules.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r)) }));
  }

  addSchedule(input: Omit<ReportSchedule, 'id' | 'enabled' | 'nextRun'>) {
    const step = { daily: 86_400_000, weekly: 7 * 86_400_000, monthly: 30 * 86_400_000 }[input.cadence];
    this.commit((s) => ({ ...s, schedules: [...s.schedules, { ...input, id: uid('r'), enabled: true, nextRun: Date.now() + step }] }), {
      action: 'scheduled report',
      target: input.name,
      category: 'settings',
    });
  }

  recordExport(job: Omit<ExportJob, 'id' | 'createdAt'>) {
    this.commit((s) => ({ ...s, exports: [{ ...job, id: uid('e'), createdAt: Date.now() }, ...s.exports] }), { action: 'exported data', target: job.name, category: 'settings' });
  }

  /** Wipes the demo back to its seed (Danger zone). */
  async reset(): Promise<void> {
    this.writer.cancel();
    this.state.set(seedWorkspace());
    await this.kv.remove(STORAGE_KEY).catch(() => undefined);
  }
}

/** Parse a persisted workspace; null when absent, corrupt or from another schema version. */
export function restoreWorkspace(raw: string | null): WorkspaceState | null {
  const parsed = safeJsonParse(raw) as Partial<WorkspaceState> | undefined;
  if (!parsed || parsed.version !== 1 || typeof parsed.user !== 'object') return null;
  // Merge onto a fresh seed so fields added in later builds get defaults.
  const seed = seedWorkspace();
  return {
    ...seed,
    ...parsed,
    walletAliases: typeof parsed.walletAliases === 'object' && parsed.walletAliases !== null ? parsed.walletAliases : seed.walletAliases,
    favoriteMarkets: Array.isArray(parsed.favoriteMarkets) ? parsed.favoriteMarkets : seed.favoriteMarkets,
  } as WorkspaceState;
}

const WorkspaceContext = createContext<WorkspaceStore | null>(null);

export function WorkspaceProvider({ children, kv = asyncStorageKV }: { children: React.ReactNode; kv?: KV }) {
  const [store, setStore] = useState<WorkspaceStore | null>(null);
  useEffect(() => {
    let alive = true;
    kv.getMany([STORAGE_KEY])
      .then((r) => restoreWorkspace(r[STORAGE_KEY]))
      .catch(() => null)
      .then((saved) => {
        if (alive) setStore(new WorkspaceStore(saved ?? seedWorkspace(), kv));
      });
    return () => {
      alive = false;
    };
  }, [kv]);
  if (!store) return null;
  return <WorkspaceContext.Provider value={store}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspaceStore(): WorkspaceStore {
  const s = useContext(WorkspaceContext);
  if (!s) throw new Error('useWorkspaceStore must be used inside WorkspaceProvider');
  return s;
}

/** The whole workspace state plus its store (for actions). */
export function useWorkspace(): { state: WorkspaceState; ws: WorkspaceStore } {
  const ws = useWorkspaceStore();
  const state = useStore(ws.state);
  return useMemo(() => ({ state, ws }), [state, ws]);
}

export function unreadNotifications(s: WorkspaceState): number {
  return s.notifications.filter((n) => !s.readNotifications.includes(n.id)).length;
}
