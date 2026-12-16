import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Animated, type DimensionValue, Platform, StyleSheet, Text, View } from 'react-native';
import { Icon, type IconName } from '../components';
import { enter, useReducedMotion } from '../motion';
import { useTheme } from '../ThemeProvider';
import { font, radius, space } from '../theme';
import { Button, type ButtonProps } from './Button';

type SkeletonProps = { w?: DimensionValue; h?: number; r?: number };

/**
 * Placeholder with the shape of the content that is loading, so the layout does not jump when
 * data arrives. On the web it waits 150ms before fading in, so a fast load shows nothing rather
 * than a flash, then breathes in CSS (no JavaScript per frame, however many are on screen).
 */
export function Skeleton(props: SkeletonProps) {
  return Platform.OS === 'web' ? <WebSkeleton {...props} /> : <NativeSkeleton {...props} />;
}

function WebSkeleton({ w = '100%', h = 14, r = 6 }: SkeletonProps) {
  const t = useTheme();
  return (
    <View style={[{ width: w, height: h }, enter.appear]}>
      <View style={[StyleSheet.absoluteFill, { borderRadius: r, backgroundColor: t.palette.raised }, enter.pulse]} />
    </View>
  );
}

function NativeSkeleton({ w = '100%', h = 14, r = 6 }: SkeletonProps) {
  const t = useTheme();
  const reduced = useReducedMotion();
  const [o] = useState(() => new Animated.Value(0.55));
  useEffect(() => {
    if (reduced) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(o, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(o, { toValue: 0.55, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [o, reduced]);
  return <Animated.View style={{ width: w, height: h, borderRadius: r, backgroundColor: t.palette.raised, opacity: o }} />;
}

export function SkeletonRows({ rows = 5, height = 44 }: { rows?: number; height?: number }) {
  return (
    <View style={{ gap: space.md }} accessibilityLabel="Loading" accessibilityRole="progressbar">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} h={height} r={radius.md} />
      ))}
    </View>
  );
}

/** Empty or error state that always says what happened and offers the next step. */
export function EmptyState({ icon = 'inbox', title, body, action, secondary, compact }: { icon?: IconName; title: string; body?: string; action?: ButtonProps; secondary?: ButtonProps; compact?: boolean }) {
  const t = useTheme();
  return (
    <View style={{ alignItems: 'center', paddingVertical: compact ? space.xl : space.xxxl, paddingHorizontal: space.xl, gap: space.md }}>
      <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: t.palette.board, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={22} color={t.palette.muted} />
      </View>
      <Text style={[t.type.title, { textAlign: 'center' }]}>{title}</Text>
      {body ? <Text style={[t.type.meta, { textAlign: 'center', maxWidth: 420 }]}>{body}</Text> : null}
      {action || secondary ? (
        <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.sm }}>
          {action ? <Button {...action} /> : null}
          {secondary ? <Button variant="secondary" {...secondary} /> : null}
        </View>
      ) : null}
    </View>
  );
}

export function Spinner({ label }: { label?: string }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
      <ActivityIndicator size="small" color={t.palette.muted} />
      {label ? <Text style={t.type.meta}>{label}</Text> : null}
    </View>
  );
}

/** Usage against a limit. Turns amber at 80% and red at 100%, with the numbers in words. */
export function Meter({ label, used, limit, unit = '', hint, format }: { label: string; used: number; limit: number | null; unit?: string; hint?: string; format?: (n: number) => string }) {
  const t = useTheme();
  const share = limit ? Math.min(1, used / limit) : 0.08;
  const color = !limit ? t.palette.brand : share >= 1 ? t.palette.down : share >= 0.8 ? t.palette.gold : t.palette.brand;
  // `format` owns the whole figure (money: "$150"); otherwise a grouped number plus `unit`.
  const fmt = format ?? ((n: number) => n.toLocaleString('en-US'));
  const suffix = format ? '' : unit;
  return (
    <View style={{ gap: 7 }} accessible role="group" accessibilityLabel={`${label}: ${fmt(used)}${limit ? ` of ${fmt(limit)}` : ', unlimited'}`}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <Text style={t.type.label}>{label}</Text>
        <Text style={t.type.figureMeta}>
          <Text style={{ color: t.palette.fg }}>
            {fmt(used)}
            {suffix}
          </Text>
          {limit ? ` / ${fmt(limit)}${suffix}` : ' · unlimited'}
        </Text>
      </View>
      <View style={{ height: 6, borderRadius: 3, backgroundColor: t.palette.raised, overflow: 'hidden' }}>
        <View style={{ width: `${Math.max(2, share * 100)}%`, height: '100%', borderRadius: 3, backgroundColor: color }} />
      </View>
      {hint ? <Text style={t.type.small}>{hint}</Text> : null}
    </View>
  );
}

/** Inline message block (info / success / warning / danger) with an optional action. */
export function Callout({ tone = 'idle', title, body, icon, action }: { tone?: 'idle' | 'ok' | 'warn' | 'bad'; title: string; body?: string; icon?: IconName; action?: ButtonProps }) {
  const t = useTheme();
  const c = t.tone[tone];
  const fallback: IconName = tone === 'ok' ? 'checkCircle' : tone === 'warn' || tone === 'bad' ? 'warning' : 'info';
  return (
    <View style={{ flexDirection: 'row', gap: space.md, padding: space.lg, borderRadius: radius.lg, backgroundColor: c.bg, borderWidth: StyleSheet.hairlineWidth, borderColor: t.palette.border }}>
      <Icon name={icon ?? fallback} size={18} color={tone === 'idle' ? t.palette.accentText : c.fg} />
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={[t.type.label, { color: t.palette.fg, fontWeight: '600' }]}>{title}</Text>
        {body ? <Text style={[t.type.meta, { color: t.palette.fg2 }]}>{body}</Text> : null}
      </View>
      {action ? <Button size="sm" variant="secondary" {...action} /> : null}
    </View>
  );
}

/**
 * Numbered progress through a short flow (onboarding). Shows every step so users know how long
 * it is (goal-gradient: progress made visible keeps people going).
 */
export function Stepper({ steps, current }: { steps: readonly string[]; current: number }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' }} accessibilityRole="progressbar" accessibilityLabel={`Step ${current + 1} of ${steps.length}: ${steps[current]}`}>
      {steps.map((s, i) => {
        const done = i < current;
        const active = i === current;
        return (
          <React.Fragment key={s}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: 12,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: done ? t.palette.brand : active ? t.palette.accentTint : t.palette.board,
                  borderWidth: active ? 1.5 : 0,
                  borderColor: t.palette.brand,
                }}
              >
                {done ? <Icon name="check" size={14} color={t.palette.onBrand} /> : <Text style={{ fontFamily: font.mono, fontSize: 11, color: active ? t.palette.accentText : t.palette.muted }}>{i + 1}</Text>}
              </View>
              <Text style={[t.type.label, { color: active ? t.palette.fg : t.palette.muted }]}>{s}</Text>
            </View>
            {i < steps.length - 1 ? <View style={{ width: 20, height: 1, backgroundColor: done ? t.palette.brand : t.palette.border }} /> : null}
          </React.Fragment>
        );
      })}
    </View>
  );
}

/** The KPI figure's size in the type scale (figureLarge); Stat shrinks below it only to fit. */
const FIGURE = 26;

/** Big figure with label, optional change and caption. Used in KPI strips. */
export function Stat({ label, value, delta, deltaFormat = 'pct', caption, loading, icon, tone }: { label: string; value: string; delta?: number; deltaFormat?: 'pct' | 'usd'; caption?: string; loading?: boolean; icon?: IconName; tone?: 'up' | 'down' }) {
  const t = useTheme();
  const valueColor = tone === 'up' ? t.palette.upText : tone === 'down' ? t.palette.downText : t.palette.fg;
  const deltaColor = delta === undefined ? t.palette.muted : delta > 0 ? t.palette.upText : delta < 0 ? t.palette.downText : t.palette.muted;
  const deltaText =
    delta === undefined ? null : `${delta > 0 ? '+' : delta < 0 ? '−' : ''}${deltaFormat === 'pct' ? `${Math.abs(delta * 100).toFixed(2)}%` : `$${Math.abs(delta).toLocaleString('en-US', { maximumFractionDigits: 0 })}`}`;
  // `adjustsFontSizeToFit` is native-only. On the web the figure is monospace, so its width is
  // about 0.6em a character: shrink it to fit the card (down to 18) instead of cutting "$14,797…".
  const [width, setWidth] = useState(0);
  const fit = Platform.OS === 'web' && width ? Math.max(18, Math.min(FIGURE, Math.floor(width / (value.length * 0.6)))) : FIGURE;
  return (
    <View
      style={{ gap: 6 }}
      onLayout={Platform.OS === 'web' ? (e) => setWidth(e.nativeEvent.layout.width) : undefined}
      accessible
      role="group"
      accessibilityLabel={`${label}: ${value}${deltaText ? `, ${deltaText}` : ''}`}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        {icon ? <Icon name={icon} size={14} color={t.palette.muted} /> : null}
        <Text style={t.type.section}>{label}</Text>
      </View>
      {loading ? <Skeleton w={120} h={28} /> : <Text style={[t.type.figureLarge, { color: valueColor }, fit < FIGURE && { fontSize: fit, lineHeight: 32 }]} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>}
      {deltaText || caption ? (
        <Text style={[t.type.figureMeta]} numberOfLines={2}>
          {deltaText ? <Text style={{ color: deltaColor }}>{deltaText}</Text> : null}
          {deltaText && caption ? '  ' : ''}
          {caption}
        </Text>
      ) : null}
    </View>
  );
}
