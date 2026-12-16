import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, StyleSheet, type ViewStyle } from 'react-native';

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

/** Decelerate on arrival (ease-out-expo), and a neutral curve for state changes. No bounce. */
export const easing = { out: 'cubic-bezier(0.16, 1, 0.3, 1)', standard: 'cubic-bezier(0.2, 0, 0, 1)' } as const;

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

type EnterName = 'page' | 'pop' | 'drop' | 'slideIn' | 'appear' | 'pulse';

/**
 * Entrances for the web: `enter.page` on a page's content, `enter.pop` on a dialog,
 * `enter.drop` on a menu, `enter.slideIn` on a drawer, `enter.appear` on a loading placeholder
 * and `enter.pulse` on a skeleton. Empty on native, where the navigator animates screens.
 * The web shell's stylesheet cuts them short under prefers-reduced-motion.
 */
export const enter: Record<EnterName, ViewStyle> = WEB
  ? StyleSheet.create({
      /** A page arriving: fades in while rising 6px. The one authored moment per view. */
      page: anim({ keyframes: { from: { opacity: 0, transform: 'translateY(6px)' }, to: { opacity: 1, transform: 'translateY(0px)' } }, ms: duration.enter }),
      /** A dialog or palette: fades in from 97% scale. */
      pop: anim({ keyframes: { from: { opacity: 0, transform: 'scale(0.97)' }, to: { opacity: 1, transform: 'scale(1)' } }, ms: duration.base }),
      /** A menu or popover: drops 4px from its trigger. */
      drop: anim({ keyframes: { from: { opacity: 0, transform: 'translateY(-4px)' }, to: { opacity: 1, transform: 'translateY(0px)' } }, ms: duration.fast }),
      /** A drawer from the left edge. */
      slideIn: anim({ keyframes: { from: { transform: 'translateX(-100%)' }, to: { transform: 'translateX(0%)' } }, ms: duration.enter }),
      /**
       * A placeholder that waits 150ms before fading in, so a fast load never flashes a
       * skeleton (the loading-indicator delay from the Vercel interface guidelines).
       */
      appear: anim({ keyframes: { from: { opacity: 0 }, to: { opacity: 1 } }, ms: duration.base, delay: 150 }),
      /** A skeleton's breathing, slow enough to read as "waiting" rather than as an alert. */
      pulse: anim({ keyframes: { '0%': { opacity: 1 }, '50%': { opacity: 0.45 }, '100%': { opacity: 1 } }, ms: 1600, delay: 370, ease: 'ease-in-out', repeat: true }),
    })
  : { page: {}, pop: {}, drop: {}, slideIn: {}, appear: {}, pulse: {} };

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
