/**
 * OWNER: agent "customer-store".
 * Order row for "My orders": what was bought (the first product's photo and name, «و 2 غيرها»),
 * where it stands, the total, and a payment flag when a transfer is still owed (the most
 * common reason to open it). The number and the date come after.
 */

import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Badge, Card, formatDate, inReadingOrder, Price, Text, useI18n, type storeApi } from '@montra/core';
import { orderRef, productImage, productName, useMoney } from '../lib/format';
import { orderTone } from '../lib/status';
import { ProductImage } from './ProductImage';

function OrderCardBase({ order }: { order: storeApi.StoreOrder }) {
  const { t, locale } = useI18n();
  const money = useMoney();
  const ref = orderRef(order);
  const lines = order.orderItems ?? [];
  const first = productName(lines[0]?.item, locale);
  const number = t('store.orders.number', { ref });
  const title = !first ? number : lines.length > 1 ? t('nav.orders.andMore', { name: first, count: lines.length - 1 }) : first;
  const owes = order.status !== 'CANCELLED' && order.depositStatus === 'PENDING';
  const status = t(`store.orderStatus.${order.status}`);
  return (
    <Card
      onPress={() => router.push({ pathname: '/shop/orders/[id]', params: { id: order.id } })}
      accessibilityLabel={`${title}. ${t('store.orders.a11yRow', { ref, status, total: money(order.total, order.currency) })}`}
      padded={false}
      style={styles.card}
    >
      <ProductImage uri={productImage(lines[0]?.item?.images)} size={64} />
      <View style={styles.body}>
        <Text variant="bodyStrong" numberOfLines={2} style={styles.title}>
          {inReadingOrder(title, locale)}
        </Text>
        <Text variant="small" tone="muted" numberOfLines={1} style={styles.detail}>
          {inReadingOrder([first ? number : null, formatDate(order.createdAt, locale)].filter(Boolean).join(' · '), locale)}
        </Text>
        <View style={styles.row}>
          <Badge label={owes ? t('store.payment.awaitingTransfer') : order.depositStatus === 'RECEIPT_SUBMITTED' ? t('store.depositStatus.RECEIPT_SUBMITTED') : status} tone={owes ? 'warning' : orderTone(order.status)} />
          <Price amount={order.total} currency={order.currency} variant="bodyStrong" style={styles.total} currencyStyle={styles.currency} />
        </View>
      </View>
    </Card>
  );
}

export const OrderCard = memo(OrderCardBase);

const styles = StyleSheet.create({
  card: { flexDirection: 'row', gap: 12, padding: 12 },
  body: { flex: 1, minWidth: 0, gap: 4 },
  title: { fontSize: 15, lineHeight: 22 },
  detail: { fontSize: 13 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  total: { fontWeight: '700' },
  currency: { fontSize: 12 },
});
