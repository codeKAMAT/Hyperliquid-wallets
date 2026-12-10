import { WALLETS, WalletConfig } from '../domain/config';
import { SideFilter, parseFillBatch } from '../domain/fills';
import { Store } from '../shared/store';
import { AlertRepository, AlertItem } from './repositories/alertRepository';
import { InfoApi, InfoClient } from './remote/hyperliquidApi';
import { LifecycleSource, systemLifecycle } from './sync/lifecycle';
import type { Profile } from './profiles';
import { KV, asyncStorageKV } from './local/storage';
import { FillCache } from './local/fillCache';
import { SyncManager } from './sync/syncManager';
import { WalletRepository } from './repositories/walletRepository';
import { HlSocket, SocketFactory } from './remote/wsClient';

export interface FeedFilters {
  coin: string;
  side: SideFilter;
}

export interface SessionDeps {
  api?: InfoApi;
  kv?: KV;
  socketFactory?: SocketFactory;
  lifecycle?: LifecycleSource;
  notifyDelayMs?: number;
  /** Override the offline cache's write-behind delay (tests). */
  cacheWriteDelayMs?: number;
  restoreTimeoutMs?: number;
}

let sessionSeq = 0;

/**
 * Composition root for one signed-in profile. Wires the data layer:
 *   remote (REST client, WebSocket) + local (fill cache, KV) -> repositories (wallets, alerts)
 *   -> SyncManager (lifecycle, connectivity, offline-first start)
 * and holds per-session UI state (toast, per-wallet filters). dispose() stops every
 * subscription, timer and request; anything that resolves afterwards sees `alive === false`
 * or an aborted signal and is dropped.
 */
export class Session {
  readonly id = ++sessionSeq;
  readonly abort = new AbortController();
  readonly repositories = new Map<string, WalletRepository>();
  readonly socket: HlSocket;
  readonly alerts: AlertRepository;
  readonly cache: FillCache;
  readonly sync: SyncManager;
  readonly toast = new Store<AlertItem | null>(null);
  /** Per-wallet feed filters survive navigation within the session and background/resume. */
  readonly filters = new Map<string, FeedFilters>();
  private disposed = false;

  constructor(
    readonly profile: Profile,
    readonly wallets: readonly WalletConfig[] = WALLETS,
    deps: SessionDeps = {},
  ) {
    const api = deps.api ?? new InfoClient();
    const kv = deps.kv ?? asyncStorageKV;
    const lifecycle: LifecycleSource = deps.lifecycle ?? systemLifecycle;
    this.cache = new FillCache(kv, profile.id, undefined, deps.cacheWriteDelayMs);
    this.alerts = new AlertRepository(profile.id, wallets, kv, () => lifecycle.isForeground(), (item) => {
      if (!this.disposed) this.toast.set(item);
    });
    for (const w of wallets) {
      this.repositories.set(
        w.address,
        new WalletRepository(w, api, (address, fills, source) => this.alerts.process(address, fills, source), this.abort.signal, {
          notifyDelayMs: deps.notifyDelayMs,
          cache: this.cache,
          isOnline: () => this.sync.isOnline(),
        }),
      );
    }
    this.socket = new HlSocket(
      wallets.map((w) => w.address),
      {
        onFills: (user, raw, isSnapshot) => {
          if (this.disposed) return;
          const store = this.repositories.get(user);
          const batch = parseFillBatch(raw);
          if (!store || !batch) return;
          if (isSnapshot) store.onSnapshot(batch);
          else store.onLive(batch);
        },
        onDisconnected: () => {
          if (this.disposed) return;
          this.repositories.forEach((s) => s.onDisconnected());
        },
      },
      deps.socketFactory,
    );
    this.sync = new SyncManager(
      lifecycle,
      {
        socket: this.socket,
        repositories: [...this.repositories.values()],
        persistence: [this.alerts, this.cache],
        // Load checkpoints before any fill can arrive, so nothing is misclassified as new.
        beforeConnect: () => this.alerts.load(),
      },
      { restoreTimeoutMs: deps.restoreTimeoutMs },
    );
  }

  get alive(): boolean {
    return !this.disposed;
  }

  /** Offline-first start: saved trades and alert state load from the device, then the socket connects. */
  start(): Promise<void> {
    return this.sync.start();
  }

  repository(address: string): WalletRepository | undefined {
    return this.repositories.get(address);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.abort.abort();
    void this.sync.stop(); // flushes the fill cache and alert state
    this.socket.stop();
    this.repositories.forEach((s) => s.dispose());
    this.toast.clearListeners();
    void this.alerts.dispose();
  }
}
