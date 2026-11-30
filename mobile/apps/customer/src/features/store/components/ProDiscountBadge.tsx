/**
 * «سعر الفنيين» / «سعر الشركات»: shown when a verified technician/company gets
 * Montra's pro discount (backend pricing-engine/pro-discount.ts sets
 * `proDiscountType` + `regularPrice`), with the regular price struck through.
 * One source for the item screen, the catalogue cards, the cart and checkout.
 * Pieces are exported for tight layouts (the fixed-height grid card).
 */

import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Badge, Text, useI18n } from '@montra/core';
import { useMoney } from '../lib/format';

export type ProDiscountType = 'TECHNICIAN' | 'COMPANY';

/** The pro info of a priced item/line, only when its price really is lower. */
export function proOf(x: { finalPrice?: number; price?: number; regularPrice?: number; proDiscountType?: ProDiscountType }): {
  regularPrice: number;
  type: ProDiscountType;
} | null {
  const price = Number(x.finalPrice ?? x.price) || 0;
  if (!x.proDiscountType || typeof x.regularPrice !== 'number') return null;
  if (!(price > 0) || !(x.regularPrice > price)) return null;
  return { regularPrice: x.regularPrice, type: x.proDiscountType };
}

/** Just the badge. */
export function ProBadge({ type, style }: { type: ProDiscountType; style?: StyleProp<ViewStyle> }) {
  const { t } = useI18n();
  return <Badge label={t(type === 'COMPANY' ? 'store.pro.companyBadge' : 'store.pro.badge')} tone="success" icon="construct-outline" style={style} />;
}

/** The regular price, struck through (with a spoken label). */
export function StruckRegularPrice({ regularPrice }: { regularPrice: number }) {
  const { t } = useI18n();
  const money = useMoney();
  return (
    <Text variant="caption" numberOfLines={1} style={styles.struck} accessibilityLabel={t('store.pro.regular', { price: money(regularPrice) })}>
      {money(regularPrice)}
    </Text>
  );
}

export function ProDiscountBadge({ regularPrice, type }: { regularPrice: number; type: ProDiscountType }) {
  return (
    <View style={styles.row}>
      <ProBadge type={type} />
      <StruckRegularPrice regularPrice={regularPrice} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  struck: { textDecorationLine: 'line-through' },
});
