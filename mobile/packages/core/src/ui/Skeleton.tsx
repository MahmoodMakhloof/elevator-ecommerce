/**
 * Loading placeholders (v2: #EEF0F4 blocks, radius 10–12, on the #F3F4F7 canvas):
 * the layout stays put when content arrives. Gentle opacity pulse on the native
 * driver; still blocks when «reduce motion» is on.
 */

import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useI18n } from '../i18n/I18nProvider';
import { useReducedMotion } from './motion';
import { useTheme } from './theme';

/** Width as dp or a percentage string (RN DimensionValue, spelled out for the lite type check). */
type Dim = number | `${number}%`;

export function SkeletonBox({ width, height, style }: { width?: Dim; height: number; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  const reduce = useReducedMotion();
  const opacity = useRef(new Animated.Value(0.6)).current;
  useEffect(() => {
    if (reduce) {
      opacity.setValue(0.8);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.6, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity, reduce]);
  return (
    <Animated.View
      style={[{ width: width ?? '100%', height, borderRadius: height >= 60 ? theme.radius.lg : theme.radius.md, backgroundColor: theme.colors.muted, opacity }, style]}
    />
  );
}

/** Stacked rows placeholder (requests, orders, notifications…). */
export function ListSkeleton({ rows = 5, height = 76 }: { rows?: number; height?: number }) {
  const { t } = useI18n();
  return (
    <View style={styles.list} accessibilityRole="progressbar" accessibilityLabel={t('common.a11y.loading')}>
      {Array.from({ length: rows }).map((_, i) => (
        <SkeletonBox key={i} height={height} />
      ))}
    </View>
  );
}

/** Detail page placeholder: hero block, title lines, then a few content cards. */
export function DetailSkeleton({ blocks = 3 }: { blocks?: number }) {
  const { t } = useI18n();
  return (
    <View style={styles.detail} accessibilityRole="progressbar" accessibilityLabel={t('common.a11y.loading')}>
      <SkeletonBox height={180} />
      <SkeletonBox height={22} width="70%" />
      <SkeletonBox height={14} width="45%" />
      {Array.from({ length: blocks }).map((_, i) => (
        <SkeletonBox key={i} height={88} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { padding: 16, gap: 12 },
  detail: { padding: 16, gap: 12 },
});
