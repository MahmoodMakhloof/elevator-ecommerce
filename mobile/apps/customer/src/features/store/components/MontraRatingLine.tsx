/**
 * «تقييم عملاء مونترا»: Montra's service rating as a whole (order reviews), not
 * this product's — the copy says so. Hidden below the minimum review count or
 * when the summary fails to load (non-critical). Web twin: components/trust/MontraRatingLine.
 */

import { StyleSheet, View } from 'react-native';
import { Stars, Text, storeApi, useApi, useI18n } from '@montra/core';

export function MontraRatingLine() {
  const { t } = useI18n();
  const { data } = useApi((signal) => storeApi.reviewSummary(signal), []);
  if (!storeApi.hasPublicRating(data)) return null;
  return (
    <View
      style={styles.row}
      accessible
      accessibilityLabel={t('store.item.montraRatingA11y', { rating: data.average.toFixed(1), count: data.count })}
    >
      <Stars rating={data.average} size={16} />
      <Text variant="label" tabular>
        {data.average.toFixed(1)}
      </Text>
      <Text variant="small" tone="muted" style={styles.flex}>
        {t('store.item.montraRating', { count: data.count })}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 24 },
  flex: { flexShrink: 1 },
});
