import { useEffect } from 'react';
import { type KV, asyncStorageKV, storageKeys } from '../data/local/storage';
import { Store } from '../shared/store';
import { useStore } from '../state/hooks';

/** Wake: the full product this monitor grew into, on the same live Hyperliquid data. */
export const NEW_UI_URL = 'https://wake-hyperliquid.vercel.app';

/** Same words on web, iOS and Android. */
export const NEW_UI_ANNOUNCEMENT = {
  badge: 'New',
  title: 'A new UI is here',
  body: 'This monitor grew into Wake, a full product on the same live Hyperliquid data.',
  features: [
    'Desk-wide PnL dashboard and a live trade tape',
    '240 top traders ranked, and any of them side by side',
    'Alerts on big trades or direction flips, per market',
    'Order books, funding and candles for every market',
  ],
  cta: 'Switch to new UI',
  dismiss: 'Not now',
} as const;

/** Wait for the first screen to settle so the card doesn't compete with it. */
export const SHOW_AFTER_MS = 1200;

const DISMISSED = 'dismissed';

export type AnnouncementPhase = 'pending' | 'visible' | 'dismissed';

/**
 * Shows the announcement until the user dismisses or follows it, then never again on this
 * device. A storage failure shows it rather than hiding it: an extra card is cheaper than a
 * silently missing one.
 */
export class AnnouncementController {
  readonly phase = new Store<AnnouncementPhase>('pending');
  /** Height the card takes at the bottom of the screen, so other banners can sit above it. */
  readonly inset = new Store(0);

  constructor(
    private readonly kv: KV,
    private readonly key: string = storageKeys.newUiAnnouncement,
  ) {}

  async load(): Promise<AnnouncementPhase> {
    let stored: string | null = null;
    try {
      stored = (await this.kv.getMany([this.key]))[this.key] ?? null;
    } catch {
      // Storage unavailable (private mode, quota): fall through and show it.
    }
    // A dismissal during the read wins over the read's result.
    if (this.phase.get() === 'pending') this.phase.set(stored === DISMISSED ? 'dismissed' : 'visible');
    return this.phase.get();
  }

  dismiss(): void {
    this.phase.set('dismissed');
    this.inset.set(0);
    this.kv.set(this.key, DISMISSED).catch(() => undefined);
  }

  setInset(px: number): void {
    this.inset.set(this.phase.get() === 'visible' ? Math.max(0, Math.round(px)) : 0);
  }
}

/** One per app: the card and the alert banner read the same instance. */
export const newUiAnnouncement = new AnnouncementController(asyncStorageKV);

export function useNewUiAnnouncementViewModel(controller: AnnouncementController = newUiAnnouncement) {
  const phase = useStore(controller.phase);
  useEffect(() => {
    if (controller.phase.get() !== 'pending') return;
    const id = setTimeout(() => void controller.load(), SHOW_AFTER_MS);
    return () => clearTimeout(id);
  }, [controller]);
  return {
    visible: phase === 'visible',
    content: NEW_UI_ANNOUNCEMENT,
    url: NEW_UI_URL,
    dismiss: () => controller.dismiss(),
    setInset: (px: number) => controller.setInset(px),
  };
}

/** Extra bottom offset for banners that share the bottom edge with the announcement. */
export function useAnnouncementInset(controller: AnnouncementController = newUiAnnouncement): number {
  return useStore(controller.inset);
}
