import { memoryKV } from '../../data/local/storage';
import { PLANS, invoiceTotal, planPrice, seedInvoices } from '../demo';
import { WORKSPACE_STORAGE_KEY, WorkspaceStore, restoreWorkspace, seedWorkspace, slugify, unreadNotifications } from '../workspace';

const NOW = Date.UTC(2026, 11, 15, 12);
const make = () => {
  const kv = memoryKV();
  return { kv, ws: new WorkspaceStore(seedWorkspace(NOW), kv) };
};

describe('WorkspaceStore', () => {
  it('registers a fresh, un-onboarded workspace with a slug', () => {
    const { ws } = make();
    ws.register({ name: 'Sam Lee', email: 'sam@desk.io', workspace: 'Delta Desk!' });
    const s = ws.state.get();
    expect(s.workspace).toMatchObject({ name: 'Delta Desk!', slug: 'delta-desk', plan: 'pro', billingEmail: 'sam@desk.io' });
    expect(s.user.emailVerified).toBe(false);
    expect(s.onboarded).toBe(false);
    expect(s.channels.email.target).toBe('sam@desk.io');
  });

  it('records an audit event for every meaningful change, newest first', () => {
    const { ws } = make();
    const before = ws.state.get().audit.length;
    ws.setPlan('enterprise', 'yearly');
    ws.invite('new@northwind.capital', 'viewer');
    const audit = ws.state.get().audit;
    expect(audit.length).toBe(before + 2);
    expect(audit[0]).toMatchObject({ action: 'invited member', category: 'team' });
    expect(audit[1]).toMatchObject({ action: 'changed plan', target: 'enterprise · yearly', category: 'billing' });
  });

  it('turns an accepted invite into a member exactly once', () => {
    const { ws } = make();
    ws.invite('pat@northwind.capital', 'member');
    ws.acceptInvite('Pat', 'pat@northwind.capital');
    ws.acceptInvite('Pat', 'pat@northwind.capital');
    const s = ws.state.get();
    expect(s.invites.some((i) => i.email === 'pat@northwind.capital')).toBe(false);
    expect(s.members.filter((m) => m.email === 'pat@northwind.capital')).toHaveLength(1);
  });

  it('returns an API key secret once and stores only its prefix', () => {
    const { ws } = make();
    const secret = ws.createApiKey('Risk dashboard', ['read:wallets']);
    const key = ws.state.get().apiKeys[0];
    expect(secret).toMatch(/^wk_live_/);
    expect(key.prefix).toBe(secret.slice(0, 12));
    expect(JSON.stringify(ws.state.get())).not.toContain(secret);
    ws.revokeApiKey(key.id);
    expect(ws.state.get().apiKeys[0].revokedAt).toEqual(expect.any(Number));
  });

  it('toggles wallets in a watchlist case-insensitively', () => {
    const { ws } = make();
    const id = ws.createWatchlist('Test', '', []);
    ws.toggleInWatchlist(id, '0xABCDEF0000000000000000000000000000000001');
    expect(ws.state.get().watchlists.find((w) => w.id === id)?.addresses).toEqual(['0xabcdef0000000000000000000000000000000001']);
    ws.toggleInWatchlist(id, '0xabcdef0000000000000000000000000000000001');
    expect(ws.state.get().watchlists.find((w) => w.id === id)?.addresses).toEqual([]);
  });

  it('counts unread notifications and marks them read', () => {
    const { ws } = make();
    const total = ws.state.get().notifications.length;
    expect(unreadNotifications(ws.state.get())).toBe(total);
    ws.markNotificationRead(ws.state.get().notifications[0].id);
    expect(unreadNotifications(ws.state.get())).toBe(total - 1);
    ws.markAllNotificationsRead();
    expect(unreadNotifications(ws.state.get())).toBe(0);
  });

  it('persists through the KV seam and restores the same state', async () => {
    const { kv, ws } = make();
    ws.updateWorkspace({ name: 'Persisted' });
    await ws.flush();
    const restored = restoreWorkspace(kv.data.get(WORKSPACE_STORAGE_KEY) ?? null);
    expect(restored?.workspace.name).toBe('Persisted');
    await ws.reset();
    expect(kv.data.has(WORKSPACE_STORAGE_KEY)).toBe(false);
    expect(ws.state.get().workspace.name).toBe('Northwind Capital');
  });

  it('ignores corrupt or foreign persisted state', () => {
    expect(restoreWorkspace(null)).toBeNull();
    expect(restoreWorkspace('{not json')).toBeNull();
    expect(restoreWorkspace(JSON.stringify({ version: 99, user: {} }))).toBeNull();
  });

  it('stores custom wallet aliases and pinned markets with audit entries', () => {
    const { ws } = make();
    ws.setWalletAlias('0xABCDEF0000000000000000000000000000000001', '  Alpha Desk  ');
    expect(ws.state.get().walletAliases['0xabcdef0000000000000000000000000000000001']).toBe('Alpha Desk');
    ws.setWalletAlias('0xABCDEF0000000000000000000000000000000001', '');
    expect(ws.state.get().walletAliases['0xabcdef0000000000000000000000000000000001']).toBeUndefined();

    ws.toggleFavoriteMarket('doge');
    expect(ws.state.get().favoriteMarkets).toContain('DOGE');
    ws.toggleFavoriteMarket('DOGE');
    expect(ws.state.get().favoriteMarkets).not.toContain('DOGE');
    // Builder-venue markets keep their lower-case venue; the 1000× prefix survives
    ws.toggleFavoriteMarket('xyz:nvda');
    expect(ws.state.get().favoriteMarkets).toContain('xyz:NVDA');
    ws.toggleFavoriteMarket('kPEPE');
    expect(ws.state.get().favoriteMarkets).toContain('kPEPE');
  });
});

describe('billing helpers', () => {
  it('prices plans by cycle', () => {
    const pro = PLANS.find((p) => p.id === 'pro')!;
    expect(planPrice(pro, 'monthly')).toBe(29);
    expect(planPrice(pro, 'yearly')).toBe(24);
    expect(planPrice(PLANS.find((p) => p.id === 'enterprise')!, 'yearly')).toBeNull();
  });

  it('seeds twelve monthly invoices, the newest open, with consistent totals', () => {
    const inv = seedInvoices(NOW);
    expect(inv).toHaveLength(12);
    expect(inv[0].status).toBe('open');
    expect(inv.slice(1).every((i) => i.status === 'paid')).toBe(true);
    for (const i of inv) expect(invoiceTotal(i)).toBe(i.lines.reduce((s, l) => s + l.quantity * l.unit, 0));
    expect(invoiceTotal(inv[0])).toBeGreaterThanOrEqual(99);
  });

  it('slugifies workspace names', () => {
    expect(slugify('  Northwind Capital, LLC ')).toBe('northwind-capital-llc');
    expect(slugify('!!!')).toBe('workspace');
  });
});
