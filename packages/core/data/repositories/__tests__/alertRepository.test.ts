import { Fill, parseFill } from '../../../domain/fills';
import { rawFill } from '../../../testUtils/fixtures';
import { AlertRepository, AlertItem, INBOX_LIMIT, unreadCount } from '../alertRepository';
import { memoryKV } from '../../local/storage';

const W = [
  { label: 'Trader 1', address: '0xf5d81a135f756ca16544e53c20fc20643ec3ad53' },
  { label: 'Trader 2', address: '0xc926ddba8b7617dbc65712f20cf8e1b58b8598d3' },
];
const A = W[0].address;
const fill = (over: Partial<Record<string, unknown>>): Fill => {
  const r = parseFill(rawFill(over));
  if (r.kind !== 'fill') throw new Error('bad');
  return r.fill;
};

const live: AlertRepository[] = [];
afterEach(async () => {
  await Promise.all(live.splice(0).map((e) => e.dispose()));
});

async function engine(opts: { kv?: ReturnType<typeof memoryKV>; profile?: string; now?: number; fg?: boolean } = {}) {
  const kv = opts.kv ?? memoryKV();
  const alerts: AlertItem[] = [];
  let now = opts.now ?? 1000;
  let fg = opts.fg ?? true;
  const e = new AlertRepository(opts.profile ?? 'demo-a', W, kv, () => fg, (a) => alerts.push(a), () => now);
  live.push(e);
  await e.load();
  return { e, kv, alerts, setNow: (n: number) => (now = n), setFg: (v: boolean) => (fg = v) };
}

describe('AlertRepository', () => {
  it('alerts on live fills that meet or exceed the threshold, after activation', async () => {
    const { e, alerts } = await engine({ now: 1000 });
    expect(e.setRule(A, '10,000', true)).toEqual({ ok: true });
    e.process(A, [fill({ time: 2000, px: '2500', sz: '4' })], 'live'); // exactly $10,000
    e.process(A, [fill({ time: 3000, px: '2500', sz: '3.9999' })], 'live'); // just under
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({ label: 'Trader 1', notionalText: '$10,000.00', thresholdText: '$10,000.00' });
    expect(unreadCount(e.state.get())).toBe(1);
  });

  it('never alerts for snapshot, history or recovery fills, and they mark fills processed', async () => {
    const { e, alerts } = await engine({ now: 1000 });
    e.setRule(A, '1', true);
    const f = fill({ time: 5000 });
    e.process(A, [f], 'snapshot');
    e.process(A, [fill({ time: 6000 })], 'history');
    e.process(A, [fill({ time: 7000 })], 'recovery');
    expect(alerts).toHaveLength(0);
    e.process(A, [f], 'live'); // stream re-delivers an already-seen fill
    expect(alerts).toHaveLength(0);
    expect(e.getCheckpoint(A).t).toBe(7000);
  });

  it('ignores fills from before the rule was enabled, disabled rules, and background time', async () => {
    const { e, alerts, setNow, setFg } = await engine({ now: 10_000 });
    e.setRule(A, '1', true); // enabledAt = 10_000
    e.process(A, [fill({ time: 9_999 })], 'live');
    e.setRule(A, '1', false);
    e.process(A, [fill({ time: 11_000 })], 'live');
    setNow(20_000);
    e.setRule(A, '1', true); // re-armed at 20_000
    setFg(false);
    e.process(A, [fill({ time: 21_000 })], 'live');
    expect(alerts).toHaveLength(0);
    setFg(true);
    e.process(A, [fill({ time: 22_000 })], 'live');
    expect(alerts).toHaveLength(1);
  });

  it('keeps enabledAt when only the threshold changes', async () => {
    const { e, setNow } = await engine({ now: 1000 });
    e.setRule(A, '100', true);
    setNow(5000);
    e.setRule(A, '200', true);
    expect(e.state.get().rules[A].enabledAt).toBe(1000);
  });

  it('does not re-alert a fill after relaunch (checkpoint persisted per profile+wallet)', async () => {
    const kv = memoryKV();
    const first = await engine({ kv, now: 1000 });
    first.e.setRule(A, '1', true);
    const f = fill({ time: 2000 });
    first.e.process(A, [f], 'live');
    expect(first.alerts).toHaveLength(1);
    await first.e.dispose();

    const relaunched = await engine({ kv, now: 3000 });
    relaunched.e.process(A, [f], 'live');
    expect(relaunched.alerts).toHaveLength(0);
    expect(relaunched.e.state.get().inbox).toHaveLength(1);
    expect(relaunched.e.state.get().rules[A].threshold).toBe('1');
  });

  it('isolates profiles', async () => {
    const kv = memoryKV();
    const a = await engine({ kv, profile: 'demo-a' });
    a.e.setRule(A, '1', true);
    a.e.process(A, [fill({ time: 2000 })], 'live');
    await a.e.dispose();
    const b = await engine({ kv, profile: 'demo-b' });
    expect(b.e.state.get().rules).toEqual({});
    expect(b.e.state.get().inbox).toEqual([]);
    expect(b.e.getCheckpoint(A).t).toBe(0);
  });

  it('is inert after dispose (late events cannot alert)', async () => {
    const { e, alerts } = await engine();
    e.setRule(A, '1', true);
    await e.dispose();
    e.process(A, [fill({ time: 5000 })], 'live');
    expect(alerts).toHaveLength(0);
  });

  it('validates thresholds and wallets', async () => {
    const { e } = await engine();
    expect(e.setRule(A, '0', true).ok).toBe(false);
    expect(e.setRule(A, 'abc', true).ok).toBe(false);
    expect(e.setRule('0x' + '1'.repeat(40), '5', true).ok).toBe(false);
  });

  it('bounds the inbox and tracks read state', async () => {
    const { e } = await engine({ now: 0 });
    e.setRule(A, '1', true);
    for (let i = 1; i <= INBOX_LIMIT + 20; i++) e.process(A, [fill({ time: i })], 'live');
    const s = e.state.get();
    expect(s.inbox).toHaveLength(INBOX_LIMIT);
    expect(s.inbox[0].fillTime).toBe(INBOX_LIMIT + 20);
    e.markRead(s.inbox[0].id);
    expect(unreadCount(e.state.get())).toBe(INBOX_LIMIT - 1);
    e.markAllRead();
    expect(unreadCount(e.state.get())).toBe(0);
  });

  it('survives corrupt persisted data', async () => {
    const kv = memoryKV({
      'hlwm:v1:p:demo-a:rules': '{not json',
      'hlwm:v1:p:demo-a:inbox': JSON.stringify([{ id: 1 }, null, 'x']),
      [`hlwm:v1:p:demo-a:cp:${A}`]: JSON.stringify({ v: 1, t: 'x' }),
    });
    const { e } = await engine({ kv });
    expect(e.state.get()).toMatchObject({ loaded: true, rules: {}, inbox: [] });
  });

  it('filters by coin and side, and supports live direction-flip rules', async () => {
    const kv = memoryKV();
    const first = await engine({ kv, now: 1000 });
    expect(first.e.setRule(A, '1000', true, { coin: 'btc', side: 'B' })).toEqual({ ok: true });
    first.e.process(A, [fill({ time: 2000, coin: 'ETH', side: 'B', px: '2000', sz: '1' })], 'live'); // wrong coin
    first.e.process(A, [fill({ time: 2100, coin: 'BTC', side: 'A', px: '2000', sz: '1' })], 'live'); // wrong side
    first.e.process(A, [fill({ time: 2200, coin: 'BTC', side: 'B', px: '2000', sz: '1' })], 'live'); // match
    expect(first.alerts).toHaveLength(1);
    expect(first.alerts[0].thresholdText).toContain('BTC');
    await first.e.dispose();

    const flip = await engine({ kv: memoryKV(), now: 1000 });
    expect(flip.e.setRule(A, '0', true, { kind: 'flip' })).toEqual({ ok: true });
    flip.e.process(A, [fill({ time: 2000, dir: 'Open Long', px: '100', sz: '1' })], 'live');
    flip.e.process(A, [fill({ time: 2100, dir: 'Long > Short', px: '100', sz: '1' })], 'live');
    expect(flip.alerts).toHaveLength(1);
    expect(flip.alerts[0].thresholdText).toBe('Direction flip');
  });
});
