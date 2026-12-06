/**
 * OWNER: agent "customer-store" — Order detail: status timeline, payment
 * (transfer details + receipt upload), items, shipments, totals, address,
 * cancel, returns.
 * Params: `id` order id; `placed=1` right after checkout (success banner).
 *
 * Totals follow the web: `total` is products after the loyalty discount;
 * delivery is priced per shipment later and paid to the courier, so it is
 * listed apart and never added to the total.
 */

import { Alert, StyleSheet, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import {
  apiErrorMessage,
  Badge,
  Button,
  Card,
  Divider,
  ErrorState,
  formatDate,
  Icon,
  ListItem,
  Loading,
  Screen,
  SectionHeader,
  storeApi,
  Text,
  toast,
  useApi,
  useI18n,
  usePolling,
  useSession,
  useTheme,
  listSeparator,
} from '@montra/core';
import { useState } from 'react';
import { SignInPrompt } from '../../../src/components/SignInPrompt';
import { OrderItemRow } from '../../../src/features/store/components/OrderItemRow';
import { OrderPaymentCard } from '../../../src/features/store/components/OrderPaymentCard';
import { OrderTimeline } from '../../../src/features/store/components/OrderTimeline';
import { orderRef, toNumber, useMoney } from '../../../src/features/store/lib/format';
import { OrderReviewCard } from '../../../src/features/store/reviews/OrderReviewCard';
import { canCancelOrder, canRequestReturn, orderTone, returnTone, subOrderTone } from '../../../src/features/store/lib/status';

const inactiveSub = (s: storeApi.SubOrderStatus) => s === 'REJECTED' || s === 'CANCELLED';

export default function ShopOrdersIdScreen() {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const money = useMoney();
  const { id, placed } = useLocalSearchParams<{ id: string; placed?: string }>();
  const orderId = String(id ?? '');
  const signedIn = useSession((s) => s.status === 'signedIn');
  const { data: order, error, loading, refreshing, refresh, reload } = useApi((signal) => storeApi.getOrder(orderId, signal), [orderId, signedIn], {
    enabled: signedIn && !!orderId,
  });
  const delivered = order?.status === 'DELIVERED';
  const returns = useApi((signal) => storeApi.returnsForOrder(orderId, signal), [orderId, delivered], { enabled: signedIn && !!delivered });
  const [cancelling, setCancelling] = useState(false);

  // While a receipt is under review the admin may confirm any minute.
  usePolling(refresh, 30000, order?.depositStatus === 'RECEIPT_SUBMITTED');

  if (!signedIn) {
    return (
      <Screen padded={false}>
        <Stack.Screen options={{ title: t('store.screens.order') }} />
        <SignInPrompt />
      </Screen>
    );
  }
  if (loading) {
    return (
      <Screen padded={false}>
        <Stack.Screen options={{ title: t('store.screens.order') }} />
        <Loading />
      </Screen>
    );
  }
  if (error || !order) {
    return (
      <Screen padded={false}>
        <Stack.Screen options={{ title: t('store.screens.order') }} />
        <ErrorState error={error} onRetry={reload} />
      </Screen>
    );
  }

  const ref = orderRef(order);
  const items = order.orderItems ?? [];
  const itemsSubtotal = items.reduce((s, i) => s + toNumber(i.subtotal), 0);
  const loyaltyDiscount = toNumber(order.loyaltyDiscount);
  const subOrders = order.subOrders ?? [];
  const live = subOrders.filter((so) => !inactiveSub(so.status));
  const shipments = live.length > 0 ? live : subOrders;
  const feeState = (so: storeApi.StoreSubOrder) => {
    const inv = so.invoices?.[0]?.status;
    if (inv === 'PAID') return 'PAID';
    if (inv === 'CANCELLED' || so.status === 'CANCELLED') return 'CANCELLED';
    return 'DUE';
  };
  const shippingDue = shipments.filter((so) => so.deliveryFee != null && feeState(so) === 'DUE').reduce((s, so) => s + toNumber(so.deliveryFee), 0);
  const address = typeof order.shippingAddress === 'object' && order.shippingAddress ? order.shippingAddress : null;

  const cancel = () =>
    Alert.alert(t('store.order.cancelTitle'), t('store.order.cancelMessage'), [
      { text: t('common.no'), style: 'cancel' },
      {
        text: t('store.order.cancelConfirm'),
        style: 'destructive',
        onPress: async () => {
          setCancelling(true);
          try {
            await storeApi.cancelOrder(order.id);
            toast.success(t('store.order.cancelled'));
            await refresh();
          } catch (err) {
            toast.error(apiErrorMessage(err, t('store.order.cancelFailed')));
          } finally {
            setCancelling(false);
          }
        },
      },
    ]);

  return (
    <Screen scroll refreshing={refreshing} onRefresh={refresh}>
      <Stack.Screen options={{ title: t('store.orders.number', { ref }) }} />

      {placed === '1' ? (
        <Card style={[styles.success, { backgroundColor: theme.colors.successSoft, borderColor: theme.colors.successSoft }]}>
          <Icon name="checkmark-circle" size={32} color={theme.colors.success} />
          <View style={styles.flex}>
            <Text variant="subheading" tone="success">
              {t('store.order.placedTitle')}
            </Text>
            <Text variant="caption">{t('store.order.placedHint')}</Text>
          </View>
        </Card>
      ) : null}

      <Card style={styles.card}>
        <View style={styles.row}>
          <Text variant="heading" style={styles.flex} accessibilityRole="header">
            {t('store.orders.number', { ref })}
          </Text>
          <Badge label={t(`store.orderStatus.${order.status}`)} tone={orderTone(order.status)} />
        </View>
        <Text variant="caption">{formatDate(order.createdAt, locale, true)}</Text>
        <OrderTimeline status={order.status} />
        {order.status === 'DELIVERY_FAILED' ? (
          <Text variant="caption" tone="danger">
            {t('store.order.deliveryFailed')}
          </Text>
        ) : null}
      </Card>

      {order.status !== 'CANCELLED' ? <OrderPaymentCard order={order} onChanged={() => void refresh()} /> : null}

      <SectionHeader title={t('store.order.items', { count: items.length })} />
      <Card padded={false}>
        {items.map((i) => (
          <OrderItemRow key={i.id} line={i} currency={order.currency} />
        ))}
      </Card>

      {shipments.length > 0 ? (
        <>
          <SectionHeader title={t('store.order.shipments')} />
          <Card style={styles.card}>
            {shipments.map((so, idx) => (
              <View key={so.id} style={styles.shipment}>
                <View style={styles.row}>
                  <Text variant="label" style={styles.flex}>
                    {t('store.order.shipmentN', { n: idx + 1 })}
                  </Text>
                  <Badge label={t(`store.subOrderStatus.${so.status}`)} tone={subOrderTone(so.status)} />
                </View>
                <Text variant="caption">{t('store.order.shipmentUnits', { count: so.subOrderItems?.length ?? 0 })}</Text>
                {so.deliveryFee != null ? (
                  <Text variant="caption">
                    {t(`store.order.fee${feeState(so)}`, { amount: money(so.deliveryFee, order.currency) })}
                  </Text>
                ) : so.deliveryFeeEstimate != null ? (
                  <Text variant="caption">{t('store.estimate.shipmentLine', { amount: money(so.deliveryFeeEstimate, order.currency) })}</Text>
                ) : (
                  <Text variant="caption">{t('store.order.feePending')}</Text>
                )}
                {so.deliveredAt ? <Text variant="small">{t('store.order.deliveredOn', { date: formatDate(so.deliveredAt, locale) })}</Text> : null}
                {so.invoices?.[0] ? (
                  <Button
                    label={t('store.invoice.shippingInvoice')}
                    variant="ghost"
                    size="sm"
                    icon="receipt-outline"
                    onPress={() => router.push({ pathname: '/shop/invoice/[id]', params: { id: so.invoices![0].id } })}
                    style={styles.start}
                  />
                ) : null}
                {idx < shipments.length - 1 ? <Divider /> : null}
              </View>
            ))}
          </Card>
        </>
      ) : null}

      <SectionHeader title={t('store.order.totals')} />
      <Card style={styles.card}>
        <View style={styles.row}>
          <Text variant="body">{t('store.cart.subtotal')}</Text>
          <Text variant="bodyStrong">{money(itemsSubtotal, order.currency)}</Text>
        </View>
        {loyaltyDiscount > 0 ? (
          <View style={styles.row}>
            <Text variant="body" tone="success">
              {t('store.order.loyaltyDiscount')}
            </Text>
            <Text variant="bodyStrong" tone="success">{`− ${money(loyaltyDiscount, order.currency)}`}</Text>
          </View>
        ) : null}
        <Divider />
        <View style={styles.row}>
          <Text variant="bodyStrong">{t('store.checkout.total')}</Text>
          <Text variant="heading">{money(order.total, order.currency)}</Text>
        </View>
        <Text variant="caption">
          {shippingDue > 0 ? t('store.order.shippingDue', { amount: money(shippingDue, order.currency) }) : t('store.cart.shippingNote')}
        </Text>
      </Card>

      {address ? (
        <>
          <SectionHeader title={t('store.order.address')} />
          <Card style={styles.card}>
            <Text variant="bodyStrong">{address.fullName}</Text>
            {address.phone ? (
              <Text variant="caption" style={styles.ltr}>
                {address.phone}
              </Text>
            ) : null}
            <Text variant="body">{[address.street, address.landmark, address.city, address.governorate].filter(Boolean).join(listSeparator())}</Text>
          </Card>
        </>
      ) : null}

      {order.notes ? (
        <Card style={styles.card}>
          <Text variant="label">{t('store.cart.notes')}</Text>
          <Text variant="body">{order.notes}</Text>
        </Card>
      ) : null}

      {delivered ? <OrderReviewCard orderId={order.id} /> : null}

      {delivered ? (
        <>
          <SectionHeader title={t('store.order.returnsTitle')} />
          {(returns.data ?? []).map((r) => (
            <ListItem
              key={r.id}
              title={t('store.returns.number', { ref: r.returnNumber })}
              subtitle={formatDate(r.requestedAt, locale)}
              trailing={<Badge label={t(`store.returnStatus.${r.aggregateStatus ?? r.status}`)} tone={returnTone(r.aggregateStatus ?? r.status)} />}
              onPress={() => router.push({ pathname: '/shop/returns/[id]', params: { id: r.id } })}
            />
          ))}
          {canRequestReturn(order.status) ? (
            <Button
              label={t('store.order.requestReturn')}
              variant="outline"
              icon="return-down-back-outline"
              onPress={() => router.push({ pathname: '/shop/returns/new', params: { orderId: order.id } })}
              fullWidth
            />
          ) : null}
        </>
      ) : null}

      {/* Native invoice (PDF share); the web viewer is its secondary link. */}
      <Button
        label={t('store.order.viewInvoice')}
        variant="outline"
        icon="receipt-outline"
        onPress={() => router.push({ pathname: '/shop/invoice/[id]', params: { id: order.id, order: '1' } })}
        fullWidth
      />

      {canCancelOrder(order.status) ? (
        <Button label={t('store.order.cancel')} variant="destructive" icon="close-circle-outline" loading={cancelling} onPress={cancel} fullWidth />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  flex: { flex: 1 },
  success: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  shipment: { gap: 4 },
  ltr: { writingDirection: 'ltr', alignSelf: 'flex-start' },
  start: { alignSelf: 'flex-start' },
});
