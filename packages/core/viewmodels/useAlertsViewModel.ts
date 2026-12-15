import { usePathname, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo } from 'react';
import { unreadCount } from '../data/repositories/alertRepository';
import { usePaths } from '../navigation/paths';
import { trimCents } from '../shared/format';
import { useNow, useStore } from '../state/hooks';
import { useSession } from '../state/SessionProvider';
import { AlertRowView, alertHeadline, presentAlertRow } from './presenters';

export interface AlertsInboxViewModel {
  readonly title: string;
  readonly unread: number;
  readonly rows: readonly AlertRowView[];
  readonly profileName: string;
  readonly open: (row: AlertRowView) => void;
  readonly markAllRead: () => void;
  readonly clear: () => void;
}

export function useAlertsInboxViewModel(): AlertsInboxViewModel {
  const session = useSession();
  const router = useRouter();
  const paths = usePaths();
  const state = useStore(session.alerts.state);
  const now = useNow();
  const unread = unreadCount(state);
  const rows = useMemo(() => state.inbox.map((a) => presentAlertRow(a, now)), [state.inbox, now]);
  const open = useCallback(
    (row: AlertRowView) => {
      session.alerts.markRead(row.id);
      router.push(paths.wallet(row.address));
    },
    [paths, router, session],
  );
  return {
    title: unread > 0 ? `Alerts (${unread} unread)` : 'Alerts',
    unread,
    rows,
    profileName: session.profile.name,
    open,
    markAllRead: useCallback(() => session.alerts.markAllRead(), [session]),
    clear: useCallback(() => session.alerts.clearInbox(), [session]),
  };
}

const TOAST_VISIBLE_MS = 6000;

export interface AlertToastViewModel {
  readonly toast: { readonly title: string; readonly body: string; readonly accessibilityLabel: string } | null;
  readonly open: () => void;
  readonly dismiss: () => void;
}

/** The newest alert as an in-app banner; auto-hides after a few seconds. */
export function useAlertToastViewModel(): AlertToastViewModel {
  const paths = usePaths();
  const session = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const item = useStore(session.toast);

  useEffect(() => {
    if (!item) return;
    const t = setTimeout(() => session.toast.set(null), TOAST_VISIBLE_MS);
    return () => clearTimeout(t);
  }, [item, session]);

  const dismiss = useCallback(() => session.toast.set(null), [session]);
  const open = useCallback(() => {
    if (!item) return;
    session.toast.set(null);
    session.alerts.markRead(item.id);
    // Already looking at this wallet: just close the banner instead of stacking a second copy.
    if (pathname !== paths.wallet(item.address)) router.push(paths.wallet(item.address));
  }, [item, pathname, paths, router, session]);

  if (!item) return { toast: null, open, dismiss };
  const title = alertHeadline(item);
  return {
    toast: {
      title,
      body: `Matched your alert: ≥ ${trimCents(item.thresholdText)}`,
      accessibilityLabel: `Alert: ${title}. View wallet`,
    },
    open,
    dismiss,
  };
}
