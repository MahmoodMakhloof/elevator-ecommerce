/**
 * «سعر الفنيين»: shown when a verified technician/company gets a lower price
 * (backend pricing-engine/pro-pricing.ts sets `proPrice` + `regularPrice`).
 */

import { StyleSheet, View } from 'react-native';
import { Badge, Text, useI18n } from '@montra/core';
import { useMoney } from '../lib/format';

export function ProPriceBadge({ regularPrice }: { regularPrice: number }) {
  const { t } = useI18n();
  const money = useMoney();
  return (
    <View style={styles.row}>
      <Badge label={t('store.pro.badge')} tone="success" icon="construct-outline" />
      <Text variant="caption" style={styles.struck} accessibilityLabel={t('store.pro.regular', { price: money(regularPrice) })}>
        {money(regularPrice)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  struck: { textDecorationLine: 'line-through' },
});
