import { StyleSheet } from 'react-native';
import type { Tone } from '@wallet-monitor/core/viewmodels/connectionStatus';

/**
 * Design tokens, taken from Mochatrade's public design system (mochatrade.com): warm near-black
 * surfaces in dark mode, warm paper in light mode, "mocha" as the one brand colour, and green /
 * orange for buy / sell. Colour carries data: in lists only buy and sell are saturated, mocha
 * marks the primary action and alerts, and gold is reserved for "needs attention".
 *
 * Both schemes have the same keys, so every screen styles itself from `useTheme()` and works in
 * either. Text colours meet WCAG AA on their surfaces; `faint` is for decoration only.
 */
export type Scheme = 'light' | 'dark';

const dark = {
  bg: '#0b0908',
  surface: '#171310',
  board: '#1b1512',
  raised: '#2a241f',
  border: '#3a342f',
  line: '#f1f0ef14',
  fg: '#f1f0ef',
  fg2: '#c6c5c2',
  muted: '#8b8a87',
  faint: '#6c6b68',
  mocha: '#c4552d',
  onMocha: '#ffffff',
  accentText: '#f2a283',
  accentTint: '#c4552d2e',
  up: '#3d9a55',
  upText: '#52b06c',
  upTint: '#3d9a5526',
  down: '#d9603a',
  downText: '#ec7650',
  downTint: '#d9603a26',
  gold: '#d4a24c',
  goldTint: '#d4a24c1f',
  shadow: '#000000',
};

export type Palette = typeof dark;

/** The translucent buy/sell tint behind side tags and arrival/change highlights. */
export function sideTint(palette: Palette, side: 'B' | 'A'): string {
  return side === 'B' ? palette.upTint : palette.downTint;
}

const light: Palette = {
  bg: '#f7f5f1',
  surface: '#ffffff',
  board: '#efebe5',
  raised: '#e5dfd7',
  border: '#ddd5cb',
  line: '#2a1d171a',
  fg: '#1d1916',
  fg2: '#4a433d',
  muted: '#6b645d',
  faint: '#a49b92',
  mocha: '#c4552d',
  onMocha: '#ffffff',
  accentText: '#a8431f',
  accentTint: '#c4552d1a',
  up: '#3d9a55',
  upText: '#257a40',
  upTint: '#2e804917',
  down: '#d9603a',
  downText: '#b4441d',
  downTint: '#c4552d17',
  gold: '#c48a2a',
  goldTint: '#c48a2a1f',
  shadow: '#2a1d17',
};

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 };
export const radius = { sm: 6, md: 10, lg: 12, xl: 20, pill: 999 };

/** Font families (loaded in the root layout; see ui/fonts.ts). Weights select the face. */
export const font = { sans: 'Geist', mono: 'GeistMono', serif: 'SourceSerif4' } as const;

function build(scheme: Scheme, p: Palette) {
  const tone: Record<Tone, { bg: string; fg: string; dot: string }> = {
    ok: { bg: p.upTint, fg: p.upText, dot: p.up },
    warn: { bg: p.goldTint, fg: scheme === 'dark' ? p.gold : '#7d5300', dot: p.gold },
    bad: { bg: p.downTint, fg: p.downText, dot: p.down },
    idle: { bg: p.board, fg: p.fg2, dot: p.muted },
  };
  return {
    scheme,
    palette: p,
    tone,
    /** Readable gold for text ("Saved trades from …"). */
    warnText: tone.warn.fg,
    /**
     * Type roles. Geist for UI text, Geist Mono for every number (prices, sizes, times,
     * addresses) and small uppercase labels, Source Serif 4 for headlines.
     */
    type: StyleSheet.create({
      title: { fontFamily: font.sans, fontSize: 16, lineHeight: 21, fontWeight: '600', color: p.fg },
      body: { fontFamily: font.sans, fontSize: 15, lineHeight: 21, fontWeight: '400', color: p.fg },
      meta: { fontFamily: font.sans, fontSize: 13, lineHeight: 18, fontWeight: '400', color: p.muted },
      small: { fontFamily: font.sans, fontSize: 12, lineHeight: 16, fontWeight: '400', color: p.muted },
      figure: { fontFamily: font.mono, fontSize: 15, lineHeight: 20, fontWeight: '500', color: p.fg, fontVariant: ['tabular-nums'] },
      figureMeta: { fontFamily: font.mono, fontSize: 12, lineHeight: 16, fontWeight: '400', color: p.muted, fontVariant: ['tabular-nums'] },
      section: { fontFamily: font.mono, fontSize: 11, lineHeight: 14, fontWeight: '400', color: p.muted, letterSpacing: 0.9, textTransform: 'uppercase' },
      heading: { fontFamily: font.serif, fontSize: 28, lineHeight: 34, fontWeight: '400', color: p.fg },
      headingItalic: { fontFamily: font.serif, fontStyle: 'italic', fontWeight: '400' },
    }),
    common: StyleSheet.create({
      screen: { flex: 1, backgroundColor: p.bg },
      panel: {
        backgroundColor: p.surface,
        borderRadius: radius.lg,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: p.border,
        ...(scheme === 'light'
          ? { shadowColor: p.shadow, shadowOpacity: 0.04, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 1 }
          : null),
      },
      mono: { fontFamily: font.mono, fontWeight: '400', fontVariant: ['tabular-nums'] },
      divider: { height: StyleSheet.hairlineWidth, backgroundColor: p.line },
    }),
  };
}

export const themes = { dark: build('dark', dark), light: build('light', light) };
export type Theme = (typeof themes)['dark'];
