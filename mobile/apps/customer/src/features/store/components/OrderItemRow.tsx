/**
 * OWNER: agent "customer-store".
 * A purchased line (order or return): photo, name, quantity × unit price.
 */

import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Text, useI18n, useTheme, type storeApi } from '@montra/core';
import { productImage, productName, useMoney } from '../lib/format';
import { ProductImage } from './ProductImage';

export function OrderItemRow({ line, currency, quantity, children }: { line: storeApi.StoreOrderItem; currency?: string; quantity?: number; children?: ReactNode }) {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const money = useMoney();
  const name = productName(line.item ?? { name: t('store.order.unknownItem') }, locale);
  const qty = quantity ?? line.quantity;
  const open = line.itemId ? () => router.push({ pathname: '/shop/item/[id]', params: { id: line.itemId ?? '' } }) : undefined;
  return (
    <View style={[styles.row, { borderBottomColor: theme.colors.border }]}>
      <Pressable onPress={open} disabled={!open} accessibilityRole="button" accessibilityLabel={name}>
        <ProductImage uri={productImage(line.item?.images)} size={56} />
      </Pressable>
      <View style={styles.body}>
        <Text variant="label" numberOfLines={2}>
          {name}
        </Text>
        <Text variant="caption">{t('store.order.lineQty', { qty, price: money(line.price, currency) })}</Text>
        {children}
      </View>
      {quantity === undefined ? <Text variant="bodyStrong">{money(line.subtotal, currency)}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  body: { flex: 1, gap: 2 },
});
