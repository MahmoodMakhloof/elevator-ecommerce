/**
 * Scene clock for the feature scenes (approved motion prototype
 * design/showcase, 2026-12-06), on plain React Native Animated — no
 * Reanimated / react-native-svg in the apps.
 *
 * A scene is a storyboard on ONE progress value `t` (0 → 1 over `duration`
 * ms, linear, native driver). Every element derives its opacity/transform
 * from `t` with `ramp()`/`rise()`/`pop()` at storyboard times (ms), so the
 * whole scene runs on the UI thread and costs one animation.
 *
 *  - starts when the screen gains focus (useFocusEffect), stops on blur;
 *  - `active={false}` (e.g. an off-screen carousel slide) parks it;
 *  - loops: play → hold on the last frame → restart;
 *  - «reduce motion» (AccessibilityInfo.isReduceMotionEnabled): t = 1, the
 *    final key frame, static; no loops.
 * Only transform and opacity animate.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useReducedMotion } from '../ui/motion';

export interface SceneClock {
  t: Animated.Value;
  /** Storyboard length in ms. */
  D: number;
  reduced: boolean;
  /** Restart from the beginning (tap to replay). */
  replay: () => void;
}

export interface SceneClockOptions {
  /** Pause on the last frame before looping (ms). */
  hold?: number;
  /** Play once and stay on the last frame (counters, bars). */
  once?: boolean;
  /** False parks the scene (hidden slide, not on screen). */
  active?: boolean;
}

export function useSceneClock(duration: number, { hold = 1400, once = false, active = true }: SceneClockOptions = {}): SceneClock {
  const reduced = useReducedMotion();
  const t = useRef(new Animated.Value(reduced ? 1 : 0)).current;
  const anim = useRef<Animated.CompositeAnimation | null>(null);
  const [focused, setFocused] = useState(false);
  const [nonce, setNonce] = useState(0);

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

  useEffect(() => {
    anim.current?.stop();
    if (reduced) {
      t.setValue(1);
      return;
    }
    if (!focused || !active) {
      t.setValue(0);
      return;
    }
    t.setValue(0);
    const run = Animated.timing(t, { toValue: 1, duration, easing: Easing.linear, useNativeDriver: true });
    anim.current = once
      ? run
      : Animated.loop(Animated.sequence([run, Animated.delay(hold), Animated.timing(t, { toValue: 0, duration: 0, useNativeDriver: true })]));
    anim.current.start();
    return () => anim.current?.stop();
  }, [t, duration, hold, once, active, focused, reduced, nonce]);

  const replay = useCallback(() => setNonce((n) => n + 1), []);
  return { t, D: duration, reduced, replay };
}

const clamp = 'clamp' as const;

/** Value going from `out[0]` to `out[1]` between `at` and `at + dur` (ms). */
export function ramp(c: SceneClock, at: number, dur: number, out: [number, number] = [0, 1]) {
  const a = Math.min(1, Math.max(0, at / c.D));
  const b = Math.min(1, Math.max(a + 0.0001, (at + dur) / c.D));
  return c.t.interpolate({ inputRange: [a, b], outputRange: out, extrapolate: clamp });
}

/** Several keys: `keys` in ms, `values` the value at each key (held in between when equal). */
export function keys(c: SceneClock, at: number[], values: number[]) {
  const inputRange: number[] = [];
  let last = -1;
  for (const ms of at) {
    const v = Math.max(last + 0.0001, Math.min(1, ms / c.D));
    inputRange.push(v);
    last = v;
  }
  return c.t.interpolate({ inputRange, outputRange: values, extrapolate: clamp });
}

/** Fade + rise into place at `at` (ms). */
export function rise(c: SceneClock, at: number, dist = 8, dur = 300) {
  return { opacity: ramp(c, at, dur), transform: [{ translateY: ramp(c, at, dur, [dist, 0]) }] };
}

/** Fade + scale in ("arrives") at `at` (ms), with the small overshoot of the prototype. */
export function pop(c: SceneClock, at: number, dur = 320, from = 0.6) {
  return {
    opacity: ramp(c, at, dur * 0.6),
    transform: [{ scale: keys(c, [at, at + dur * 0.7, at + dur], [from, 1.06, 1]) }],
  };
}

/** Visible only from `at` (ms), and until `until` when given. */
export function show(c: SceneClock, at: number, until?: number) {
  return until == null ? ramp(c, at, 200) : keys(c, [at, at + 200, until, until + 200], [0, 1, 1, 0]);
}

/**
 * The index of the last storyboard time passed (for things that are state,
 * not style: the current floor, a counter's text). Updates only when the
 * index changes; with reduced motion it is the last index.
 */
export function useStep(c: SceneClock, times: number[]): number {
  const last = times.length - 1;
  const [i, setI] = useState(c.reduced ? last : -1);
  const ref = useRef(i);
  useEffect(() => {
    if (c.reduced) {
      ref.current = last;
      setI(last);
      return;
    }
    const id = c.t.addListener(({ value }) => {
      const ms = value * c.D;
      let k = -1;
      for (let j = 0; j < times.length; j++) if (ms >= times[j]) k = j;
      if (k !== ref.current) {
        ref.current = k;
        setI(k);
      }
    });
    return () => c.t.removeListener(id);
    // times are static per scene
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c.t, c.D, c.reduced, last]);
  return i;
}
