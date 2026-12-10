import { Checkpoint, EMPTY_CHECKPOINT, advance, isProcessed, parseCheckpoint } from '../../domain/checkpoint';
import type { WalletConfig } from '../../domain/config';
import { cmp, formatUsd } from '../../domain/decimal';
import type { Fill, Side } from '../../domain/fills';
import { Store } from '../../shared/store';
import { parseThreshold } from '../../domain/threshold';
import { DebouncedWriter, KV, safeJsonParse, storageKeys } from '../local/storage';
import type { FillSource } from './walletRepository';

export interface AlertRule {
  /** Canonical decimal string, validated by parseThreshold. */
  readonly threshold: string;
  readonly enabled: boolean;
  /** Wall-clock ms when the rule was last switched on. Fills older than this never alert. */
  readonly enabledAt: number | null;
  readonly updatedAt: number;
}

export interface AlertItem {
  readonly id: string;
  readonly address: string;
  readonly label: string;
  readonly coin: string;
  readonly side: Side;
  readonly px: string;
  readonly sz: string;
  readonly dir: string;
  readonly notionalText: string;
  readonly thresholdText: string;
  readonly fillTime: number;
  readonly createdAt: number;
  readonly read: boolean;
}

export interface AlertsState {
  readonly loaded: boolean;
  readonly rules: Readonly<Record<string, AlertRule>>;
  readonly inbox: readonly AlertItem[];
}

export const INBOX_LIMIT = 100;

export function unreadCount(s: AlertsState): number {
  let n = 0;
  for (const a of s.inbox) if (!a.read) n++;
  return n;
}

function parseRules(raw: unknown, wallets: readonly WalletConfig[]): Record<string, AlertRule> {
  const out: Record<string, AlertRule> = {};
  if (typeof raw !== 'object' || raw === null) return out;
  for (const w of wallets) {
    const r = (raw as Record<string, Partial<AlertRule>>)[w.address];
    if (!r || typeof r.threshold !== 'string') continue;
    const t = parseThreshold(r.threshold);
    if (!t.ok) continue;
    out[w.address] = {
      threshold: t.value,
      enabled: r.enabled === true,
      enabledAt: typeof r.enabledAt === 'number' && Number.isFinite(r.enabledAt) ? r.enabledAt : null,
      updatedAt: typeof r.updatedAt === 'number' ? r.updatedAt : 0,
    };
  }
  return out;
}

function parseInbox(raw: unknown): AlertItem[] {
  if (!Array.isArray(raw)) return [];
  const str = (v: unknown, max = 80) => (typeof v === 'string' && v.length <= max ? v : null);
  const out: AlertItem[] = [];
  for (const r of raw.slice(0, INBOX_LIMIT)) {
    if (typeof r !== 'object' || r === null) continue;
    const a = r as Record<string, unknown>;
    const id = str(a.id), address = str(a.address), label = str(a.label), coin = str(a.coin);
    if (!id || !address || !label || !coin) continue;
    if (a.side !== 'B' && a.side !== 'A') continue;
    if (typeof a.fillTime !== 'number' || typeof a.createdAt !== 'number') continue;
    out.push({
      id, address, label, coin,
      side: a.side,
      px: str(a.px) ?? '',
      sz: str(a.sz) ?? '',
      dir: str(a.dir) ?? '',
      notionalText: str(a.notionalText) ?? '',
      thresholdText: str(a.thresholdText) ?? '',
      fillTime: a.fillTime,
      createdAt: a.createdAt,
      read: a.read === true,
    });
  }
  return out;
}

/**
 * Per-profile alert rules, inbox and checkpoints. One instance per signed-in session; after
 * dispose() nothing it receives can raise an alert or touch storage.
 */
export class AlertRepository {
  readonly state = new Store<AlertsState>({ loaded: false, rules: {}, inbox: [] });
  private checkpoints = new Map<string, Checkpoint>();
  private disposed = false;
  private readonly cpWriter: DebouncedWriter;
  private readonly writer: DebouncedWriter;

  constructor(
    readonly profileId: string,
    private readonly wallets: readonly WalletConfig[],
    private readonly kv: KV,
    private readonly isForeground: () => boolean,
    private readonly onAlert: (item: AlertItem) => void,
    private readonly now: () => number = Date.now,
  ) {
    this.cpWriter = new DebouncedWriter(kv, 1000);
    this.writer = new DebouncedWriter(kv, 150);
  }

  async load(): Promise<void> {
    const cpKeys = this.wallets.map((w) => storageKeys.checkpoint(this.profileId, w.address));
    const rulesKey = storageKeys.rules(this.profileId);
    const inboxKey = storageKeys.inbox(this.profileId);
    let values: Record<string, string | null> = {};
    try {
      values = await this.kv.getMany([rulesKey, inboxKey, ...cpKeys]);
    } catch {
      // Unreadable storage: start empty rather than crash.
    }
    if (this.disposed) return;
    this.wallets.forEach((w, i) => this.checkpoints.set(w.address, parseCheckpoint(safeJsonParse(values[cpKeys[i]]))));
    this.state.set({
      loaded: true,
      rules: parseRules(safeJsonParse(values[rulesKey]), this.wallets),
      inbox: parseInbox(safeJsonParse(values[inboxKey])),
    });
  }

  getCheckpoint(address: string): Checkpoint {
    return this.checkpoints.get(address) ?? EMPTY_CHECKPOINT;
  }

  /**
   * Every fill advances the checkpoint; only fills that arrive as live stream updates while the
   * app is in the foreground, after the rule was enabled, and at/above the threshold alert.
   */
  process(address: string, fills: readonly Fill[], source: FillSource): void {
    if (this.disposed || !this.state.get().loaded || fills.length === 0) return;
    const wallet = this.wallets.find((w) => w.address === address);
    if (!wallet) return;
    let cp = this.getCheckpoint(address);
    const before = cp;
    const rule = this.state.get().rules[address];
    const threshold = rule?.enabled ? parseThreshold(rule.threshold) : null;
    const foreground = this.isForeground();
    const ascending = fills.length > 1 ? [...fills].sort((a, b) => a.time - b.time || a.tid - b.tid) : fills;
    const created: AlertItem[] = [];
    for (const f of ascending) {
      if (isProcessed(cp, f)) continue;
      cp = advance(cp, f);
      if (source !== 'live' || !foreground || !rule?.enabled || !threshold?.ok) continue;
      if (rule.enabledAt === null || f.time < rule.enabledAt) continue;
      if (cmp(f.notional, threshold.dec) < 0) continue;
      created.push({
        id: `${address}:${f.key}`,
        address,
        label: wallet.label,
        coin: f.coin,
        side: f.side,
        px: f.px,
        sz: f.sz,
        dir: f.dir,
        notionalText: f.notionalText,
        thresholdText: formatUsd(threshold.dec),
        fillTime: f.time,
        createdAt: this.now(),
        read: false,
      });
    }
    if (cp !== before) {
      this.checkpoints.set(address, cp);
      const key = storageKeys.checkpoint(this.profileId, address);
      this.cpWriter.schedule(key, () => JSON.stringify(this.checkpoints.get(address)));
    }
    if (created.length) {
      const s = this.state.get();
      const existing = new Set(s.inbox.map((a) => a.id));
      const fresh = created.filter((a) => !existing.has(a.id)).reverse(); // newest first
      if (fresh.length === 0) return;
      this.setInbox([...fresh, ...s.inbox].slice(0, INBOX_LIMIT));
      this.onAlert(fresh[0]); // banner shows the newest; all of them are in the inbox
    }
  }

  setRule(address: string, thresholdInput: string, enabled: boolean): { ok: true } | { ok: false; error: string } {
    if (this.disposed) return { ok: false, error: 'Session ended.' };
    if (!this.wallets.some((w) => w.address === address)) return { ok: false, error: 'Unknown wallet.' };
    const t = parseThreshold(thresholdInput);
    if (!t.ok) return t;
    const s = this.state.get();
    const prev = s.rules[address];
    const now = this.now();
    const rule: AlertRule = {
      threshold: t.value,
      enabled,
      // Re-arm only on a disabled->enabled transition, so history before activation never alerts.
      enabledAt: enabled ? (prev?.enabled && prev.enabledAt !== null ? prev.enabledAt : now) : null,
      updatedAt: now,
    };
    const rules = { ...s.rules, [address]: rule };
    this.state.set({ ...s, rules });
    this.writer.schedule(storageKeys.rules(this.profileId), () => JSON.stringify(this.state.get().rules));
    return { ok: true };
  }

  markRead(id: string): void {
    const s = this.state.get();
    if (!s.inbox.some((a) => a.id === id && !a.read)) return;
    this.setInbox(s.inbox.map((a) => (a.id === id ? { ...a, read: true } : a)));
  }

  markAllRead(): void {
    const s = this.state.get();
    if (!s.inbox.some((a) => !a.read)) return;
    this.setInbox(s.inbox.map((a) => (a.read ? a : { ...a, read: true })));
  }

  clearInbox(): void {
    this.setInbox([]);
  }

  private setInbox(inbox: AlertItem[]): void {
    if (this.disposed) return;
    this.state.set({ ...this.state.get(), inbox });
    this.writer.schedule(storageKeys.inbox(this.profileId), () => JSON.stringify(this.state.get().inbox));
  }

  async flush(): Promise<void> {
    await Promise.all([this.cpWriter.flush(), this.writer.flush()]);
  }

  /** Persist what this profile already decided, then go inert. */
  async dispose(): Promise<void> {
    if (this.disposed) return;
    this.disposed = true;
    this.state.clearListeners();
    await this.flush();
  }
}
