import { StyleSheet } from 'react-native';
import type { Tone } from '@wallet-monitor/core/viewmodels/connectionStatus';

/**
 * Wake design tokens. Cool ink neutrals, one azure brand colour, and green / red for buy / sell.
 * Colour carries meaning: in data views only buy and sell are saturated, azure marks the primary
 * action, links and focus, and amber is reserved for "needs attention".
 *
 * Both schemes have the same keys, so every screen styles itself from `useTheme()` and works in
 * either. Text colours meet WCAG AA on their surfaces; `faint` is for decoration only.
 */
export type Scheme = 'light' | 'dark';

const dark = {
  bg: '#090b0f',
  surface: '#10131a',
  board: '#151922',
  raised: '#1d222d',
  border: '#272d39',
  line: '#e6ebf514',
  fg: '#e9edf4',
  fg2: '#b7bfcc',
  muted: '#8b94a3',
  faint: '#5d6574',
  brand: '#3d7bff',
  brandHover: '#5a8fff',
  onBrand: '#ffffff',
  // Solid fills behind white text (buttons): darker than the brand hue so labels clear 4.5:1.
  brandSolid: '#2a67ee',
  brandSolidHover: '#2f6df5',
  downSolid: '#d1343a',
  downSolidHover: '#b8232b',
  accentText: '#8fb2ff',
  accentTint: '#3d7bff29',
  up: '#1fb877',
  upText: '#3ed492',
  upTint: '#1fb87724',
  down: '#f0505a',
  downText: '#ff7d85',
  downTint: '#f0505a24',
  gold: '#e8ab3c',
  goldTint: '#e8ab3c1f',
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
  bg: '#f5f7fa',
  surface: '#ffffff',
  board: '#eef1f6',
  raised: '#e2e7ef',
  border: '#d8dee8',
  line: '#0b12201a',
  fg: '#0d1320',
  fg2: '#384254',
  muted: '#5b6576',
  faint: '#9aa3b2',
  brand: '#2563eb',
  brandHover: '#1d4fd0',
  onBrand: '#ffffff',
  brandSolid: '#2563eb',
  brandSolidHover: '#1d4fd0',
  downSolid: '#d1343a',
  downSolidHover: '#b01f27',
  accentText: '#1d4fd0',
  accentTint: '#2563eb17',
  up: '#0f9f62',
  upText: '#067043',
  upTint: '#0f9f6217',
  down: '#e5484d',
  downText: '#b01f27',
  downTint: '#e5484d17',
  gold: '#c98a12',
  goldTint: '#c98a121f',
  violet: '#6e5ce6',
  cyan: '#0e9db0',
  shadow: '#0b1220',
};

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 };
export const radius = { sm: 6, md: 10, lg: 12, xl: 20, pill: 999 };

/** Font families (loaded in the root layout; see ui/fonts.ts). Weights select the face. */
export const font = { sans: 'Geist', mono: 'GeistMono' } as const;

/** Chart series colours, in order. Distinct in both schemes and for common colour-vision types. */
export function seriesColors(p: Palette): readonly string[] {
  return [p.brand, p.up, p.gold, p.violet, p.cyan, p.down];
}

function build(scheme: Scheme, p: Palette) {
  const tone: Record<Tone, { bg: string; fg: string; dot: string }> = {
    ok: { bg: p.upTint, fg: p.upText, dot: p.up },
    warn: { bg: p.goldTint, fg: scheme === 'dark' ? p.gold : '#8a5a00', dot: p.gold },
    bad: { bg: p.downTint, fg: p.downText, dot: p.down },
    idle: { bg: p.board, fg: p.fg2, dot: p.muted },
  };
  return {
    scheme,
    palette: p,
    tone,
    /** Readable amber for text ("Saved trades from …"). */
    warnText: tone.warn.fg,
    /**
     * Type roles. Geist for UI text and headlines (tight tracking at display sizes), Geist Mono
     * for every number (prices, sizes, times, addresses) and small uppercase labels.
     */
    type: StyleSheet.create({
      display: { fontFamily: font.sans, fontSize: 56, lineHeight: 60, fontWeight: '700', letterSpacing: -2, color: p.fg },
      h1: { fontFamily: font.sans, fontSize: 36, lineHeight: 42, fontWeight: '700', letterSpacing: -1.1, color: p.fg },
      h2: { fontFamily: font.sans, fontSize: 24, lineHeight: 30, fontWeight: '600', letterSpacing: -0.5, color: p.fg },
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
      heading: { fontFamily: font.sans, fontSize: 28, lineHeight: 34, fontWeight: '700', letterSpacing: -0.8, color: p.fg },
      /** Emphasis inside a headline: brand colour instead of a second typeface. */
      headingAccent: { color: p.accentText },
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
