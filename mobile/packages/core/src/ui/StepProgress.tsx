/**
 * Onboarding progress (A-Phone … A-Verify): N equal 4 px segments, done ones in
 * `action`, the rest in `border`. One accessible element: «الخطوة 2 من 4».
 * A newly completed segment fills in 200 ms (state change), instantly with «reduce motion».
 */

import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useI18n } from '../i18n/I18nProvider';
import { standardEasing, useReducedMotion } from './motion';
import { useTheme } from './theme';

export interface StepProgressProps {
  /** 1-based current step (segments 1..step are filled). */
  step: number;
  total: number;
  style?: StyleProp<ViewStyle>;
}

export function StepProgress({ step, total, style }: StepProgressProps) {
  const { t } = useI18n();
  return (
    <View
      style={[styles.row, style]}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={t('common.steps.of', { n: step, total })}
      accessibilityValue={{ min: 0, max: total, now: step }}
    >
      {Array.from({ length: total }, (_, i) => (
        <Segment key={i} filled={i < step} />
      ))}
    </View>
  );
}

function Segment({ filled }: { filled: boolean }) {
  const theme = useTheme();
  const reduce = useReducedMotion();
  const fill = useRef(new Animated.Value(filled ? 1 : 0)).current;
  useEffect(() => {
    if (reduce) {
      fill.setValue(filled ? 1 : 0);
      return;
    }
    const anim = Animated.timing(fill, { toValue: filled ? 1 : 0, duration: 200, easing: standardEasing, useNativeDriver: true });
    anim.start();
    return () => anim.stop();
  }, [fill, filled, reduce]);
  return (
    <View style={[styles.segment, { backgroundColor: theme.colors.border }]}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: theme.colors.action, opacity: fill }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8 },
  segment: { flex: 1, height: 4, borderRadius: 2, overflow: 'hidden' },
});
