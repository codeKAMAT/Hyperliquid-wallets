import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, StyleSheet } from 'react-native';

/** Follows the OS "reduce motion" setting (prefers-reduced-motion on the web). */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => alive && setReduced(v), () => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  return reduced;
}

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
  return <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, { backgroundColor: color, opacity }]} />;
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
  return <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, { backgroundColor: color, opacity }]} />;
}
