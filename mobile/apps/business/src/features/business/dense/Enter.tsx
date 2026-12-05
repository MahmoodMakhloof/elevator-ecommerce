import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, type StyleProp, type ViewStyle } from 'react-native';
import { standardEasing, useReducedMotion } from '@montra/core';
import { durations } from './tokens';

/**
 * List entry (rule 11): fade + 8 px rise in 300 ms, 40 ms apart, for the first
 * six items only; later items and «reduce motion» appear at once. Answers
 * «where did this come from?» on the first paint of a list, nothing more.
 */
export function Enter({ index, children, style }: { index: number; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const reduce = useReducedMotion();
  const skip = reduce || index >= durations.staggerMax;
  const progress = useRef(new Animated.Value(skip ? 1 : 0)).current;
  useEffect(() => {
    if (skip) {
      progress.setValue(1);
      return;
    }
    const anim = Animated.timing(progress, {
      toValue: 1,
      duration: durations.enter,
      delay: index * durations.stagger,
      easing: standardEasing,
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
    // Entry only: runs once per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [skip]);
  return (
    <Animated.View style={[{ opacity: progress, transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] }, style]}>
      {children}
    </Animated.View>
  );
}
