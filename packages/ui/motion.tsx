import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, type StyleProp, StyleSheet, Text, type TextStyle, View, type ViewStyle } from 'react-native';

const WEB = Platform.OS === 'web';

// ------------------------------------------------------------------ reduced motion

/**
 * One listener for the whole app. Every animated component asks, so a per-component listener
 * would add dozens of subscriptions to a busy page. On the web the first value is read
 * synchronously, so the first frame already respects the setting.
 */
let reducedNow = WEB && typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const reducedListeners = new Set<() => void>();
let reducedStarted = false;

function subscribeReduced(listener: () => void) {
  if (!reducedStarted) {
    reducedStarted = true;
    const set = (v: boolean) => {
      if (v === reducedNow) return;
      reducedNow = v;
      reducedListeners.forEach((l) => l());
    };
    AccessibilityInfo.isReduceMotionEnabled().then(set, () => {});
    AccessibilityInfo.addEventListener('reduceMotionChanged', set);
  }
  reducedListeners.add(listener);
  return () => {
    reducedListeners.delete(listener);
  };
}

/** Follows the OS "reduce motion" setting (prefers-reduced-motion on the web). */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribeReduced, () => reducedNow, () => false);
}

// ------------------------------------------------------------------ tokens

/**
 * Durations by job, in ms: feedback to a press or hover (fast), a state change such as a tab
 * or an expanding row (base), and something arriving on screen (enter).
 */
export const duration = { fast: 150, base: 220, enter: 320 } as const;

/** Decelerate on arrival (ease-out-expo), spring overshoot for pops, and standard curve for state changes. */
export const easing = {
  out: 'cubic-bezier(0.16, 1, 0.3, 1)',
  spring: 'cubic-bezier(0.22, 1.12, 0.36, 1)',
  standard: 'cubic-bezier(0.2, 0, 0, 1)',
} as const;

/** Attaches `data-wake="..."` on the web without leaking unsupported props on native TypeScript builds. */
export function wakeTag(name: string): Record<string, unknown> {
  return WEB ? { dataSet: { wake: name } } : {};
}

// ------------------------------------------------------------------ web keyframes

type Keyframes = Record<string, Record<string, string | number>>;
type WebAnimation = { keyframes: Keyframes; ms: number; delay?: number; ease?: string; repeat?: boolean };

/**
 * A CSS keyframe animation, compiled once by react-native-web into an atomic class. It runs on
 * the compositor (opacity and transform only), costs no JavaScript per frame, and plays when
 * the element mounts. `backwards` fill holds the first frame through any delay, then hands the
 * element back to its own style, so nothing keeps a transform (and a stacking context) after
 * it settles.
 */
function anim({ keyframes, ms, delay = 0, ease = easing.out, repeat }: WebAnimation): ViewStyle {
  return {
    animationKeyframes: [keyframes],
    animationDuration: `${ms}ms`,
    animationDelay: `${delay}ms`,
    animationTimingFunction: ease,
    animationFillMode: 'backwards',
    animationIterationCount: repeat ? 'infinite' : 1,
  } as unknown as ViewStyle;
}

type EnterName = 'page' | 'pop' | 'drop' | 'slideIn' | 'reveal' | 'appear' | 'pulse';

/**
 * Entrances for the web: `enter.page` on a page's content, `enter.pop` on a dialog,
 * `enter.drop` on a menu, `enter.slideIn` on a drawer, `enter.reveal` on accordion/step content,
 * `enter.appear` on a loading placeholder and `enter.pulse` on a skeleton.
 */
export const enter: Record<EnterName, ViewStyle> = WEB
  ? StyleSheet.create({
      /** A page arriving: fades in while rising 8px. */
      page: anim({ keyframes: { from: { opacity: 0, transform: 'translateY(8px)' }, to: { opacity: 1, transform: 'translateY(0px)' } }, ms: duration.enter }),
      /** A dialog or palette: springs in cleanly from 96% scale. */
      pop: anim({ keyframes: { from: { opacity: 0, transform: 'scale(0.96) translateY(4px)' }, to: { opacity: 1, transform: 'scale(1) translateY(0px)' } }, ms: duration.base, ease: easing.spring }),
      /** A menu or popover: drops 4px from its trigger. */
      drop: anim({ keyframes: { from: { opacity: 0, transform: 'translateY(-4px) scale(0.98)' }, to: { opacity: 1, transform: 'translateY(0px) scale(1)' } }, ms: duration.fast }),
      /** A drawer from the left edge. */
      slideIn: anim({ keyframes: { from: { transform: 'translateX(-100%)' }, to: { transform: 'translateX(0%)' } }, ms: duration.enter }),
      /** Section, step, or FAQ disclosure arriving smoothly. */
      reveal: anim({ keyframes: { from: { opacity: 0, transform: 'translateY(6px)' }, to: { opacity: 1, transform: 'translateY(0px)' } }, ms: duration.base }),
      /** A placeholder that waits 150ms before fading in, so a fast load never flashes. */
      appear: anim({ keyframes: { from: { opacity: 0 }, to: { opacity: 1 } }, ms: duration.base, delay: 150 }),
      /** A skeleton's breathing fallback. */
      pulse: anim({ keyframes: { '0%': { opacity: 1 }, '50%': { opacity: 0.55 }, '100%': { opacity: 1 } }, ms: 1600, delay: 370, ease: 'ease-in-out', repeat: true }),
    })
  : { page: {}, pop: {}, drop: {}, slideIn: {}, reveal: {}, appear: {}, pulse: {} };

const STAGGER_BASE: ViewStyle = WEB
  ? StyleSheet.create({
      card: anim({
        keyframes: {
          from: { opacity: 0, transform: 'translateY(10px) scale(0.988)' },
          to: { opacity: 1, transform: 'translateY(0px) scale(1)' },
        },
        ms: 340,
      }),
    }).card
  : {};

/** Capped stagger delay for cards and bento grids (caps at item 6 so lists stay snappy). */
export function staggerStyle(index: number, stepMs = 45): StyleProp<ViewStyle> {
  if (!WEB || index < 0) return null;
  const delay = Math.min(index, 6) * stepMs;
  return delay > 0 ? [STAGGER_BASE, { animationDelay: `${delay}ms` } as unknown as ViewStyle] : STAGGER_BASE;
}

// ------------------------------------------------------------------ pointer spotlight surface

/**
 * Interactive pointer-tracked spotlight & bevelled rim container on web. Uses CSS custom
 * properties updated in rAF so moving the cursor triggers zero React re-renders.
 */
export function SpotlightSurface({
  children,
  style,
  spotlight = true,
  lift = false,
  tag,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  spotlight?: boolean;
  lift?: boolean;
  tag?: string;
}) {
  const ref = useRef<React.ComponentRef<typeof View>>(null);
  const raf = useRef<number | null>(null);
  const latest = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    return () => {
      if (raf.current !== null && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(raf.current);
    };
  }, []);

  if (!WEB || !spotlight) {
    return (
      <View {...wakeTag(tag ?? (lift ? 'card-lift' : 'card'))} style={style}>
        {children}
      </View>
    );
  }

  const onPointerMove = (e: { clientX?: number; clientY?: number; nativeEvent?: { clientX?: number; clientY?: number } }) => {
    const node = ref.current as unknown as HTMLElement | null;
    if (!node || typeof node.getBoundingClientRect !== 'function') return;
    const cx = e.clientX ?? e.nativeEvent?.clientX;
    const cy = e.clientY ?? e.nativeEvent?.clientY;
    if (cx === undefined || cy === undefined) return;
    const rect = node.getBoundingClientRect();
    latest.current = { x: cx - rect.left, y: cy - rect.top };
    if (raf.current !== null) return;
    raf.current = requestAnimationFrame(() => {
      raf.current = null;
      const pt = latest.current;
      if (!pt) return;
      node.style.setProperty('--wake-mx', `${pt.x.toFixed(1)}px`);
      node.style.setProperty('--wake-my', `${pt.y.toFixed(1)}px`);
    });
  };

  const webEvents = { onPointerMove } as Record<string, unknown>;

  return (
    <View ref={ref} {...wakeTag('spotlight')} {...webEvents} style={style}>
      <View pointerEvents="none" aria-hidden {...wakeTag('spotlight-glow')} style={StyleSheet.absoluteFill} />
      <View pointerEvents="none" aria-hidden {...wakeTag('spotlight-rim')} style={StyleSheet.absoluteFill} />
      {children}
    </View>
  );
}

// ------------------------------------------------------------------ animated numbers & live telemetry marks

/**
 * Smoothly interpolates numeric figures when `value` changes (or on first reveal when
 * `animateOnMount` is set). Falls back immediately under `prefers-reduced-motion`.
 */
export function AnimatedNumber({
  value,
  format,
  style,
  numberOfLines,
  adjustsFontSizeToFit,
  accessibilityLabel,
  animateOnMount = false,
  durationMs = 360,
}: {
  value: number;
  format: (n: number) => string;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
  adjustsFontSizeToFit?: boolean;
  accessibilityLabel?: string;
  animateOnMount?: boolean;
  durationMs?: number;
}) {
  const reduced = useReducedMotion();
  const valid = Number.isFinite(value);
  const [display, setDisplay] = useState(() => (valid ? (animateOnMount && !reduced ? 0 : value) : 0));
  const currentRef = useRef(display);

  useEffect(() => {
    if (!valid || reduced || !WEB || typeof requestAnimationFrame !== 'function') return;
    const from = currentRef.current;
    if (Math.abs(value - from) < 1e-9) return;
    const start = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / durationMs);
      // easeOutExpo
      const eased = p >= 1 ? 1 : 1 - Math.pow(2, -10 * p);
      const next = from + (value - from) * eased;
      currentRef.current = next;
      setDisplay(next);
      if (p < 1) frame = requestAnimationFrame(step);
      else currentRef.current = value;
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value, valid, reduced, durationMs]);

  const shown = !valid || reduced || !WEB ? value : display;
  const text = valid ? format(shown) : format(value);
  return (
    <Text style={style} numberOfLines={numberOfLines} adjustsFontSizeToFit={adjustsFontSizeToFit} accessibilityLabel={accessibilityLabel ?? (valid ? format(value) : undefined)}>
      {text}
    </Text>
  );
}

const BEACON_STYLE: ViewStyle = WEB
  ? StyleSheet.create({
      ring: {
        position: 'absolute',
        inset: 0,
        borderRadius: 999,
        animationKeyframes: [{ '0%': { transform: 'scale(1)', opacity: 0.6 }, '75%': { transform: 'scale(2.4)', opacity: 0 }, '100%': { transform: 'scale(2.4)', opacity: 0 } }],
        animationDuration: '2.2s',
        animationTimingFunction: easing.out,
        animationIterationCount: 'infinite',
      } as unknown as ViewStyle,
    }).ring
  : {};

/** Subtle expanding halo for live streaming indicators only (not decorative static dots). */
export function LiveBeacon({ color, size }: { color: string; size: number }) {
  const reduced = useReducedMotion();
  if (!WEB || reduced) return null;
  return <View pointerEvents="none" aria-hidden style={[BEACON_STYLE, { width: size, height: size, borderRadius: size / 2, backgroundColor: color }]} />;
}

const EQ_BAR_STYLE: ViewStyle = WEB
  ? StyleSheet.create({
      bar: {
        width: 2,
        borderRadius: 1,
        transformOrigin: 'bottom',
        animationKeyframes: [{ '0%, 100%': { transform: 'scaleY(0.35)' }, '50%': { transform: 'scaleY(1)' } }],
        animationDuration: '900ms',
        animationTimingFunction: 'ease-in-out',
        animationIterationCount: 'infinite',
      } as unknown as ViewStyle,
    }).bar
  : {};

/** Compact 3-bar kinetic waveform signifying an active WebSocket stream. */
export function SignalWave({ color, height = 11, active = true }: { color: string; height?: number; active?: boolean }) {
  const reduced = useReducedMotion();
  const heights = [0.65, 1, 0.78];
  const delays = ['0ms', '180ms', '340ms'];
  return (
    <View aria-hidden style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 1.5, height }}>
      {heights.map((h, i) => (
        <View
          key={i}
          style={[
            { width: 2, height: Math.max(3, Math.round(height * h)), borderRadius: 1, backgroundColor: color },
            active && WEB && !reduced ? [EQ_BAR_STYLE, { animationDelay: delays[i] } as unknown as ViewStyle] : null,
          ]}
        />
      ))}
    </View>
  );
}

// ------------------------------------------------------------------ change highlights

const HOLD_MS = 350;
const FADE_MS = 1600;

/** Fades a highlight out; with reduce motion it simply switches off after the same delay. */
function fadeOut(value: Animated.Value, reduced: boolean) {
  value.setValue(1);
  return Animated.timing(value, {
    toValue: 0,
    delay: reduced ? HOLD_MS + FADE_MS : HOLD_MS,
    duration: reduced ? 0 : FADE_MS,
    easing: Easing.out(Easing.quad),
    useNativeDriver: Platform.OS !== 'web',
  });
}

/**
 * Counters change blindness: a tint that fades out whenever `trigger` changes, so an in-place
 * update such as a wallet's latest trade is noticed. The first non-null value is the baseline,
 * so loading data never flashes. Render it as the container's first child (rounded containers
 * need `overflow: 'hidden'`); it ignores touches and is hidden from screen readers.
 */
export function ChangeFlash({ trigger, color }: { trigger: unknown; color: string }) {
  const reduced = useReducedMotion();
  const [opacity] = useState(() => new Animated.Value(0));
  const previous = useRef(trigger);
  useEffect(() => {
    if (Object.is(previous.current, trigger)) return;
    const baseline = previous.current == null;
    previous.current = trigger;
    if (baseline) return;
    const anim = fadeOut(opacity, reduced);
    anim.start();
    return () => anim.stop();
  }, [trigger, opacity, reduced]);
  return <Animated.View pointerEvents="none" aria-hidden style={[StyleSheet.absoluteFill, { backgroundColor: color, opacity }]} />;
}

/** The same highlight, played once when a newly arrived row first appears. */
export function EntranceFlash({ color }: { color: string }) {
  const reduced = useReducedMotion();
  const [opacity] = useState(() => new Animated.Value(1));
  useEffect(() => {
    const anim = fadeOut(opacity, reduced);
    anim.start();
    return () => anim.stop();
  }, [opacity, reduced]);
  return <Animated.View pointerEvents="none" aria-hidden style={[StyleSheet.absoluteFill, { backgroundColor: color, opacity }]} />;
}
