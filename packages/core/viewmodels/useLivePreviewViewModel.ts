import { useEffect, useMemo, useState } from 'react';
import { type ConnState, HlSocket } from '../data/remote/wsClient';
import { systemLifecycle } from '../data/sync/lifecycle';
import { WALLETS } from '../domain/config';
import { type Fill, parseFillBatch } from '../domain/fills';
import { useNow } from '../state/hooks';
import type { Tone } from './connectionStatus';
import { mergePreviewFills, presentPreviewRow, previewStatus, type PreviewRowView } from './presenters';

export interface LivePreviewViewModel {
  readonly rows: readonly PreviewRowView[];
  readonly status: { readonly tone: Tone; readonly label: string };
  readonly walletCount: number;
}

/**
 * Signed-out landing preview: the configured wallets' latest trades, streamed live before anyone
 * signs in. No session exists yet, so it opens a short-lived socket of its own. Subscription
 * snapshots cost no REST weight, and the socket closes when the page unmounts (on sign-in), so
 * it never competes with the session's own connection.
 */
export function useLivePreviewViewModel(): LivePreviewViewModel {
  const [fills, setFills] = useState<Readonly<Record<string, readonly Fill[]>>>({});
  const [conn, setConn] = useState<ConnState>('idle');
  const now = useNow();

  useEffect(() => {
    if (WALLETS.length === 0) return;
    let alive = true;
    const socket = new HlSocket(
      WALLETS.map((w) => w.address),
      {
        onFills(user, raw) {
          const batch = parseFillBatch(raw);
          if (!batch) return;
          const key = user.toLowerCase();
          setFills((prev) => ({ ...prev, [key]: mergePreviewFills(prev[key] ?? [], batch.fills) }));
        },
        onDisconnected() {},
      },
    );
    const unsubscribe = socket.status.subscribe(() => setConn(socket.status.get().state));
    const unsubLifecycle = systemLifecycle.subscribe({
      onBackground: () => socket.pause(),
      onForeground: () => socket.resume(),
      onConnectivity: (online) => socket.setOnline(online),
    });
    const fallbackStart = setTimeout(() => {
      if (alive) socket.start();
    }, 300);
    void (systemLifecycle.currentConnectivity?.() ?? Promise.resolve(null)).then((online) => {
      clearTimeout(fallbackStart);
      if (!alive) return;
      if (online === false) socket.setOnline(false);
      else socket.start();
    });
    return () => {
      alive = false;
      clearTimeout(fallbackStart);
      unsubLifecycle();
      unsubscribe();
      socket.stop();
    };
  }, []);

  const rows = useMemo(() => WALLETS.map((w) => presentPreviewRow(w, fills[w.address], now)), [fills, now]);
  return { rows, status: previewStatus(conn), walletCount: WALLETS.length };
}
