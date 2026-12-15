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

export type Breakpoint = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

/** xs < 480 ≤ sm < 768 ≤ md < 1024 ≤ lg < 1280 ≤ xl. */
export function breakpointFor(width: number): Breakpoint {
  return width >= 1280 ? 'xl' : width >= 1024 ? 'lg' : width >= 768 ? 'md' : width >= 480 ? 'sm' : 'xs';
}

export function useBreakpoint(): { bp: Breakpoint; width: number; atLeast: (b: Breakpoint) => boolean } {
  const { width } = useWindowDimensions();
  const bp = breakpointFor(width);
  const order: Breakpoint[] = ['xs', 'sm', 'md', 'lg', 'xl'];
  return { bp, width, atLeast: (b) => order.indexOf(bp) >= order.indexOf(b) };
}
