import { backoffDelay } from '../../shared/backoff';
import { Store } from '../../shared/store';

export const WS_URL = 'wss://api.hyperliquid.xyz/ws';

/**
 * Connection lifecycle:
 *   idle -> connecting -> open -> (socket drops) -> waiting (backoff) -> connecting ...
 *   any -> paused   (app backgrounded; resumes on foreground)
 *   any -> offline  (OS reports no network; reconnects immediately when it returns)
 *   any -> stopped  (session ended; terminal)
 */
export type ConnState = 'idle' | 'connecting' | 'open' | 'waiting' | 'paused' | 'offline' | 'stopped';
export type SubState = 'pending' | 'live' | 'error';

export interface SocketStatus {
  readonly state: ConnState;
  /** Consecutive failed attempts; drives backoff. Reset after a connection stays healthy. */
  readonly attempt: number;
  readonly nextRetryAt: number | null;
  readonly lastError: string | null;
  readonly subs: Readonly<Record<string, SubState>>;
  readonly connectedAt: number | null;
}

export interface SocketHandlers {
  /** A userFills message. `fills` is the raw array; validation happens downstream. */
  onFills(user: string, fills: unknown[], isSnapshot: boolean): void;
  /** The socket dropped (or was paused) - subscriptions must be re-established and gaps recovered. */
  onDisconnected(): void;
}

type SocketLike = Pick<WebSocket, 'send' | 'close' | 'readyState'> & {
  onopen: ((ev: unknown) => void) | null;
  onclose: ((ev: { code?: number; reason?: string }) => void) | null;
  onerror: ((ev: unknown) => void) | null;
  onmessage: ((ev: { data: unknown }) => void) | null;
};

export type SocketFactory = (url: string) => SocketLike;

const PING_INTERVAL_MS = 30_000; // server drops connections idle for 60s
const STALE_AFTER_MS = 50_000; // no message (not even a pong) for this long => assume half-open socket
const STABLE_AFTER_MS = 20_000; // only reset backoff once a connection has proven itself
const CONNECT_TIMEOUT_MS = 15_000;

/**
 * One shared WebSocket for all monitored wallets (Hyperliquid allows 10 unique users across
 * user subscriptions per IP; we monitor at most 5). Owns reconnection, heartbeats and
 * per-user subscription state. Late events from a replaced socket are ignored by checking
 * the socket generation.
 */
export class HlSocket {
  readonly status: Store<SocketStatus>;
  private socket: SocketLike | null = null;
  private generation = 0;
  private lastMessageAt = 0;
  private messagesReceived = 0;
  private lastPingSentAt: number | null = null;
  private lastRttMs: number | null = null;
  private timers = new Set<ReturnType<typeof setTimeout>>();
  private pingTimer: ReturnType<typeof setInterval> | null = null;

  constructor(
    private readonly users: readonly string[],
    private readonly handlers: SocketHandlers,
    private readonly factory: SocketFactory = (url) => new WebSocket(url) as unknown as SocketLike,
    private readonly url = WS_URL,
  ) {
    this.status = new Store<SocketStatus>({
      state: 'idle',
      attempt: 0,
      nextRetryAt: null,
      lastError: null,
      subs: Object.fromEntries(users.map((u) => [u, 'pending' as SubState])),
      connectedAt: null,
    });
  }

  getLastMessageAt(): number {
    return this.lastMessageAt;
  }

  telemetry(): { readonly messagesReceived: number; readonly lastMessageAt: number; readonly rttMs: number | null } {
    return {
      messagesReceived: this.messagesReceived,
      lastMessageAt: this.lastMessageAt,
      rttMs: this.lastRttMs,
    };
  }

  start(): void {
    if (this.status.get().state === 'idle') this.connect();
  }

  /** App went to background: drop the socket and all timers. */
  pause(): void {
    const s = this.status.get().state;
    if (s === 'stopped' || s === 'paused') return;
    this.teardownSocket();
    this.patch({ state: 'paused', nextRetryAt: null });
  }

  resume(): void {
    if (this.status.get().state !== 'paused') return;
    this.patch({ state: 'idle', attempt: 0 });
    this.connect();
  }

  setOnline(online: boolean): void {
    const s = this.status.get().state;
    if (s === 'stopped') return;
    if (!online && s !== 'offline' && s !== 'paused') {
      this.teardownSocket();
      this.patch({ state: 'offline', nextRetryAt: null });
    } else if (online && s === 'offline') {
      this.patch({ state: 'idle', attempt: 0 });
      this.connect();
    }
  }

  /** Session ended: terminal. */
  stop(): void {
    if (this.status.get().state === 'stopped') return;
    this.teardownSocket(false);
    this.patch({ state: 'stopped', nextRetryAt: null });
    this.status.clearListeners();
  }

  /** Manual "retry now" from the UI. */
  retryNow(): void {
    if (this.status.get().state === 'waiting') {
      this.clearTimers();
      this.connect();
    }
  }

  private patch(p: Partial<SocketStatus>): void {
    this.status.set({ ...this.status.get(), ...p });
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
    this.timers.forEach((t) => clearTimeout(t));
    this.timers.clear();
    if (this.pingTimer) clearInterval(this.pingTimer);
    this.pingTimer = null;
  }

  private connect(): void {
    const st = this.status.get().state;
    if (st === 'stopped' || st === 'paused' || st === 'offline') return;
    this.clearTimers();
    const gen = ++this.generation;
    let socket: SocketLike;
    try {
      socket = this.factory(this.url);
    } catch (e) {
      this.scheduleReconnect(e instanceof Error ? e.message : 'Could not open WebSocket');
      return;
    }
    this.socket = socket;
    this.patch({ state: 'connecting', nextRetryAt: null });
    const connectTimeout = this.setTimer(() => {
      if (gen === this.generation) this.handleDrop(gen, 'Connection timed out');
    }, CONNECT_TIMEOUT_MS);

    socket.onopen = () => {
      if (gen !== this.generation) return;
      clearTimeout(connectTimeout);
      this.timers.delete(connectTimeout);
      this.lastMessageAt = Date.now();
      this.patch({
        state: 'open',
        connectedAt: Date.now(),
        lastError: null,
        subs: Object.fromEntries(this.users.map((u) => [u, 'pending' as SubState])),
      });
      for (const user of this.users) {
        this.send({ method: 'subscribe', subscription: { type: 'userFills', user, aggregateByTime: false } });
      }
      this.pingTimer = setInterval(() => this.heartbeat(gen), PING_INTERVAL_MS);
      this.setTimer(() => {
        if (gen === this.generation && this.status.get().state === 'open') this.patch({ attempt: 0 });
      }, STABLE_AFTER_MS);
    };
    socket.onmessage = (ev) => {
      if (gen !== this.generation) return;
      this.lastMessageAt = Date.now();
      this.messagesReceived++;
      this.handleMessage(ev.data);
    };
    socket.onerror = () => {
      // onclose follows; nothing to do here (error events carry no useful detail in browsers).
    };
    socket.onclose = (ev) => {
      if (gen !== this.generation) return;
      this.handleDrop(gen, ev?.code ? `Socket closed (code ${ev.code})` : 'Socket closed');
    };
  }

  private heartbeat(gen: number): void {
    if (gen !== this.generation) return;
    if (Date.now() - this.lastMessageAt > STALE_AFTER_MS) {
      this.handleDrop(gen, 'No heartbeat from server');
      return;
    }
    this.lastPingSentAt = Date.now();
    this.send({ method: 'ping' });
  }

  private send(msg: unknown): void {
    try {
      if (this.socket && this.socket.readyState === 1) this.socket.send(JSON.stringify(msg));
    } catch {
      // A failed send surfaces as a close event.
    }
  }

  private handleMessage(data: unknown): void {
    if (typeof data !== 'string' || data.length > 10_000_000) return;
    let msg: unknown;
    try {
      msg = JSON.parse(data);
    } catch {
      return; // ignore malformed frames
    }
    if (typeof msg !== 'object' || msg === null) return;
    const { channel, data: payload } = msg as { channel?: unknown; data?: unknown };
    if (channel === 'userFills') {
      if (typeof payload !== 'object' || payload === null) return;
      const { user, fills, isSnapshot } = payload as { user?: unknown; fills?: unknown; isSnapshot?: unknown };
      if (typeof user !== 'string' || !Array.isArray(fills)) return;
      const key = user.toLowerCase();
      if (!this.users.includes(key)) return;
      if (isSnapshot === true) {
        const subs = this.status.get().subs;
        if (subs[key] !== 'live') this.patch({ subs: { ...subs, [key]: 'live' } });
      }
      this.handlers.onFills(key, fills, isSnapshot === true);
    } else if (channel === 'error') {
      const text = typeof payload === 'string' ? payload.slice(0, 200) : 'Unknown subscription error';
      if (text.startsWith('Already subscribed')) return;
      const subs = { ...this.status.get().subs };
      for (const u of this.users) if (text.toLowerCase().includes(u) && subs[u] !== 'live') subs[u] = 'error';
      this.patch({ lastError: text, subs });
    } else if (channel === 'pong' && this.lastPingSentAt !== null) {
      this.lastRttMs = Math.max(0, Date.now() - this.lastPingSentAt);
      this.lastPingSentAt = null;
    }
    // 'subscriptionResponse' and 'pong' only refresh lastMessageAt.
  }

  private handleDrop(gen: number, reason: string): void {
    if (gen !== this.generation) return;
    this.teardownSocket();
    this.scheduleReconnect(reason);
  }

  private scheduleReconnect(reason: string): void {
    const st = this.status.get();
    if (st.state === 'stopped' || st.state === 'paused' || st.state === 'offline') return;
    const delay = backoffDelay(st.attempt);
    this.patch({ state: 'waiting', attempt: st.attempt + 1, nextRetryAt: Date.now() + delay, lastError: reason });
    this.setTimer(() => this.connect(), delay);
  }

  private teardownSocket(notify = true): void {
    this.generation++;
    this.clearTimers();
    const s = this.socket;
    this.socket = null;
    if (s) {
      s.onopen = s.onmessage = s.onerror = s.onclose = null;
      try {
        s.close(1000, 'client closing');
      } catch {
        // already closed
      }
    }
    const subs = this.status.get().subs;
    this.patch({
      connectedAt: null,
      subs: Object.fromEntries(Object.keys(subs).map((u) => [u, 'pending' as SubState])),
    });
    if (notify) this.handlers.onDisconnected();
  }
}
