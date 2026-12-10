import { useCallback } from 'react';
import { shallowEqual, useSecondTicker, useStore, useStoreSelector } from '../state/hooks';
import { useSession } from '../state/SessionProvider';
import { BannerView, Connectivity, connectionBanner } from './connectionStatus';

const selectConnectivity = (s: Connectivity): Connectivity => ({ online: s.online, paused: s.paused, offlineSince: s.offlineSince });

/** Network + app-lifecycle state for presenters (online, paused, offline since). */
export function useConnectivity(): Connectivity {
  const session = useSession();
  return useStoreSelector(session.sync.status, selectConnectivity, shallowEqual);
}

export interface ConnectionViewModel {
  readonly banner: BannerView | null;
  readonly retryNow: () => void;
}

/** App-wide connection banner (offline, background pause, reconnect countdown). */
export function useConnectionViewModel(): ConnectionViewModel {
  const session = useSession();
  const sock = useStore(session.socket.status);
  const conn = useConnectivity();
  const now = useSecondTicker(sock.state === 'waiting');
  const retryNow = useCallback(() => session.socket.retryNow(), [session]);
  return { banner: connectionBanner(sock, conn, now), retryNow };
}
