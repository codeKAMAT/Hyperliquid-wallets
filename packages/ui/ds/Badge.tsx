import React from 'react';
import { Text, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Stop } from 'react-native-svg';
import { fmtPct, fmtUsd } from '@wallet-monitor/core/saas/format';
import { Icon, type IconName } from '../components';
import { LiveBeacon } from '../motion';
import { makeStyles, useTheme } from '../ThemeProvider';
import { font, inkFor, radius } from '../theme';

export type BadgeTone = 'neutral' | 'brand' | 'up' | 'down' | 'warn' | 'violet';

function useTone(tone: BadgeTone) {
  const t = useTheme();
  const p = t.palette;
  return {
    neutral: { bg: p.board, fg: p.fg2, dot: p.muted },
    brand: { bg: p.accentTint, fg: p.accentText, dot: p.brand },
    up: { bg: p.upTint, fg: p.upText, dot: p.up },
    down: { bg: p.downTint, fg: p.downText, dot: p.down },
    warn: { bg: p.goldTint, fg: t.warnText, dot: p.gold },
    violet: { bg: `${p.violet}26`, fg: inkFor(p.violet, t.scheme), dot: p.violet },
  }[tone];
}

/** Small status label. Pair colour with words; never colour alone. */
export function Badge({ label, tone = 'neutral', dot, icon }: { label: string; tone?: BadgeTone; dot?: boolean; icon?: IconName }) {
  const styles = useStyles();
  const c = useTone(tone);
  const pulse = dot && (tone === 'up' || tone === 'brand');
  return (
    <View style={[styles.badge, { backgroundColor: c.bg }]}>
      {dot ? (
        <View style={styles.dot}>
          {pulse ? <LiveBeacon color={c.dot} size={6} /> : null}
          <View style={[styles.dot, { backgroundColor: c.dot }]} />
        </View>
      ) : null}
      {icon ? <Icon name={icon} size={12} color={c.fg} /> : null}
      <Text style={[styles.badgeText, { color: c.fg }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

/** Keyboard key ("⌘K"). */
export function Kbd({ children }: { children: string }) {
  const styles = useStyles();
  return <Text style={styles.kbd}>{children}</Text>;
}

/**
 * Signed change: "+2.41%" / "−$1,204" in buy/sell colour with an arrow, so the direction is
 * readable without colour too.
 */
export function Delta({ value, format = 'pct', size = 13, compact, arrow = true }: { value: number; format?: 'pct' | 'usd'; size?: number; compact?: boolean; arrow?: boolean }) {
  const t = useTheme();
  const color = value > 0 ? t.palette.upText : value < 0 ? t.palette.downText : t.palette.muted;
  const text = format === 'pct' ? fmtPct(value, { sign: true }) : fmtUsd(value, { sign: true, compact });
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
      {arrow && value !== 0 ? <Icon name={value > 0 ? 'arrowUp' : 'arrowDown'} size={size - 1} color={color} /> : null}
      <Text style={{ fontFamily: font.mono, fontSize: size, color, fontVariant: ['tabular-nums'] }}>{text}</Text>
    </View>
  );
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

const HUES = ['#c4552d', '#3d9a55', '#d4a24c', '#9b8cff', '#38c6d9', '#b0644a', '#8f7a5e', '#2fb3a1'];

/** Initials avatar with a stable colour per name. */
export function Avatar({ name, size = 32 }: { name: string; size?: number }) {
  const t = useTheme();
  // Words that start with a letter or digit only, so "Avery (demo)" reads "A", not "A(".
  const initials = name
    .split(/\s+/)
    .filter((w) => /^[\p{L}\p{N}]/u.test(w))
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('');
  const color = HUES[hash(name) % HUES.length];
  return (
    <View
      style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: `${color}2e`, alignItems: 'center', justifyContent: 'center' }}
      aria-hidden
    >
      <Text style={{ fontFamily: font.sans, fontWeight: '600', fontSize: Math.round(size * 0.38), color: inkFor(color, t.scheme) }}>{initials || '?'}</Text>
    </View>
  );
}

/**
 * Identicon for a wallet address: a gradient between two hues, turned by an angle, all derived
 * from the address bytes, so the same wallet always looks the same across screens (recognition).
 */
export function AddressAvatar({ address, size = 32 }: { address: string; size?: number }) {
  const h = hash(address.toLowerCase());
  const i = h % HUES.length;
  // Two different hues, so no disc fades into the page; the hash also turns the gradient.
  const j = (i + 1 + ((h >>> 8) % (HUES.length - 1))) % HUES.length;
  const angle = ((h >>> 16) % 360) * (Math.PI / 180);
  const dx = Math.cos(angle) / 2;
  const dy = Math.sin(angle) / 2;
  const id = `g${h.toString(36)}`;
  return (
    // The wrapper carries the hiding (react-native-svg would pass these props to the DOM on web).
    <View aria-hidden style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox="0 0 32 32">
        <Defs>
          <LinearGradient id={id} x1={0.5 - dx} y1={0.5 - dy} x2={0.5 + dx} y2={0.5 + dy}>
            <Stop offset="0" stopColor={HUES[i]} />
            <Stop offset="1" stopColor={HUES[j]} />
          </LinearGradient>
        </Defs>
        <Circle cx={16} cy={16} r={16} fill={`url(#${id})`} />
        <Circle cx={16} cy={16} r={15.5} fill="none" stroke="#ffffff" strokeOpacity={0.12} />
      </Svg>
    </View>
  );
}

export function AvatarGroup({ names, size = 26, max = 4 }: { names: readonly string[]; size?: number; max?: number }) {
  const t = useTheme();
  const shown = names.slice(0, max);
  return (
    <View style={{ flexDirection: 'row' }} accessible accessibilityRole="image" accessibilityLabel={`${names.length} people`}>
      {shown.map((n, i) => (
        <View key={n} style={{ marginLeft: i === 0 ? 0 : -size * 0.3, borderRadius: size, borderWidth: 2, borderColor: t.palette.surface }}>
          <Avatar name={n} size={size} />
        </View>
      ))}
      {names.length > max ? (
        <View style={{ marginLeft: -size * 0.3, width: size + 4, height: size + 4, borderRadius: size, backgroundColor: t.palette.raised, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: t.palette.surface }}>
          <Text style={{ fontFamily: font.mono, fontSize: 10, color: t.palette.fg2 }}>+{names.length - max}</Text>
        </View>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  badge: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill, alignSelf: 'flex-start' },
  badgeText: { fontFamily: font.sans, fontSize: 12, lineHeight: 15, fontWeight: '500' },
  dot: { width: 6, height: 6, borderRadius: 3 },
  kbd: {
    fontFamily: font.mono,
    fontSize: 11,
    color: t.palette.fg2,
    borderWidth: 1,
    borderColor: t.palette.border,
    borderBottomWidth: 2,
    borderRadius: 5,
    paddingHorizontal: 5,
    paddingVertical: 1,
    backgroundColor: t.palette.board,
    overflow: 'hidden',
  },
}));
