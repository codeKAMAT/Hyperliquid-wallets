import { devLog } from '../../shared/log';
import { Store } from '../../shared/store';
import type { LifecycleSource } from './lifecycle';

export interface SyncStatus {
  /** Last definite answer from the OS; assumed true until told otherwise. */
  readonly online: boolean;
  /** App is in the background: the socket is closed on purpose. */
  readonly paused: boolean;
  /** Wall-clock time connectivity was lost (null while online). */
  readonly offlineSince: number | null;
  /** Saved trades are still being read from the device. */
  readonly restoring: boolean;
}

/** The parts of the data layer the sync manager coordinates. */
export interface SyncTargets {
  readonly socket: {
    start(): void;
    pause(): void;
    resume(): void;
    setOnline(online: boolean): void;
  };
  readonly repositories: Iterable<{
    restoreFromCache(): Promise<boolean>;
    resumeDeferredWork(): void;
  }>;
  /** Write-behind stores to flush when the app may be killed (background, sign-out). */
  readonly persistence: readonly { flush(): Promise<void> }[];
  /** Must finish before the socket starts (alert checkpoints). */
  readonly beforeConnect?: () => Promise<void>;
}

export interface SyncManagerOptions {
  /** Don't hold the live connection back for slow storage. */
  restoreTimeoutMs?: number;
  now?: () => number;
}

const RESTORE_TIMEOUT_MS = 1500;

/**
 * Coordinates local and remote data across app lifecycle and connectivity changes:
 *  - start: restore saved trades (offline-first: the UI has data before the network answers),
 *    then connect;
 *  - offline: close the socket, keep showing what's on the device, defer REST work;
 *  - online: reconnect; each wallet backfills from where its data broke off (see
 *    WalletRepository), and deferred requests run;
 *  - background: close the socket and flush everything to storage (the OS may kill the app);
 *    foreground: reconnect and backfill.
 */
export class SyncManager {
  readonly status: Store<SyncStatus>;
  private unsubscribe: (() => void) | null = null;
  private stopped = false;
  private readonly restoreTimeoutMs: number;
  private readonly now: () => number;

  constructor(
    private readonly lifecycle: LifecycleSource,
    private readonly targets: SyncTargets,
    opts: SyncManagerOptions = {},
  ) {
    this.restoreTimeoutMs = opts.restoreTimeoutMs ?? RESTORE_TIMEOUT_MS;
    this.now = opts.now ?? Date.now;
    this.status = new Store<SyncStatus>({ online: true, paused: false, offlineSince: null, restoring: false });
  }

  isOnline(): boolean {
    return this.status.get().online;
  }

  async start(): Promise<void> {
    if (this.stopped || this.unsubscribe) return;
    this.patch({ restoring: true });
    const [, , online] = await Promise.all([this.targets.beforeConnect?.(), this.restore(), this.initialConnectivity()]);
    if (this.stopped) return;
    this.patch({ restoring: false });
    // Already offline at launch: show saved data and don't attempt a connection.
    if (online === false) this.onConnectivity(false);
    this.unsubscribe = this.lifecycle.subscribe({
      onBackground: () => this.onBackground(),
      onForeground: () => this.onForeground(),
      onConnectivity: (online) => this.onConnectivity(online),
    });
    this.targets.socket.start();
  }

  /** Flush pending writes; the caller tears down the socket and repositories. */
  async stop(): Promise<void> {
    if (this.stopped) return;
    this.stopped = true;
    this.unsubscribe?.();
    this.unsubscribe = null;
    await this.flush();
    this.status.clearListeners();
  }

  private async initialConnectivity(): Promise<boolean | null> {
    if (!this.lifecycle.currentConnectivity) return null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), this.restoreTimeoutMs);
    });
    try {
      return await Promise.race([this.lifecycle.currentConnectivity().catch(() => null), timeout]);
    } finally {
      clearTimeout(timer);
    }
  }

  private async restore(): Promise<void> {
    const work = Promise.all([...this.targets.repositories].map((r) => r.restoreFromCache().catch(() => false)));
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<'timeout'>((resolve) => {
      timer = setTimeout(() => resolve('timeout'), this.restoreTimeoutMs);
    });
    const result = await Promise.race([work, timeout]);
    clearTimeout(timer);
    if (result === 'timeout') devLog('[sync] saved trades still loading; connecting anyway');
    else devLog(`[sync] restored saved trades for ${result.filter(Boolean).length} wallet(s)`);
  }

  private onBackground(): void {
    if (this.stopped) return;
    devLog('[sync] background: socket paused, saving to device');
    this.patch({ paused: true });
    this.targets.socket.pause();
    void this.flush();
  }

  private onForeground(): void {
    if (this.stopped) return;
    devLog('[sync] foreground: reconnecting; wallets will backfill');
    this.patch({ paused: false });
    this.targets.socket.resume();
    // Connectivity may have changed while suspended without the socket hearing about it.
    if (!this.status.get().online) this.targets.socket.setOnline(false);
  }

  private onConnectivity(online: boolean): void {
    if (this.stopped || online === this.status.get().online) return;
    devLog(`[sync] network ${online ? 'online: reconnecting and running deferred work' : 'offline: showing saved data'}`);
    this.patch({ online, offlineSince: online ? null : this.now() });
    this.targets.socket.setOnline(online);
    if (online) for (const r of this.targets.repositories) r.resumeDeferredWork();
    else void this.flush();
  }

  private async flush(): Promise<void> {
    await Promise.all(this.targets.persistence.map((p) => p.flush().catch(() => undefined)));
  }

  private patch(p: Partial<SyncStatus>): void {
    this.status.set({ ...this.status.get(), ...p });
  }
}
