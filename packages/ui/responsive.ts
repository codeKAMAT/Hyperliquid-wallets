import React, { createContext, useContext } from 'react';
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

const ORDER: Breakpoint[] = ['xs', 'sm', 'md', 'lg', 'xl'];

/** xs < 480 ≤ sm < 768 ≤ md < 1024 ≤ lg < 1280 ≤ xl. */
export function breakpointFor(width: number): Breakpoint {
  return width >= 1280 ? 'xl' : width >= 1024 ? 'lg' : width >= 768 ? 'md' : width >= 480 ? 'sm' : 'xs';
}

const ContentWidthContext = createContext<number | null>(null);

/**
 * Subtracts fixed chrome width (like an open sidebar) synchronously for nested grids, splits,
 * tables and forms so pane layouts match actual remaining space on the very first frame.
 */
export function ContentWidthSubtract({ subtract, children }: { subtract: number; children: React.ReactNode }) {
  const parent = useContext(ContentWidthContext);
  const { width: winWidth } = useWindowDimensions();
  const base = parent ?? winWidth;
  const effective = Math.max(240, base - subtract);
  return React.createElement(ContentWidthContext.Provider, { value: effective }, children);
}

/** Breakpoint from the full window (use for outer chrome frames: AppShell, SiteLayout, Settings nav). */
export function useWindowBreakpoint(): { bp: Breakpoint; width: number; atLeast: (b: Breakpoint) => boolean } {
  const { width } = useWindowDimensions();
  const bp = breakpointFor(width);
  return { bp, width, atLeast: (b) => ORDER.indexOf(bp) >= ORDER.indexOf(b) };
}

/** Breakpoint for content (accounts for any surrounding sidebar via ContentWidthSubtract). */
export function useBreakpoint(): { bp: Breakpoint; width: number; atLeast: (b: Breakpoint) => boolean } {
  const { width: winWidth } = useWindowDimensions();
  const scoped = useContext(ContentWidthContext);
  const width = scoped ?? winWidth;
  const bp = breakpointFor(width);
  return { bp, width, atLeast: (b) => ORDER.indexOf(bp) >= ORDER.indexOf(b) };
}
