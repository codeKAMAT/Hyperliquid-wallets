import React from 'react';
import { Text, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { useTheme } from '../ThemeProvider';
import { font } from '../theme';

export const BRAND_NAME = 'Wake';
export const BRAND_TAGLINE = 'Follow the smart money on Hyperliquid.';

/**
 * The Wake mark: three widening chevrons, the wake a fast boat leaves behind. Reads as
 * "momentum" and "following" at 16px, and it is drawn rather than a font glyph so it stays crisp.
 */
export function LogoMark({ size = 28, mono }: { size?: number; mono?: boolean }) {
  const t = useTheme();
  const bg = mono ? t.palette.fg : t.palette.brand;
  const fg = mono ? t.palette.bg : t.palette.onBrand;
  return (
    // Hidden on the wrapper: react-native-svg passes native-only props through to the DOM on web.
    <View aria-hidden style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox="0 0 32 32">
        <Rect x={0} y={0} width={32} height={32} rx={9} fill={bg} />
        <Path d="M11 13.5 L16 8.5 L21 13.5" stroke={fg} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <Path d="M8 19.5 L16 13 L24 19.5" stroke={fg} strokeOpacity={0.7} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <Path d="M5.5 25.5 L16 17.5 L26.5 25.5" stroke={fg} strokeOpacity={0.4} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      </Svg>
    </View>
  );
}

/** Mark + wordmark. The accessible name is the product name. */
export function Logo({ size = 28, mono, showName = true }: { size?: number; mono?: boolean; showName?: boolean }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: Math.round(size * 0.32) }} accessible accessibilityRole="image" accessibilityLabel={BRAND_NAME}>
      <LogoMark size={size} mono={mono} />
      {showName ? (
        <Text style={{ fontFamily: font.sans, fontWeight: '700', fontSize: Math.round(size * 0.72), letterSpacing: -0.6, color: t.palette.fg }}>{BRAND_NAME}</Text>
      ) : null}
    </View>
  );
}
