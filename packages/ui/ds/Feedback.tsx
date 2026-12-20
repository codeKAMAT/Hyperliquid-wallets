import React, { useEffect, useId, useState } from 'react';
import { ActivityIndicator, Animated, type DimensionValue, Platform, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Icon, type IconName } from '../components';
import { AnimatedNumber, LiveBeacon, enter, useReducedMotion, wakeTag } from '../motion';
import { useTheme } from '../ThemeProvider';
import { font, radius, space } from '../theme';
import { Button, type ButtonProps } from './Button';

type SkeletonProps = { w?: DimensionValue; h?: number; r?: number };

/**
 * Placeholder with the shape of the content that is loading, so the layout does not jump when
 * data arrives. On the web it waits 150ms before fading in, then sweeps a warm shimmer in CSS.
 */
export function Skeleton(props: SkeletonProps) {
  return Platform.OS === 'web' ? <WebSkeleton {...props} /> : <NativeSkeleton {...props} />;
}

function WebSkeleton({ w = '100%', h = 14, r = 6 }: SkeletonProps) {
  const t = useTheme();
  return (
    <View style={[{ width: w, height: h }, enter.appear]}>
      <View {...wakeTag('shimmer')} style={[StyleSheet.absoluteFill, { borderRadius: r, backgroundColor: t.palette.raised }]} />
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

/** Empty or error state with a custom concentric radar illustration and a clear next step. */
export function EmptyState({ icon = 'inbox', title, body, action, secondary, compact }: { icon?: IconName; title: string; body?: string; action?: ButtonProps; secondary?: ButtonProps; compact?: boolean }) {
  const t = useTheme();
  const uid = useId().replace(/:/g, '');
  const ring = compact ? 64 : 84;
  return (
    <View style={{ alignItems: 'center', paddingVertical: compact ? space.xl : space.xxxl, paddingHorizontal: space.xl, gap: space.md }}>
      <View {...wakeTag('svg-flow')} style={{ width: ring, height: ring, alignItems: 'center', justifyContent: 'center' }} aria-hidden>
        <Svg width={ring} height={ring} viewBox="0 0 84 84" style={StyleSheet.absoluteFill}>
          <Circle id={`${uid}-orbit`} cx={42} cy={42} r={39} stroke={t.palette.border} strokeWidth={1} strokeDasharray="4 6" fill="none" />
          <Circle cx={42} cy={42} r={29} stroke={t.palette.line} strokeWidth={1} fill="none" />
        </Svg>
        <View
          style={{
            width: compact ? 42 : 48,
            height: compact ? 42 : 48,
            borderRadius: 24,
            backgroundColor: t.palette.surface,
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: t.palette.border,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon name={icon} size={compact ? 19 : 22} color={t.palette.accentText} />
        </View>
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

/** Usage against a limit. Turns amber at 80% and red at 100%, with smooth CSS bar transitions. */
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
        <View {...wakeTag('bar-fill')} style={{ width: `${Math.max(2, share * 100)}%`, height: '100%', borderRadius: 3, backgroundColor: color }} />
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
            {i < steps.length - 1 ? (
              <View style={{ width: 22, height: 2, borderRadius: 1, backgroundColor: t.palette.border, overflow: 'hidden' }}>
                <View {...wakeTag('bar-fill')} style={{ width: done ? '100%' : '0%', height: '100%', backgroundColor: t.palette.brand }} />
              </View>
            ) : null}
          </React.Fragment>
        );
      })}
    </View>
  );
}

/** The KPI figure's size in the type scale (figureLarge); Stat shrinks below it only to fit. */
const FIGURE = 26;

/**
 * Big figure with label, optional change, animated numeric transition and optional micro-visual.
 * Used in KPI strips across the product.
 */
export function Stat({
  label,
  value,
  numeric,
  delta,
  deltaFormat = 'pct',
  caption,
  loading,
  icon,
  tone,
  live,
  visual,
}: {
  label: string;
  value: string;
  numeric?: { readonly value: number; readonly format: (n: number) => string };
  delta?: number;
  deltaFormat?: 'pct' | 'usd';
  caption?: string;
  loading?: boolean;
  icon?: IconName;
  tone?: 'up' | 'down';
  live?: boolean;
  visual?: React.ReactNode;
}) {
  const t = useTheme();
  const valueColor = tone === 'up' ? t.palette.upText : tone === 'down' ? t.palette.downText : t.palette.fg;
  const iconBg = tone === 'up' ? t.palette.upTint : tone === 'down' ? t.palette.downTint : t.palette.board;
  const iconColor = tone === 'up' ? t.palette.upText : tone === 'down' ? t.palette.downText : t.palette.accentText;
  const deltaColor = delta === undefined ? t.palette.muted : delta > 0 ? t.palette.upText : delta < 0 ? t.palette.downText : t.palette.muted;
  const deltaText =
    delta === undefined ? null : `${delta > 0 ? '+' : delta < 0 ? '−' : ''}${deltaFormat === 'pct' ? `${Math.abs(delta * 100).toFixed(2)}%` : `$${Math.abs(delta).toLocaleString('en-US', { maximumFractionDigits: 0 })}`}`;
  // `adjustsFontSizeToFit` is native-only. On the web the figure is monospace, so its width is
  // about 0.6em a character: shrink it to fit the card (down to 18) instead of cutting "$14,797…".
  const [width, setWidth] = useState(0);
  const fit = Platform.OS === 'web' && width ? Math.max(16, Math.min(FIGURE, Math.floor(width / (value.length * 0.6)))) : FIGURE;
  const narrow = width > 0 && width < 170;
  const tight = width > 0 && width < 155;
  const figStyle = [t.type.figureLarge, { color: valueColor }, fit < FIGURE && { fontSize: fit, lineHeight: Math.max(24, fit + 6) }];
  return (
    <View
      style={{ gap: 8, flexGrow: 1, justifyContent: 'space-between' }}
      onLayout={Platform.OS === 'web' ? (e) => setWidth(e.nativeEvent.layout.width) : undefined}
      accessible
      role="group"
      accessibilityLabel={`${label}: ${value}${deltaText ? `, ${deltaText}` : ''}`}
    >
      <View style={{ gap: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: narrow ? 6 : 8 }}>
          {icon && !tight ? (
            <View style={{ width: narrow ? 20 : 24, height: narrow ? 20 : 24, borderRadius: narrow ? 6 : 7, backgroundColor: iconBg, borderWidth: StyleSheet.hairlineWidth, borderColor: t.palette.line, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name={icon} size={narrow ? 12 : 13} color={iconColor} />
            </View>
          ) : null}
          <Text style={[t.type.section, { flex: 1, minWidth: 0 }, narrow && { fontSize: 10, letterSpacing: 0.35 }]} numberOfLines={2}>
            {label}
          </Text>
          {live ? (
            <View style={{ width: 7, height: 7, alignItems: 'center', justifyContent: 'center' }} aria-hidden>
              <LiveBeacon color={t.palette.up} size={7} />
              <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: t.palette.up }} />
            </View>
          ) : null}
        </View>
        {loading ? (
          <Skeleton w={120} h={28} />
        ) : numeric ? (
          <AnimatedNumber value={numeric.value} format={numeric.format} style={figStyle} numberOfLines={1} adjustsFontSizeToFit accessibilityLabel={value} />
        ) : (
          <Text style={figStyle} numberOfLines={1} adjustsFontSizeToFit>
            {value}
          </Text>
        )}
      </View>
      <View style={{ gap: 6 }}>
        {visual}
        {deltaText || caption ? (
          <Text style={[t.type.figureMeta]} numberOfLines={2}>
            {deltaText ? <Text style={{ color: deltaColor }}>{deltaText}</Text> : null}
            {deltaText && caption ? '  ' : ''}
            {caption}
          </Text>
        ) : null}
      </View>
    </View>
  );
}
