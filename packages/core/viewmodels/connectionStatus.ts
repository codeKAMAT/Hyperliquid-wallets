import type { SocketStatus, SubState } from '../data/remote/wsClient';
import type { WalletState } from '../data/repositories/walletRepository';
import type { SyncStatus } from '../data/sync/syncManager';
import { formatDateTime } from '../shared/format';

export type Tone = 'ok' | 'warn' | 'bad' | 'idle';
export interface StatusView {
  tone: Tone;
  label: string;
}
export interface BannerView {
  tone: Tone;
  text: string;
  /** The socket is waiting to reconnect: offer "Retry now". */
  canRetry: boolean;
}

export type Connectivity = Pick<SyncStatus, 'online' | 'paused' | 'offlineSince'>;

/**
 * Connection health for one wallet. Deliberately independent of when the last trade happened:
 * a quiet wallet on a healthy, subscribed socket is "Live" (heartbeats keep proving the link).
 */
export function walletStatus(
  sock: Pick<SocketStatus, 'state'>,
  sub: SubState | undefined,
  conn: Pick<Connectivity, 'online' | 'paused'>,
  w: Pick<WalletState, 'sync' | 'gaps'>,
): StatusView {
  if (conn.paused || sock.state === 'paused') return { tone: 'idle', label: 'Paused' };
  if (!conn.online || sock.state === 'offline') return { tone: 'bad', label: 'Offline' };
  switch (sock.state) {
    case 'waiting':
      return { tone: 'warn', label: 'Reconnecting' };
    case 'idle':
    case 'connecting':
      return { tone: 'warn', label: 'Connecting' };
    case 'stopped':
      return { tone: 'idle', label: 'Stopped' };
  }
  if (sub === 'error') return { tone: 'bad', label: 'Subscription error' };
  if (sub !== 'live') return { tone: 'warn', label: 'Subscribing' };
  if (w.sync === 'recovering') return { tone: 'warn', label: 'Live · backfilling' };
  if (w.sync === 'error') return { tone: 'bad', label: 'Live · backfill failed' };
  if (w.sync === 'gap' || w.gaps.length > 0) return { tone: 'warn', label: 'Live · gap in history' };
  return { tone: 'ok', label: 'Live' };
}

/** App-wide connection banner. Null when everything is normal. */
export function connectionBanner(s: SocketStatus, conn: Connectivity, now: number): BannerView | null {
  if (conn.paused || s.state === 'paused') {
    return { tone: 'idle', text: 'Paused while the app is in the background. Resumes and backfills on return.', canRetry: false };
  }
  if (!conn.online || s.state === 'offline') {
    const since = conn.offlineSince !== null ? ` since ${formatDateTime(conn.offlineSince, now)}` : '';
    return {
      tone: 'bad',
      text: `You're offline${since}. Showing trades saved on this device. They update automatically when you reconnect.`,
      canRetry: false,
    };
  }
  switch (s.state) {
    case 'open':
      return null;
    case 'waiting': {
      const secs = s.nextRetryAt ? Math.max(0, Math.ceil((s.nextRetryAt - now) / 1000)) : 0;
      return {
        tone: 'warn',
        text: `Disconnected${s.lastError ? ` (${s.lastError})` : ''}. Reconnecting in ${secs}s · attempt ${s.attempt}.`,
        canRetry: true,
      };
    }
    case 'idle':
    case 'connecting':
      return { tone: 'warn', text: 'Connecting to Hyperliquid…', canRetry: false };
    default:
      return null;
  }
}

/**
 * How current a wallet's list is, when that isn't "live": saved trades not yet reconciled with
 * Hyperliquid, or the last moment before the network dropped. Null when live.
 */
export function dataFreshness(cachedAt: number | null, conn: Pick<Connectivity, 'online' | 'offlineSince'>, now: number): string | null {
  if (cachedAt !== null) {
    return `Saved trades from ${formatDateTime(cachedAt, now)}${conn.online ? '. Updating…' : ''}`;
  }
  if (!conn.online && conn.offlineSince !== null) return `Up to date as of ${formatDateTime(conn.offlineSince, now)}`;
  return null;
}
