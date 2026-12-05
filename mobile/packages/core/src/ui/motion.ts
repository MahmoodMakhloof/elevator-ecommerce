/**
 * Motion helpers (doc «الحركة»): entry `rise` = opacity 0→1 + translateY 14→0,
 * 550 ms, ~60 ms stagger, easing cubic-bezier(.2,.8,.2,1). Plain RN Animated on the
 * native driver (no Reanimated in the apps). «Reduce motion» is always respected:
 * elements simply appear.
 */

import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing } from 'react-native';
import { motion } from './theme';

let reduced = false;
let known = false;
const listeners = new Set<(v: boolean) => void>();

function startWatching() {
  if (known) return;
  known = true;
  AccessibilityInfo.isReduceMotionEnabled()
    .then((v) => {
      reduced = v;
      listeners.forEach((l) => l(v));
    })
    .catch(() => undefined);
  try {
    AccessibilityInfo.addEventListener('reduceMotionChanged', (v) => {
      reduced = v;
      listeners.forEach((l) => l(v));
    });
  } catch {
    // Older runtimes without the event: the initial value is enough.
  }
}

/** True when the OS asks for less motion. */
export function useReducedMotion(): boolean {
  startWatching();
  const [value, setValue] = useState(reduced);
  useEffect(() => {
    listeners.add(setValue);
    setValue(reduced);
    return () => {
      listeners.delete(setValue);
    };
  }, []);
  return value;
}

/** cubic-bezier(.2,.8,.2,1). */
export const standardEasing = Easing.bezier(0.2, 0.8, 0.2, 1);

/**
 * Entry animation for the `index`-th element of a screen. Spread the result into
 * an Animated.View style: `<Animated.View style={[styles.card, useRise(2)]}>`.
 */
export function useRise(index = 0, enabled = true): { opacity: unknown; transform: Array<{ translateY: unknown }> } {
  const reduce = useReducedMotion();
  const skip = reduce || !enabled;
  const progress = useRef(new Animated.Value(skip ? 1 : 0)).current;
  useEffect(() => {
    if (skip) {
      progress.setValue(1);
      return;
    }
    const anim = Animated.timing(progress, {
      toValue: 1,
      duration: motion.riseDuration,
      delay: Math.min(index, 10) * motion.riseStagger,
      easing: standardEasing,
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
    // Runs once per mount: entry only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [skip]);
  return {
    opacity: progress,
    transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [motion.riseDistance, 0] }) }],
  };
}
