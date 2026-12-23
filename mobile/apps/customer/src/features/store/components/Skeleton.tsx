/**
 * OWNER: agent "customer-store".
 * Placeholder blocks shown while catalogue data loads: the layout stays put
 * when content arrives, which feels faster than a centred spinner. A gentle
 * opacity pulse (native driver) costs nothing on low-end phones.
 */

import { StyleSheet, View } from 'react-native';
import { SkeletonBox, useI18n } from '@montra/core';
import { ITEM_CARD_HEIGHT } from './ItemCard';

export { SkeletonBox } from '@montra/core';

/** Two-column product grid placeholder. */
export function ItemGridSkeleton({ rows = 3 }: { rows?: number }) {
  const { t } = useI18n();
  return (
    <View style={styles.grid} accessibilityRole="progressbar" accessibilityLabel={t('common.a11y.loading')}>
      {Array.from({ length: rows * 2 }).map((_, i) => (
        <View key={i} style={styles.cell}>
          <SkeletonBox height={ITEM_CARD_HEIGHT} />
        </View>
      ))}
    </View>
  );
}

export { ListSkeleton } from '@montra/core';

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 16, gap: 12 },
  cell: { width: '45%', flexGrow: 1 },
});
