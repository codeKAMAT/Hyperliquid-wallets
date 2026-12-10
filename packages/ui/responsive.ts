import { Platform, useWindowDimensions } from 'react-native';

/** Windows at least this wide get the desktop layout in the web app. */
export const DESKTOP_MIN_WIDTH = 1024;

export type LayoutMode = 'desktop' | 'mobile';

/**
 * "desktop" only for the web app in a wide window. Phones and narrow windows (including the
 * installed PWA on a phone) get exactly the mobile app's screens, and native is always mobile.
 */
export function useLayoutMode(): LayoutMode {
  const { width } = useWindowDimensions();
  return Platform.OS === 'web' && width >= DESKTOP_MIN_WIDTH ? 'desktop' : 'mobile';
}
