/**
 * «سعر الفنيين» / «سعر الشركات»: shown when a verified technician/company gets
 * Montra's pro discount (backend pricing-engine/pro-discount.ts sets
 * `proDiscountType` + `regularPrice`), with the regular price struck through.
 */

import { StyleSheet, View } from 'react-native';
import { Badge, Text, useI18n } from '@montra/core';
import { useMoney } from '../lib/format';

export function ProDiscountBadge({
  regularPrice,
  type,
}: {
  regularPrice: number;
  type: 'TECHNICIAN' | 'COMPANY';
}) {
  const { t } = useI18n();
  const money = useMoney();
  return (
    <View style={styles.row}>
      <Badge label={t(type === 'COMPANY' ? 'store.pro.companyBadge' : 'store.pro.badge')} tone="success" icon="construct-outline" />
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
