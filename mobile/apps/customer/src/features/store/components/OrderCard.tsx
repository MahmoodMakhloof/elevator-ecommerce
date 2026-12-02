/**
 * OWNER: agent "customer-store".
 * Order row for "My orders": number, date, status, total, and a payment
 * flag when a transfer is still owed (the most common reason to open it).
 */

import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Badge, Card, formatDate, Text, useI18n, type storeApi } from '@montra/core';
import { orderRef, useMoney } from '../lib/format';
import { orderTone } from '../lib/status';

function OrderCardBase({ order }: { order: storeApi.StoreOrder }) {
  const { t, locale } = useI18n();
  const money = useMoney();
  const ref = orderRef(order);
  const units = (order.orderItems ?? []).reduce((s, i) => s + (Number(i.quantity) || 0), 0);
  const owes = order.status !== 'CANCELLED' && order.depositStatus === 'PENDING';
  const status = t(`store.orderStatus.${order.status}`);
  return (
    <Card
      onPress={() => router.push({ pathname: '/shop/orders/[id]', params: { id: order.id } })}
      accessibilityLabel={t('store.orders.a11yRow', { ref, status, total: money(order.total, order.currency) })}
      style={styles.card}
    >
      <View style={styles.row}>
        <Text variant="bodyStrong" style={styles.flex}>
          {t('store.orders.number', { ref })}
        </Text>
        <Badge label={status} tone={orderTone(order.status)} />
      </View>
      <View style={styles.row}>
        <Text variant="caption" style={styles.flex}>
          {`${formatDate(order.createdAt, locale)} · ${t('store.orders.units', { count: units })}`}
        </Text>
        <Text variant="bodyStrong">{money(order.total, order.currency)}</Text>
      </View>
      {owes ? <Badge label={t('store.payment.awaitingTransfer')} tone="warning" icon="alert-circle-outline" /> : null}
      {order.depositStatus === 'RECEIPT_SUBMITTED' ? <Badge label={t('store.depositStatus.RECEIPT_SUBMITTED')} tone="primary" /> : null}
    </Card>
  );
}

export const OrderCard = memo(OrderCardBase);

const styles = StyleSheet.create({
  card: { gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
});
