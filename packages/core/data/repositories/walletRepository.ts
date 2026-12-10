import type { HistoryTiming } from '../../shared/perf';
import { backoffDelay } from '../../shared/backoff';
import type { WalletConfig } from '../../domain/config';
import { Fill, ParsedBatch, mergeFills } from '../../domain/fills';
import { formatDateTime } from '../../shared/format';
import { devLog } from '../../shared/log';
import { Store } from '../../shared/store';
import { FILLS_PAGE_LIMIT, FillsResponse, InfoApi, describeError, isAbortError } from '../remote/hyperliquidApi';
import { CACHE_MAX_FILLS, CachedWallet, FillCacheSource } from '../local/fillCache';

export type FillSource = 'snapshot' | 'live' | 'history' | 'recovery' | 'older';
export type FillSink = (address: string, fills: readonly Fill[], source: FillSource) => void;

export type HistoryState = 'none' | 'loading' | 'loaded' | 'error';
export type OlderState = 'idle' | 'loading' | 'error' | 'exhausted';
/** Data completeness, independent of socket health and of when the last trade happened. */
export type SyncState = 'waiting' | 'synced' | 'recovering' | 'gap' | 'error';

/** Activity after `from` (and before `to`, when known) is missing from the list. */
export interface Gap {
  readonly id: string;
  readonly from: number;
  readonly to: number | null;
  readonly reason: string;
}

export interface WalletState {
  readonly address: string;
  readonly label: string;
  /** In-scope fills, newest first, contiguous back to the history floor (except explicit gaps). */
  readonly fills: readonly Fill[];
  readonly snapshotSeen: boolean;
  readonly history: HistoryState;
  readonly historyError: string | null;
  readonly older: OlderState;
  readonly olderError: string | null;
  readonly hasMoreOlder: boolean;
  readonly sync: SyncState;
  readonly syncDetail: string | null;
  readonly gaps: readonly Gap[];
  /** Set when Hyperliquid returned no fills at all / only out-of-scope fills. */
  readonly emptyReason: 'no-fills' | 'no-perp-fills' | null;
  readonly malformed: number;
  readonly outOfScope: number;
  /** Wall-clock time the last live (non-snapshot) message for this wallet arrived. */
  readonly lastLiveAt: number | null;
  /** performance.now() timestamps for the initial history load (perf diagnostics). */
  readonly historyTiming: HistoryTiming | null;
  /**
   * Non-null while the list shows trades saved on this device that haven't been reconciled with
   * Hyperliquid yet: the wall-clock time they were last known to be up to date.
   */
  readonly cachedAt: number | null;
}

export interface WalletRepositoryOptions {
  /** Coalesce UI notifications (ms). 0 = synchronous (tests). */
  notifyDelayMs?: number;
  /** How long ensureHistory() waits for the live subscription before loading anyway. */
  waitForLiveMs?: number;
  /** Offline cache (local data source). Without one nothing is saved or restored. */
  cache?: FillCacheSource;
  /** Network reachability; REST work requested while offline is deferred until resumeDeferredWork(). */
  isOnline?: () => boolean;
  now?: () => number;
}

const OLDER_TARGET_FILLS = 1000;
const OLDER_MAX_ATTEMPTS = 4;
const RECOVERY_MAX_ATTEMPTS = 6;
const RETAIN_VIEWED = 12_000;
const RETAIN_BACKGROUND_WITH_HISTORY = 2_500;
const RETAIN_BACKGROUND_NO_HISTORY = 200;

const perfNow = (): number => (globalThis.performance?.now ? globalThis.performance.now() : Date.now());

/**
 * Owns one wallet's fills for the lifetime of a session.
 *
 * Merging model: `fills` is a newest-first, key-deduplicated list that is complete from
 * `floorTime` up to the live head. That invariant holds because:
 *  - the live subscription delivers every fill after its snapshot;
 *  - REST history issued *after* the subscription is live overlaps the stream, so the union
 *    has no hole at the boundary (duplicates are dropped by key);
 *  - whenever continuity is broken (socket drop, app paused, history fetched while not live),
 *    `pendingRecoveryFrom` remembers the newest time we know is complete and the next snapshot
 *    triggers a backfill from there. If the backfill can't close the hole, a Gap is recorded and
 *    shown instead of pretending the data is synchronized.
 */
export class WalletRepository {
  readonly state: Store<WalletState>;
  private draft: WalletState;
  private keys = new Set<string>();
  private newestRawTime: number | null = null;
  private floorTime: number | null = null;
  private live = false;
  private pendingRecoveryFrom: number | null = null;
  private recoveryAttempt = 0;
  private recoveryCtrl: AbortController | null = null;
  private olderCtrl: AbortController | null = null;
  private timers = new Set<ReturnType<typeof setTimeout>>();
  private publishTimer: ReturnType<typeof setTimeout> | null = null;
  private waitTimer: ReturnType<typeof setTimeout> | null = null;
  private wantHistory = false;
  private autoHistoryTried = false;
  private anyRaw = false;
  private viewers = 0;
  private disposed = false;
  private gapSeq = 0;
  /** Showing saved snapshot-window trades: a placeholder until the first live snapshot replaces them. */
  private provisional = false;
  private suppressSave = false;
  /** Wall-clock time the list was last known complete up to the head (for the offline cache). */
  private lastFreshAt: number | null = null;
  private deferredHistory = false;
  private deferredOlder = false;
  private readonly notifyDelayMs: number;
  private readonly waitForLiveMs: number;
  private readonly cache: FillCacheSource | null;
  private readonly isOnline: () => boolean;
  private readonly now: () => number;
  private readonly snapshotForCache = () => this.exportSnapshot();

  constructor(
    readonly wallet: WalletConfig,
    private readonly api: InfoApi,
    private readonly sink: FillSink,
    private readonly sessionSignal: AbortSignal,
    opts: WalletRepositoryOptions = {},
  ) {
    this.notifyDelayMs = opts.notifyDelayMs ?? 100;
    this.waitForLiveMs = opts.waitForLiveMs ?? 4000;
    this.cache = opts.cache ?? null;
    this.isOnline = opts.isOnline ?? (() => true);
    this.now = opts.now ?? Date.now;
    this.draft = {
      address: wallet.address,
      label: wallet.label,
      fills: [],
      snapshotSeen: false,
      history: 'none',
      historyError: null,
      older: 'idle',
      olderError: null,
      hasMoreOlder: false,
      sync: 'waiting',
      syncDetail: null,
      gaps: [],
      emptyReason: null,
      malformed: 0,
      outOfScope: 0,
      lastLiveAt: null,
      historyTiming: null,
      cachedAt: null,
    };
    this.state = new Store(this.draft);
  }

  get address(): string {
    return this.wallet.address;
  }

  // ---------------------------------------------------------------- socket events

  onSnapshot(batch: ParsedBatch): void {
    if (this.disposed) return;
    this.live = true;
    this.countBatch(batch);
    if (this.provisional) {
      // Saved snapshot-window trades were a placeholder; the fresh snapshot replaces them.
      this.provisional = false;
      this.resetFills();
      this.patch({ gaps: [], cachedAt: null });
    }
    const hasHistory = this.draft.history !== 'none';
    if (!hasHistory) {
      // Nothing beyond the snapshot window was ever claimed: restart from the fresh snapshot.
      // (Older snapshot/live fills could be separated from it by an unknown hole.)
      this.resetFills();
      this.applyFills(batch.fills, 'snapshot');
      this.bumpRaw(batch);
      this.floorTime = batch.oldestRawTime;
      this.patch({ snapshotSeen: true, gaps: [], sync: 'synced', syncDetail: null, cachedAt: null });
    } else {
      const from = this.pendingRecoveryFrom;
      this.applyFills(batch.fills, 'snapshot');
      this.bumpRaw(batch);
      this.patch({ snapshotSeen: true });
      if (from !== null) void this.recover(from);
      else if (this.draft.sync !== 'gap') this.patch({ sync: 'synced', syncDetail: null, cachedAt: null });
    }
    this.updateEmptyReason();
    if (this.wantHistory && this.draft.history === 'loading' && this.waitTimer) {
      this.clearWait();
      void this.loadInitialHistory();
    }
    if (!this.autoHistoryTried && this.draft.history === 'none' && this.draft.fills.length === 0 && batch.rawCount > 0) {
      // Snapshot (≈30 newest fills) had nothing in scope; look further back once for the watchlist.
      this.autoHistoryTried = true;
      this.ensureHistory();
    }
  }

  onLive(batch: ParsedBatch): void {
    if (this.disposed) return;
    this.countBatch(batch);
    this.applyFills(batch.fills, 'live');
    this.bumpRaw(batch);
    this.patch({ lastLiveAt: Date.now() });
    this.updateEmptyReason();
  }

  onDisconnected(): void {
    if (this.disposed) return;
    if (this.live && this.pendingRecoveryFrom === null) {
      // Re-save with the time the data was last complete, even for a quiet wallet whose trades
      // didn't change (the sync manager flushes right after: background, offline).
      this.lastFreshAt = this.now();
      if (this.draft.fills.length > 0) this.scheduleSave();
    }
    this.live = false;
    this.cancelRecovery();
    if (this.draft.history !== 'none' && this.pendingRecoveryFrom === null && this.newestRawTime !== null) {
      this.pendingRecoveryFrom = this.newestRawTime;
    }
    if (this.draft.sync === 'synced' || this.draft.sync === 'recovering' || this.draft.sync === 'error') {
      this.patch({ sync: 'waiting', syncDetail: null });
    }
  }

  // ---------------------------------------------------------------- history

  /** Called when a screen needs more than the snapshot window. Idempotent. */
  ensureHistory(): void {
    if (this.disposed) return;
    const h = this.draft.history;
    if (h === 'loading' || h === 'loaded') return;
    if (!this.isOnline()) {
      // Remembered, and run when the network returns (resumeDeferredWork).
      this.deferredHistory = true;
      return;
    }
    this.deferredHistory = false;
    this.patch({ history: 'loading', historyError: null });
    if (this.live) {
      void this.loadInitialHistory();
      return;
    }
    // Prefer to request after the subscription is live so REST and stream overlap; don't wait forever.
    this.wantHistory = true;
    this.waitTimer = this.setTimer(() => {
      this.waitTimer = null;
      void this.loadInitialHistory();
    }, this.waitForLiveMs);
  }

  retryHistory(): void {
    if (this.draft.history === 'error') this.ensureHistory();
  }

  private async loadInitialHistory(): Promise<void> {
    this.wantHistory = false;
    const requestedWhileLive = this.live;
    let res: FillsResponse;
    try {
      res = await this.api.userFills(this.address, this.sessionSignal);
    } catch (e) {
      if (this.disposed || isAbortError(e)) return;
      this.patch({ history: 'error', historyError: describeError(e) });
      return;
    }
    if (this.disposed) return;
    this.countBatch(res);
    if (this.provisional) {
      // History is authoritative for the head too; drop the saved placeholder.
      this.provisional = false;
      this.resetFills();
      this.patch({ gaps: [], cachedAt: null });
    }
    const complete = res.rawCount < FILLS_PAGE_LIMIT;
    if (!complete && this.newestRawTime !== null && res.oldestRawTime !== null && res.oldestRawTime > this.newestRawTime) {
      // The newest-2000 window doesn't reach what we held (socket dropped mid-request and lots
      // happened); the older island can't be proven contiguous, so drop it.
      this.resetFills();
      this.patch({ gaps: [] });
    }
    this.applyFills(res.fills, 'history');
    this.bumpRaw(res);
    if (complete) this.floorTime = 0;
    else if (res.oldestRawTime !== null) {
      this.floorTime = this.floorTime === null ? res.oldestRawTime : Math.min(this.floorTime, res.oldestRawTime);
    }
    this.patch({
      history: 'loaded',
      historyError: null,
      hasMoreOlder: !complete,
      older: complete ? 'exhausted' : 'idle',
      historyTiming: {
        requestStartedAt: res.requestStartedAt,
        responseReceivedAt: res.responseReceivedAt,
        responseParsedAt: res.responseParsedAt,
        appliedAt: perfNow(),
        count: res.fills.length,
      },
    });
    this.updateEmptyReason();
    if (!requestedWhileLive && res.newestRawTime !== null) {
      this.pendingRecoveryFrom =
        this.pendingRecoveryFrom === null ? res.newestRawTime : Math.min(this.pendingRecoveryFrom, res.newestRawTime);
      if (this.live) void this.recover(this.pendingRecoveryFrom);
    }
    this.trimIfNeeded();
    this.publishNow();
  }

  /**
   * Page further back with userFillsByTime. The endpoint returns the *earliest* ≤2000 fills in
   * [startTime, endTime], so a full page means the window was truncated and would leave a hole
   * next to what we already have. We pick a window expected to hold ~1000 fills (from observed
   * density), and narrow it if the page comes back full. Only complete windows are merged.
   */
  async loadOlder(): Promise<void> {
    if (this.disposed || this.draft.older === 'loading' || this.draft.older === 'exhausted') return;
    if (this.draft.history !== 'loaded' || this.floorTime === null) return;
    if (!this.isOnline()) {
      this.deferredOlder = true;
      return;
    }
    this.deferredOlder = false;
    const ctrl = new AbortController();
    this.olderCtrl = ctrl;
    const onSession = () => ctrl.abort();
    this.sessionSignal.addEventListener('abort', onSession, { once: true });
    this.patch({ older: 'loading', olderError: null });
    const anchor = this.floorTime;
    let span = this.estimateSpan(anchor);
    try {
      for (let attempt = 0; attempt < OLDER_MAX_ATTEMPTS; attempt++) {
        const start = Math.max(0, anchor - span);
        const res = await this.api.userFillsByTime(this.address, start, anchor, ctrl.signal);
        if (this.disposed || ctrl.signal.aborted) return;
        this.countBatch(res);
        if (res.rawCount >= FILLS_PAGE_LIMIT) {
          // Truncated: 2000 fills in [start, res.newestRawTime]. Narrow using the observed density.
          const observed = Math.max(1, (res.newestRawTime ?? anchor) - start);
          span = Math.max(1, Math.min(span / 2, observed * (OLDER_TARGET_FILLS / FILLS_PAGE_LIMIT)));
          continue;
        }
        if (res.rawCount === 0 && start > 0) {
          // Nothing in this window - look all the way back once (cheap when it's empty too).
          span = anchor;
          continue;
        }
        this.applyFills(res.fills, 'older');
        this.floorTime = start;
        const exhausted = start === 0;
        this.patch({ older: exhausted ? 'exhausted' : 'idle', hasMoreOlder: !exhausted });
        this.publishNow();
        return;
      }
      this.patch({ older: 'error', olderError: 'History is too dense to page right now. Try again.' });
    } catch (e) {
      if (this.disposed || isAbortError(e)) return;
      this.patch({ older: 'error', olderError: describeError(e) });
    } finally {
      this.sessionSignal.removeEventListener('abort', onSession);
      if (this.olderCtrl === ctrl) this.olderCtrl = null;
    }
  }

  private estimateSpan(anchor: number): number {
    const fills = this.draft.fills;
    const minSpan = 60_000;
    const maxSpan = 90 * 24 * 3600_000;
    if (fills.length < 2) return maxSpan;
    const covered = Math.max(1, fills[0].time - anchor);
    const perMs = fills.length / covered;
    return Math.min(maxSpan, Math.max(minSpan, OLDER_TARGET_FILLS / perMs));
  }

  // ---------------------------------------------------------------- recovery

  /**
   * Backfill after continuity broke at `from`. One userFillsByTime page usually covers it;
   * if not, the newest 2000 fills tell us whether the two ranges meet. Otherwise we record
   * the hole rather than paging through thousands of fills. Errors retry with backoff.
   */
  private async recover(from: number): Promise<void> {
    this.cancelRecovery();
    this.pendingRecoveryFrom = from;
    const ctrl = new AbortController();
    this.recoveryCtrl = ctrl;
    const onSession = () => ctrl.abort();
    this.sessionSignal.addEventListener('abort', onSession, { once: true });
    this.patch({ sync: 'recovering', syncDetail: `Backfilling activity since ${formatDateTime(from)}` });
    devLog(`[sync] ${this.wallet.label}: backfilling from ${new Date(from).toISOString()}`);
    try {
      const page = await this.api.userFillsByTime(this.address, from, undefined, ctrl.signal);
      if (this.disposed || ctrl.signal.aborted) return;
      this.countBatch(page);
      this.applyFills(page.fills, 'recovery');
      this.bumpRaw(page);
      if (page.rawCount < FILLS_PAGE_LIMIT) {
        devLog(`[sync] ${this.wallet.label}: recovered with one page (${page.rawCount} raw fills)`);
        return this.recovered();
      }
      const latest = await this.api.userFills(this.address, ctrl.signal);
      if (this.disposed || ctrl.signal.aborted) return;
      this.countBatch(latest);
      this.applyFills(latest.fills, 'recovery');
      this.bumpRaw(latest);
      const pageNewest = page.newestRawTime ?? from;
      if (latest.rawCount < FILLS_PAGE_LIMIT || (latest.oldestRawTime ?? Infinity) <= pageNewest) {
        return this.recovered();
      }
      this.pendingRecoveryFrom = null;
      this.recoveryAttempt = 0;
      devLog(`[sync] ${this.wallet.label}: unrecoverable gap ${pageNewest}..${latest.oldestRawTime}`);
      this.addGap({
        from: pageNewest,
        to: latest.oldestRawTime,
        reason: 'More than 4,000 fills were missed; only the oldest and newest pages were backfilled.',
      });
      this.patch({ sync: 'gap', syncDetail: 'Some missed activity could not be recovered.', cachedAt: null });
    } catch (e) {
      if (this.disposed || isAbortError(e)) return;
      this.recoveryAttempt++;
      const msg = describeError(e);
      this.upsertErrorGap(from, msg);
      if (this.recoveryAttempt <= RECOVERY_MAX_ATTEMPTS && this.live) {
        const delay = backoffDelay(this.recoveryAttempt, { baseMs: 4000, maxMs: 120_000 });
        this.patch({ sync: 'error', syncDetail: `Backfill failed: ${msg} Retrying in ${Math.round(delay / 1000)}s.` });
        this.setTimer(() => {
          if (this.live && this.pendingRecoveryFrom !== null) void this.recover(this.pendingRecoveryFrom);
        }, delay);
      } else {
        this.patch({ sync: 'error', syncDetail: `Backfill failed: ${msg}` });
      }
    } finally {
      this.sessionSignal.removeEventListener('abort', onSession);
      if (this.recoveryCtrl === ctrl) this.recoveryCtrl = null;
    }
  }

  /** Manual retry from the UI. */
  retrySync(): void {
    if (this.disposed || !this.live || this.pendingRecoveryFrom === null) return;
    this.recoveryAttempt = 0;
    void this.recover(this.pendingRecoveryFrom);
  }

  private recovered(): void {
    this.pendingRecoveryFrom = null;
    this.recoveryAttempt = 0;
    const gaps = this.draft.gaps.filter((g) => !g.id.startsWith('err-'));
    this.patch({
      gaps,
      sync: gaps.length ? 'gap' : 'synced',
      syncDetail: gaps.length ? 'Some earlier activity could not be recovered.' : null,
      cachedAt: null,
    });
  }

  private cancelRecovery(): void {
    this.recoveryCtrl?.abort();
    this.recoveryCtrl = null;
    this.clearTimers();
  }

  private addGap(g: Omit<Gap, 'id'>): void {
    this.patch({ gaps: [...this.draft.gaps, { ...g, id: `gap-${++this.gapSeq}` }] });
  }

  private upsertErrorGap(from: number, reason: string): void {
    const others = this.draft.gaps.filter((g) => !g.id.startsWith('err-'));
    this.patch({ gaps: [...others, { id: `err-${from}`, from, to: null, reason: `Backfill failed: ${reason}` }] });
  }

  // ---------------------------------------------------------------- offline cache

  /**
   * Show the trades saved on this device until Hyperliquid catches up. Applies only before anything
   * arrived from the network, so a slow storage read can never overwrite fresh data.
   *  - Saved with history: treated as loaded history that broke continuity at `recoverFrom`; the
   *    first snapshot backfills from there (or records a gap), exactly like a reconnect.
   *  - Snapshot window only: a placeholder that the first snapshot (or history load) replaces.
   */
  async restoreFromCache(): Promise<boolean> {
    if (!this.cache || this.disposed) return false;
    const cached = await this.cache.load(this.address);
    return cached ? this.restore(cached) : false;
  }

  restore(cached: CachedWallet): boolean {
    const d = this.draft;
    if (this.disposed || d.snapshotSeen || d.history !== 'none' || d.fills.length > 0 || cached.fills.length === 0) return false;
    const withHistory = cached.hadHistory && cached.floorTime !== null && cached.recoverFrom !== null;
    for (const f of cached.fills) this.keys.add(f.key);
    this.newestRawTime = cached.recoverFrom ?? cached.fills[0].time;
    this.floorTime = cached.floorTime;
    this.lastFreshAt = cached.savedAt;
    this.provisional = !withHistory;
    this.suppressSave = true;
    if (withHistory) {
      this.pendingRecoveryFrom = cached.recoverFrom;
      this.patch({
        fills: cached.fills,
        history: 'loaded',
        hasMoreOlder: !cached.exhausted,
        older: cached.exhausted ? 'exhausted' : 'idle',
        gaps: cached.gaps.map((g) => ({ ...g, id: `gap-${++this.gapSeq}` })),
        cachedAt: cached.savedAt,
      });
    } else {
      this.patch({ fills: cached.fills, cachedAt: cached.savedAt });
    }
    this.suppressSave = false;
    this.publishNow();
    return true;
  }

  /** What to keep on the device: the newest fills plus enough metadata to resume syncing. */
  exportSnapshot(maxFills = CACHE_MAX_FILLS): CachedWallet {
    const all = this.draft.fills;
    const truncated = all.length > maxFills;
    const fills = truncated ? all.slice(0, maxFills) : all;
    // Dropping older fills moves the "complete from" floor above the last one kept (+1: a dropped
    // fill can share its timestamp).
    const floorTime = truncated ? fills[fills.length - 1].time + 1 : this.floorTime;
    const inSync = this.live && this.pendingRecoveryFrom === null;
    return {
      savedAt: inSync ? this.now() : (this.lastFreshAt ?? this.now()),
      fills,
      floorTime,
      recoverFrom: this.pendingRecoveryFrom ?? this.newestRawTime,
      hadHistory: this.draft.history === 'loaded' && floorTime !== null,
      exhausted: !truncated && this.draft.older === 'exhausted',
      gaps: this.draft.gaps
        .filter((g) => !g.id.startsWith('err-') && (floorTime === null || g.from >= floorTime))
        .map(({ from, to, reason }) => ({ from, to, reason })),
    };
  }

  /** Network is back: run REST work that was requested (or failed) while offline. */
  resumeDeferredWork(): void {
    if (this.disposed || !this.isOnline()) return;
    if (this.deferredHistory || this.draft.history === 'error') this.ensureHistory();
    if (this.deferredOlder || this.draft.older === 'error') void this.loadOlder();
  }

  private scheduleSave(): void {
    if (!this.cache || this.suppressSave || this.provisional || this.disposed) return;
    this.cache.schedule(this.address, this.snapshotForCache);
  }

  // ---------------------------------------------------------------- viewers & retention

  /** Screens register while mounted so we retain more data for them; returns the release fn. */
  addViewer(): () => void {
    this.viewers++;
    let released = false;
    return () => {
      if (released) return;
      released = true;
      this.viewers = Math.max(0, this.viewers - 1);
      this.trimIfNeeded();
    };
  }

  private retainLimit(): number {
    if (this.viewers > 0) return RETAIN_VIEWED;
    return this.draft.history === 'none' ? RETAIN_BACKGROUND_NO_HISTORY : RETAIN_BACKGROUND_WITH_HISTORY;
  }

  private trimIfNeeded(): void {
    const limit = this.retainLimit();
    const fills = this.draft.fills;
    if (fills.length <= limit * 1.2) return;
    const kept = fills.slice(0, limit);
    for (let i = limit; i < fills.length; i++) this.keys.delete(fills[i].key);
    const floor = kept[kept.length - 1].time;
    this.floorTime = floor;
    this.patch({
      fills: kept,
      hasMoreOlder: true,
      older: this.draft.older === 'loading' ? 'loading' : 'idle',
      gaps: this.draft.gaps.filter((g) => g.from >= floor),
    });
  }

  // ---------------------------------------------------------------- internals

  private applyFills(incoming: readonly Fill[], source: FillSource): void {
    if (incoming.length === 0) return;
    const { merged, added } = mergeFills(this.draft.fills, incoming, this.keys);
    if (added.length === 0) return;
    this.patch({ fills: merged });
    if (source !== 'older') this.sink(this.address, added, source);
    if (source === 'live' || source === 'snapshot' || source === 'recovery') this.trimIfNeeded();
  }

  private bumpRaw(batch: ParsedBatch): void {
    if (batch.rawCount > 0) this.anyRaw = true;
    if (batch.newestRawTime !== null && (this.newestRawTime === null || batch.newestRawTime > this.newestRawTime)) {
      this.newestRawTime = batch.newestRawTime;
    }
  }

  private countBatch(batch: ParsedBatch): void {
    if (batch.malformed || batch.outOfScope) {
      this.patch({ malformed: this.draft.malformed + batch.malformed, outOfScope: this.draft.outOfScope + batch.outOfScope });
    }
  }

  private resetFills(): void {
    this.keys.clear();
    this.newestRawTime = null;
    this.floorTime = null;
    this.patch({ fills: [] });
  }

  private updateEmptyReason(): void {
    let reason: WalletState['emptyReason'] = null;
    if (this.draft.fills.length === 0 && (this.draft.snapshotSeen || this.draft.history === 'loaded')) {
      reason = this.anyRaw ? 'no-perp-fills' : 'no-fills';
    }
    if (reason !== this.draft.emptyReason) this.patch({ emptyReason: reason });
  }

  private patch(p: Partial<WalletState>): void {
    if (this.disposed) return;
    this.draft = { ...this.draft, ...p };
    if (p.fills !== undefined || p.gaps !== undefined || p.history !== undefined) this.scheduleSave();
    if (this.notifyDelayMs === 0) {
      this.state.set(this.draft);
    } else if (!this.publishTimer) {
      this.publishTimer = setTimeout(() => {
        this.publishTimer = null;
        if (!this.disposed) this.state.set(this.draft);
      }, this.notifyDelayMs);
    }
  }

  /** Publish pending changes immediately: for one-off results someone is waiting for (history,
   *  older pages). Live updates stay coalesced, so bursts cost one render per window. */
  private publishNow(): void {
    if (this.disposed) return;
    if (this.publishTimer) {
      clearTimeout(this.publishTimer);
      this.publishTimer = null;
    }
    this.state.set(this.draft);
  }

  private setTimer(fn: () => void, ms: number): ReturnType<typeof setTimeout> {
    const t = setTimeout(() => {
      this.timers.delete(t);
      fn();
    }, ms);
    this.timers.add(t);
    return t;
  }

  private clearTimers(): void {
    this.timers.forEach((t) => {
      if (t !== this.waitTimer) clearTimeout(t);
    });
    const wait = this.waitTimer;
    this.timers.clear();
    if (wait) this.timers.add(wait);
  }

  private clearWait(): void {
    if (this.waitTimer) {
      clearTimeout(this.waitTimer);
      this.timers.delete(this.waitTimer);
      this.waitTimer = null;
    }
  }

  dispose(): void {
    this.disposed = true;
    this.recoveryCtrl?.abort();
    this.olderCtrl?.abort();
    this.timers.forEach((t) => clearTimeout(t));
    this.timers.clear();
    if (this.publishTimer) clearTimeout(this.publishTimer);
    this.publishTimer = null;
    this.state.clearListeners();
  }
}
