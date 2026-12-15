import { StyleSheet } from 'react-native';
import type { Tone } from '@wallet-monitor/core/viewmodels/connectionStatus';

/**
 * Wake design tokens, carried over from the original monitor's design system: warm near-black
 * surfaces in dark mode, warm paper in light mode, mocha as the one brand colour, green / orange
 * for buy / sell, and Source Serif headlines over Geist UI text. Colour carries meaning: in data
 * views only buy and sell are saturated, mocha marks the primary action, links and focus, and
 * gold is reserved for "needs attention".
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
  // A shade lighter than v1's #8b8a87 so it clears 4.5:1 on `raised` too.
  muted: '#95938f',
  faint: '#6c6b68',
  brand: '#c4552d',
  brandHover: '#d4683f',
  onBrand: '#ffffff',
  // Solid fills behind white text (buttons): a touch darker than mocha so labels clear 4.5:1.
  brandSolid: '#c0532c',
  brandSolidHover: '#a8431f',
  // Destructive buttons are brick red, so they never read as the (orange) primary action or a sell.
  downSolid: '#b42f24',
  downSolidHover: '#9a2419',
  accentText: '#f2a283',
  accentTint: '#c4552d2e',
  up: '#3d9a55',
  // Buy / sell text a shade lighter than v1's, so a side badge on a row mid-flash (two tints
  // stacked) still clears 4.5:1.
  upText: '#5cb874',
  upTint: '#3d9a5526',
  down: '#d9603a',
  downText: '#f08259',
  downTint: '#d9603a26',
  gold: '#d4a24c',
  goldTint: '#d4a24c1f',
  violet: '#9b8cff',
  cyan: '#38c6d9',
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
  muted: '#615a53',
  faint: '#a49b92',
  brand: '#c4552d',
  brandHover: '#a8431f',
  onBrand: '#ffffff',
  brandSolid: '#c0532c',
  brandSolidHover: '#a8431f',
  downSolid: '#b42f24',
  downSolidHover: '#9a2419',
  // Text tones a step darker than v1's so they also clear 4.5:1 on `board` and `raised`.
  accentText: '#9c3d1b',
  accentTint: '#c4552d1a',
  up: '#3d9a55',
  upText: '#1f6b37',
  upTint: '#2e804917',
  down: '#d9603a',
  downText: '#a33c17',
  downTint: '#c4552d17',
  gold: '#c48a2a',
  goldTint: '#c48a2a1f',
  violet: '#6e5ce6',
  cyan: '#0e9db0',
  shadow: '#2a1d17',
};

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 };
export const radius = { sm: 6, md: 10, lg: 12, xl: 20, pill: 999 };

/** Font families (loaded in the root layout; see ui/fonts.ts). Weights select the face. */
export const font = { sans: 'Geist', mono: 'GeistMono', serif: 'SourceSerif4' } as const;

/**
 * Chart series colours, in order. Distinct in both schemes and for common colour-vision types;
 * mocha and the orange sell colour sit at opposite ends so the first five never include both.
 */
export function seriesColors(p: Palette): readonly string[] {
  return [p.brand, p.cyan, p.up, p.violet, p.gold, p.down];
}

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
     * Type roles. Source Serif 4 for headlines (display to h2), Geist for UI text and smaller
     * headings, Geist Mono for every number (prices, sizes, times, addresses) and small
     * uppercase labels. The serif ships one weight, so headline hierarchy comes from size.
     */
    type: StyleSheet.create({
      display: { fontFamily: font.serif, fontSize: 56, lineHeight: 60, fontWeight: '400', letterSpacing: -1.2, color: p.fg },
      h1: { fontFamily: font.serif, fontSize: 36, lineHeight: 42, fontWeight: '400', letterSpacing: -0.6, color: p.fg },
      h2: { fontFamily: font.serif, fontSize: 24, lineHeight: 30, fontWeight: '400', letterSpacing: -0.2, color: p.fg },
      h3: { fontFamily: font.sans, fontSize: 18, lineHeight: 24, fontWeight: '600', letterSpacing: -0.2, color: p.fg },
      lead: { fontFamily: font.sans, fontSize: 18, lineHeight: 28, fontWeight: '400', color: p.fg2 },
      title: { fontFamily: font.sans, fontSize: 16, lineHeight: 21, fontWeight: '600', color: p.fg },
      body: { fontFamily: font.sans, fontSize: 15, lineHeight: 22, fontWeight: '400', color: p.fg },
      label: { fontFamily: font.sans, fontSize: 13, lineHeight: 18, fontWeight: '500', color: p.fg2 },
      meta: { fontFamily: font.sans, fontSize: 13, lineHeight: 18, fontWeight: '400', color: p.muted },
      small: { fontFamily: font.sans, fontSize: 12, lineHeight: 16, fontWeight: '400', color: p.muted },
      figure: { fontFamily: font.mono, fontSize: 15, lineHeight: 20, fontWeight: '500', color: p.fg, fontVariant: ['tabular-nums'] },
      figureLarge: { fontFamily: font.mono, fontSize: 26, lineHeight: 32, fontWeight: '500', color: p.fg, letterSpacing: -0.6, fontVariant: ['tabular-nums'] },
      figureMeta: { fontFamily: font.mono, fontSize: 12, lineHeight: 16, fontWeight: '400', color: p.muted, fontVariant: ['tabular-nums'] },
      section: { fontFamily: font.mono, fontSize: 11, lineHeight: 14, fontWeight: '400', color: p.muted, letterSpacing: 0.9, textTransform: 'uppercase' },
      code: { fontFamily: font.mono, fontSize: 13, lineHeight: 20, fontWeight: '400', color: p.fg },
      heading: { fontFamily: font.serif, fontSize: 28, lineHeight: 34, fontWeight: '400', color: p.fg },
      /** Emphasis inside a headline: the serif's italic, in the brand's text colour. */
      headingAccent: { fontFamily: font.serif, fontStyle: 'italic', fontWeight: '400', color: p.accentText },
    }),
    common: StyleSheet.create({
      screen: { flex: 1, backgroundColor: p.bg },
      panel: {
        backgroundColor: p.surface,
        borderRadius: radius.lg,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: p.border,
        ...(scheme === 'light'
          ? { shadowColor: p.shadow, shadowOpacity: 0.05, shadowRadius: 10, shadowOffset: { width: 0, height: 2 }, elevation: 1 }
          : null),
      },
      mono: { fontFamily: font.mono, fontWeight: '400', fontVariant: ['tabular-nums'] },
      divider: { height: StyleSheet.hairlineWidth, backgroundColor: p.line },
    }),
  };
}

export const themes = { dark: build('dark', dark), light: build('light', light) };

/**
 * Readable text colour for a hue drawn on its own tint (avatar initials, coin glyphs, tinted
 * badges). The raw hue fails WCAG AA on a pale tint, so it is pushed 45% toward black in the
 * light scheme and 35% toward white in the dark one: at least 5.2:1 for every hue we use.
 */
export function inkFor(hex: string, scheme: Scheme): string {
  const m = /^#([0-9a-f]{6})/i.exec(hex);
  if (!m) return hex;
  const [target, k] = scheme === 'light' ? [0, 0.45] : [255, 0.35];
  const n = parseInt(m[1], 16);
  const ch = (shift: number) => Math.round(((n >> shift) & 255) * (1 - k) + target * k);
  return `#${((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1)}`;
}
export type Theme = (typeof themes)['dark'];
