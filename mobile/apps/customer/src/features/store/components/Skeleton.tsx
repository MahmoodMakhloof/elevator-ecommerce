/**
 * OWNER: agent "customer-store".
 * Placeholder blocks shown while catalogue data loads: the layout stays put
 * when content arrives, which feels faster than a centred spinner. A gentle
 * opacity pulse (native driver) costs nothing on low-end phones.
 */

import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useI18n, useTheme } from '@montra/core';

/** Width as dp or a percentage string (RN DimensionValue, spelled out for the lite type check). */
type Dim = number | `${number}%`;

export function SkeletonBox({ width, height, style }: { width?: Dim; height: number; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  const opacity = useRef(new Animated.Value(0.6)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.6, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);
  return (
    <Animated.View
      style={[{ width: width ?? '100%', height, borderRadius: theme.radius.md, backgroundColor: theme.colors.muted, opacity }, style]}
    />
  );
}

/** Two-column product grid placeholder. */
export function ItemGridSkeleton({ rows = 3 }: { rows?: number }) {
  const { t } = useI18n();
  return (
    <View style={styles.grid} accessibilityRole="progressbar" accessibilityLabel={t('common.a11y.loading')}>
      {Array.from({ length: rows * 2 }).map((_, i) => (
        <View key={i} style={styles.cell}>
          <SkeletonBox height={140} />
          <SkeletonBox height={14} width="85%" />
          <SkeletonBox height={14} width="50%" />
        </View>
      ))}
    </View>
  );
}

/** Stacked rows placeholder (orders, returns, transactions). */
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

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', padding: 12, gap: 12 },
  cell: { width: '47%', flexGrow: 1, gap: 8 },
  list: { padding: 16, gap: 12 },
});
