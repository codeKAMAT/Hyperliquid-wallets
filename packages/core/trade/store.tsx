import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { DebouncedWriter, type KV, asyncStorageKV, safeJsonParse } from '../data/local/storage';
import { fmtPrice } from '../saas/format';
import type { AccountState } from '../saas/info';
import { Store } from '../shared/store';
import { useStore } from '../state/hooks';
import { type Copy, type CopySettings, appendLog, copyPerformance, copyPositions, hitStopLoss, leaderExposure, planCopy, validateCopySettings } from './copy';
import {
  type Marks,
  type PaperAccount,
  type Side,
  type TickEvent,
  cancelOrder,
  closePosition,
  deposit,
  emptyAccount,
  paperId,
  placeLimit,
  restoreAccount,
  setTpSl,
  summarize,
  tick,
  trade,
  withdraw,
} from './paper';
import { seedDemo } from './seed';

/**
 * The paper account and copy subscriptions, kept on the device (like the workspace: this is a
 * static demo with no server). One immutable state in a Store, changed only through the actions
 * below, persisted with a short write-behind.
 */
export interface PaperState {
  readonly version: 1;
  readonly account: PaperAccount;
  readonly copies: readonly Copy[];
  /** The demo history has been generated (once, against the first live prices). */
  readonly seeded: boolean;
  /** Last market opened in the terminal, so /trade reopens it. */
  readonly lastCoin: string;
}

export const PAPER_STORAGE_KEY = 'wake:v1:paper';

export type ActionResult = { readonly ok: true; readonly message?: string } | { readonly ok: false; readonly error: string };

export function freshPaperState(now = Date.now()): PaperState {
  return { version: 1, account: emptyAccount(now), copies: [], seeded: false, lastCoin: 'BTC' };
}

export function restorePaperState(raw: string | null): PaperState | null {
  const parsed = safeJsonParse(raw) as Partial<PaperState> | undefined;
  if (!parsed || parsed.version !== 1) return null;
  const account = restoreAccount(parsed.account);
  if (!account) return null;
  return {
    version: 1,
    account,
    copies: Array.isArray(parsed.copies) ? parsed.copies : [],
    seeded: parsed.seeded === true,
    lastCoin: typeof parsed.lastCoin === 'string' && parsed.lastCoin ? parsed.lastCoin : 'BTC',
  };
}

const fmt = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const sym = (coin: string) => coin.replace(/^[a-z]+:/, '');

export class PaperStore {
  readonly state: Store<PaperState>;
  private writer: DebouncedWriter;

  constructor(
    initial: PaperState,
    private readonly kv: KV,
  ) {
    this.state = new Store(initial);
    this.writer = new DebouncedWriter(kv, 400);
  }

  private commit(fn: (s: PaperState) => PaperState) {
    this.state.update(fn);
    this.writer.schedule(PAPER_STORAGE_KEY, () => JSON.stringify(this.state.get()));
  }

  private apply(r: { ok: true; account: PaperAccount } | { ok: false; error: string }, message?: string): ActionResult {
    if (!r.ok) return r;
    this.commit((s) => ({ ...s, account: r.account }));
    return { ok: true, message };
  }

  flush(): Promise<void> {
    return this.writer.flush();
  }

  // ---------------------------------------------------------------- orders

  marketOrder(input: { coin: string; side: Side; margin: number; leverage: number; fillPx: number; maxLeverage: number; takeProfit?: number | null; stopLoss?: number | null }): ActionResult {
    const r = trade(this.state.get().account, {
      coin: input.coin,
      side: input.side,
      size: (input.margin * input.leverage) / input.fillPx,
      px: input.fillPx,
      leverage: input.leverage,
      maxLeverage: input.maxLeverage,
      reason: 'market',
      takeProfit: input.takeProfit ?? null,
      stopLoss: input.stopLoss ?? null,
    });
    return this.apply(r, r.ok ? `${input.side === 'long' ? 'Long' : 'Short'} ${sym(input.coin)} ${input.leverage}× filled at ${fmtPrice(r.fill?.px ?? NaN)}` : undefined);
  }

  limitOrder(input: Parameters<typeof placeLimit>[1]): ActionResult {
    return this.apply(placeLimit(this.state.get().account, input), `Limit ${input.side === 'long' ? 'buy' : 'sell'} ${sym(input.coin)} placed`);
  }

  cancelOrder(orderId: string): ActionResult {
    return this.apply(cancelOrder(this.state.get().account, orderId), 'Order cancelled');
  }

  close(positionId: string, px: number, fraction = 1): ActionResult {
    const r = closePosition(this.state.get().account, positionId, px, fraction);
    if (!r.ok) return r;
    const pnl = r.fill?.pnl ?? 0;
    return this.apply(r, `${fraction >= 1 ? 'Closed' : 'Reduced'} ${sym(r.fill?.coin ?? '')}: ${pnl >= 0 ? '+' : '−'}${fmt(Math.abs(pnl))}`);
  }

  closeAll(marks: Marks): ActionResult {
    let account = this.state.get().account;
    let n = 0;
    for (const p of account.positions) {
      const px = marks[p.coin]?.px;
      if (!px) continue;
      const r = closePosition(account, p.id, px);
      if (r.ok) {
        account = r.account;
        n++;
      }
    }
    if (n === 0) return { ok: false, error: 'No positions with a live price to close.' };
    return this.apply({ ok: true, account }, `Closed ${n} position${n === 1 ? '' : 's'}`);
  }

  setTpSl(positionId: string, takeProfit: number | null, stopLoss: number | null, mark: number): ActionResult {
    return this.apply(setTpSl(this.state.get().account, positionId, takeProfit, stopLoss, mark), 'Take profit / stop loss saved');
  }

  // ---------------------------------------------------------------- funds

  deposit(amount: number, method: string): ActionResult {
    return this.apply(deposit(this.state.get().account, amount, `Paper funds · ${method}`), `${fmt(amount)} added`);
  }

  withdraw(amount: number): ActionResult {
    return this.apply(withdraw(this.state.get().account, amount), `${fmt(amount)} withdrawn`);
  }

  /** Back to a clean $10,000 account. Copies are stopped (their history goes with the account). */
  reset(): void {
    this.commit((s) => ({ ...s, account: emptyAccount(), copies: [] }));
  }

  setLastCoin(coin: string): void {
    if (this.state.get().lastCoin !== coin) this.commit((s) => ({ ...s, lastCoin: coin }));
  }

  // ---------------------------------------------------------------- the clock

  /** Seed the demo history once, against the first live prices. */
  seedIfNeeded(marks: Marks, liveLeader?: { address: string; label: string }): boolean {
    const s = this.state.get();
    if (s.seeded) return false;
    // Only seed a pristine account: someone who already traded keeps their own history.
    const pristine = s.account.fills.length === 0 && s.account.positions.length === 0 && s.copies.length === 0;
    if (!pristine) {
      this.commit((x) => ({ ...x, seeded: true }));
      return false;
    }
    const seed = seedDemo(marks, Date.now(), liveLeader);
    this.commit((x) => ({ ...x, account: seed.account, copies: seed.copies, seeded: true }));
    return true;
  }

  tick(marks: Marks, now = Date.now()): TickEvent[] {
    const s = this.state.get();
    const r = tick(s.account, marks, now);
    // Ticks are frequent; only persist when something other than the clock moved.
    const changed = r.events.length > 0 || r.account.equity.length !== s.account.equity.length || r.account.balance !== s.account.balance;
    if (changed) this.commit((x) => ({ ...x, account: r.account }));
    else this.state.update((x) => ({ ...x, account: r.account }));
    return r.events;
  }

  // ---------------------------------------------------------------- copy trading

  startCopy(leader: { address: string; label: string }, settings: CopySettings, leaderState: AccountState | null, marks: Marks): ActionResult {
    const s = this.state.get();
    const a = leader.address.toLowerCase();
    if (s.copies.some((c) => c.leader === a && c.status !== 'stopped')) return { ok: false, error: `You are already copying ${leader.label}.` };
    const reserved = s.copies.filter((c) => c.status !== 'stopped').reduce((sum, c) => sum + Math.max(0, c.settings.allocation - copyPerformance(c, s.account, marks).marginUsed), 0);
    const err = validateCopySettings(settings, summarize(s.account, marks).available - reserved);
    if (err) return { ok: false, error: err };
    const now = Date.now();
    const baseline = settings.copyExisting || !leaderState ? {} : Object.fromEntries(Object.entries(leaderExposure(leaderState)).map(([k, v]) => [k, v.size]));
    const copy: Copy = {
      id: paperId('c'),
      leader: a,
      label: leader.label,
      settings,
      status: 'active',
      startedAt: now,
      stoppedAt: null,
      lastSyncAt: null,
      baseline,
      log: [
        {
          at: now,
          text: `Started copying with ${fmt(settings.allocation)} at up to ${settings.maxLeverage}×${settings.copyExisting ? '' : ', new trades only'}`,
          tone: 'info',
        },
      ],
    };
    this.commit((x) => ({ ...x, copies: [copy, ...x.copies] }));
    if (leaderState) this.syncCopies({ [a]: leaderState }, marks, now);
    return { ok: true, message: `Copying ${leader.label}` };
  }

  updateCopy(id: string, settings: CopySettings): ActionResult {
    const c = this.state.get().copies.find((x) => x.id === id);
    if (!c) return { ok: false, error: 'That copy no longer exists.' };
    const available = summarize(this.state.get().account, {}).available + c.settings.allocation;
    const err = validateCopySettings(settings, available);
    if (err) return { ok: false, error: err };
    this.commit((x) => ({
      ...x,
      copies: x.copies.map((y) => (y.id === id ? appendLog({ ...y, settings }, { at: Date.now(), text: `Settings changed: ${fmt(settings.allocation)} at up to ${settings.maxLeverage}×`, tone: 'info' }) : y)),
    }));
    return { ok: true, message: 'Copy settings saved' };
  }

  setCopyPaused(id: string, paused: boolean): ActionResult {
    const c = this.state.get().copies.find((x) => x.id === id);
    if (!c || c.status === 'stopped') return { ok: false, error: 'That copy is not running.' };
    this.commit((x) => ({
      ...x,
      copies: x.copies.map((y) =>
        y.id === id ? appendLog({ ...y, status: paused ? 'paused' : 'active' }, { at: Date.now(), text: paused ? 'Paused. Positions stay open but stop following the leader.' : 'Resumed following the leader.', tone: 'info' }) : y,
      ),
    }));
    return { ok: true, message: paused ? `Paused ${c.label}` : `Resumed ${c.label}` };
  }

  stopCopy(id: string, marks: Marks, closePositions = true, reason = 'Stopped by you'): ActionResult {
    const s = this.state.get();
    const c = s.copies.find((x) => x.id === id);
    if (!c || c.status === 'stopped') return { ok: false, error: 'That copy is not running.' };
    let account = s.account;
    let closed = 0;
    if (closePositions) {
      for (const p of copyPositions(account, id)) {
        const px = marks[p.coin]?.px;
        if (!px) continue;
        const r = closePosition(account, p.id, px, 1, 'copy');
        if (r.ok) {
          account = r.account;
          closed++;
        }
      }
    } else {
      // Kept positions become ordinary manual positions.
      account = { ...account, positions: account.positions.map((p) => (p.source.kind === 'copy' && p.source.copyId === id ? { ...p, source: { kind: 'manual' } } : p)) };
    }
    const now = Date.now();
    const text = closePositions ? `${reason}. ${closed} position${closed === 1 ? '' : 's'} closed at market.` : `${reason}. Positions kept as your own.`;
    this.commit((x) => ({ ...x, account, copies: x.copies.map((y) => (y.id === id ? appendLog({ ...y, status: 'stopped', stoppedAt: now }, { at: now, text, tone: 'warn' }) : y)) }));
    return { ok: true, message: `Stopped copying ${c.label}` };
  }

  /**
   * Bring every active copy in line with its leader's live positions. Leaders whose state is
   * missing (request failed) are skipped and retried on the next sync.
   */
  syncCopies(leaders: Readonly<Record<string, AccountState | null>>, marks: Marks, now = Date.now()): void {
    const s = this.state.get();
    let account = s.account;
    let touched = false;
    const copies = s.copies.map((c) => {
      if (c.status !== 'active') return c;
      const leader = leaders[c.leader];
      if (!leader) return c;
      let copy: Copy = c;
      const plan = planCopy(copy, leader, copyPositions(account, copy.id), marks);
      for (const act of plan.actions) {
        const m = marks[act.coin];
        if (!m) continue;
        const r = trade(account, {
          coin: act.coin,
          side: act.side,
          size: act.size,
          px: m.px,
          leverage: act.leverage,
          maxLeverage: m.maxLeverage,
          reason: 'copy',
          source: { kind: 'copy', copyId: copy.id, leader: copy.leader },
          now,
        });
        const verb = { open: 'Opened', add: 'Added to', reduce: 'Trimmed', close: 'Closed', flip: 'Flipped' }[act.kind];
        if (r.ok) {
          account = r.account;
          const pnl = r.fill && r.fill.dir === 'close' ? r.fill.pnl : null;
          copy = appendLog(copy, {
            at: now,
            text: `${verb} ${act.kind === 'open' || act.kind === 'flip' ? `${act.side} ` : ''}${sym(act.coin)} at ${fmtPrice(m.px)}${pnl !== null ? ` (${pnl >= 0 ? '+' : '−'}${fmt(Math.abs(pnl))})` : ''}`,
            tone: pnl === null ? 'info' : pnl >= 0 ? 'up' : 'down',
          });
        } else {
          copy = appendLog(copy, { at: now, text: `Skipped ${sym(act.coin)}: ${r.error}`, tone: 'warn' });
        }
      }
      touched = touched || plan.actions.length > 0;
      copy = { ...copy, baseline: plan.baseline, lastSyncAt: now };
      // Stop-loss on the copy as a whole.
      const perf = copyPerformance(copy, account, marks);
      if (hitStopLoss(copy, perf)) {
        for (const p of copyPositions(account, copy.id)) {
          const px = marks[p.coin]?.px;
          if (!px) continue;
          const r = closePosition(account, p.id, px, 1, 'stop-loss', now);
          if (r.ok) account = r.account;
        }
        copy = appendLog({ ...copy, status: 'stopped', stoppedAt: now }, { at: now, text: `Stop loss hit at ${fmt(perf.pnl)}. Copy stopped and positions closed.`, tone: 'down' });
        touched = true;
      }
      return copy;
    });
    if (touched) this.commit((x) => ({ ...x, account, copies }));
    else this.state.update((x) => ({ ...x, copies }));
  }
}

const PaperContext = createContext<PaperStore | null>(null);

export function PaperProvider({ children, kv = asyncStorageKV }: { children: React.ReactNode; kv?: KV }) {
  const [store, setStore] = useState<PaperStore | null>(null);
  useEffect(() => {
    let alive = true;
    kv.getMany([PAPER_STORAGE_KEY])
      .then((r) => restorePaperState(r[PAPER_STORAGE_KEY]))
      .catch(() => null)
      .then((saved) => {
        if (alive) setStore(new PaperStore(saved ?? freshPaperState(), kv));
      });
    return () => {
      alive = false;
    };
  }, [kv]);
  if (!store) return null;
  return <PaperContext.Provider value={store}>{children}</PaperContext.Provider>;
}

export function usePaperStore(): PaperStore {
  const s = useContext(PaperContext);
  if (!s) throw new Error('usePaperStore must be used inside PaperProvider');
  return s;
}

export function usePaper(): { state: PaperState; paper: PaperStore } {
  const paper = usePaperStore();
  const state = useStore(paper.state);
  return useMemo(() => ({ state, paper }), [state, paper]);
}
