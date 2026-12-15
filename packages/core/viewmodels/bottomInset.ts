import { Store } from '../shared/store';
import { useStore } from '../state/hooks';

/**
 * Bottom space taken by a card pinned to the bottom edge (the new-UI announcement), so other
 * bottom-anchored banners sit above it instead of underneath. Its own module so the alert
 * banner can read it without bundling the announcement.
 */
export const bottomInset = new Store(0);

export function useBottomInset(): number {
  return useStore(bottomInset);
}
