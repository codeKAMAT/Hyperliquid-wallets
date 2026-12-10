import { Platform } from 'react-native';
import { globalLimiter } from '../data/remote/rateLimiter';
import { CONFIG_WARNINGS } from '../domain/config';
import { filterPerfLog, perfLog, webFirstContentfulPaint } from '../shared/perf';
import { useSecondTicker, useStore } from '../state/hooks';
import { useAuth, useSession } from '../state/SessionProvider';
import { useConnectivity } from './useConnectionViewModel';

const ms = (a: number | null, b: number | null) => (a !== null && b !== null ? `${Math.round(b - a)} ms` : '—');

export interface AccountViewModel {
  readonly profileName: string;
  readonly signOut: () => void;
  readonly resetSession: () => void;
  readonly diagnostics: readonly string[];
  readonly configWarnings: readonly string[];
  readonly openTimings: readonly { readonly id: number; readonly title: string; readonly firstRow: string; readonly history: string }[];
  readonly filterTimings: readonly { readonly id: number; readonly text: string }[];
}

export function useAccountViewModel(): AccountViewModel {
  const session = useSession();
  const { signOut } = useAuth();
  const sock = useStore(session.socket.status);
  const conn = useConnectivity();
  const perf = useStore(perfLog);
  const filterPerf = useStore(filterPerfLog);
  const nowSec = useSecondTicker(true);
  const lastMessageAt = session.socket.getLastMessageAt();
  const fcp = Platform.OS === 'web' ? webFirstContentfulPaint() : null;

  const diagnostics = [
    `Network: ${conn.online ? 'online' : 'offline'}${conn.paused ? ' · app in background' : ''}`,
    `WebSocket: ${sock.state}${sock.attempt ? ` · attempt ${sock.attempt}` : ''}${sock.lastError ? ` · last error: ${sock.lastError}` : ''}`,
    `Last server message: ${lastMessageAt ? `${Math.max(0, Math.round((nowSec - lastMessageAt) / 1000))}s ago` : '—'}`,
    `REST weight used (last 60s, client estimate): ${globalLimiter.used()} / 1200`,
    'Offline cache: newest 500 trades per wallet, saved on this device for this profile',
    ...(fcp !== null ? [`First Contentful Paint (this page load): ${Math.round(fcp)} ms`] : []),
  ];

  return {
    profileName: session.profile.name,
    signOut: () => signOut('signout'),
    resetSession: () => signOut('reset'),
    diagnostics,
    configWarnings: CONFIG_WARNINGS,
    openTimings: perf.map((r) => ({
      id: r.id,
      title: `${r.label} (${r.trigger})`,
      firstRow: `open→first row: ${ms(r.openedAt, r.firstRowAt)} ${r.firstRowSource ? `(from ${r.firstRowSource})` : ''}`,
      history:
        `history: API wait ${ms(r.historyRequestAt, r.historyReceivedAt)} · validate ${ms(r.historyReceivedAt, r.historyResponseAt)} · render ` +
        `${ms(r.historyResponseAt, r.historyPaintedAt)}${r.historyCount !== null ? ` · ${r.historyCount} fills` : ''}`,
    })),
    filterTimings: filterPerf.map((r) => ({
      id: r.id,
      text: `${r.label} ${r.filter}: painted ${Math.round(r.paintedMs)} ms (commit ${Math.round(r.commitMs)} ms) · ${r.shown} of ${r.total}`,
    })),
  };
}
