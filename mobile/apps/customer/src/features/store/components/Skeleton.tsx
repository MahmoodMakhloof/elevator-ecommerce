/**
 * OWNER: agent "customer-store".
 * Placeholder blocks shown while catalogue data loads: the layout stays put
 * when content arrives, which feels faster than a centred spinner. A gentle
 * opacity pulse (native driver) costs nothing on low-end phones.
 */

import { StyleSheet, View } from 'react-native';
import { SkeletonBox, useI18n } from '@montra/core';

export { SkeletonBox } from '@montra/core';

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

export { ListSkeleton } from '@montra/core';

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', padding: 12, gap: 12 },
  cell: { width: '47%', flexGrow: 1, gap: 8 },
  list: { padding: 16, gap: 12 },
});
