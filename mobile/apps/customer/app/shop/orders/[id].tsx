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

import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import {
  apiErrorMessage,
  Badge,
  Button,
  Card,
  Divider,
  DetailSkeleton,
  ErrorState,
  FloorIndicator,
  formatDate,
  Icon,
  ListItem,
  Modal,
  Price,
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
import { orderRef, toNumber, useMoney } from '../../../src/features/store/lib/format';
import { OrderReviewCard } from '../../../src/features/store/reviews/OrderReviewCard';
import { PaymentDueBanner } from '../../../src/components/PaymentDueBanner';
import { openSupportAbout } from '../../../src/features/support/ref';
import { canCancelOrder, canRequestReturn, returnTone, subOrderTone } from '../../../src/features/store/lib/status';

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
  const [sheet, setSheet] = useState<'shipments' | 'address' | 'returns' | null>(null);

  // While a receipt is under review the admin may confirm any minute.
  usePolling(refresh, 30000, order?.depositStatus === 'RECEIPT_SUBMITTED');

  if (!signedIn) {
    return (
      <Screen padded={false}>
        <Stack.Screen options={{ title: t('store.screens.order') }} />
        <SignInPrompt context="orders" />
      </Screen>
    );
  }
  if (loading) {
    return (
      <Screen padded={false}>
        <Stack.Screen options={{ title: t('store.screens.order') }} />
        <DetailSkeleton blocks={3} />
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

  // One primary by state: pay → the payment card carries it; in transit → track; delivered → return.
  const needsPayment = order.depositStatus === 'PENDING' || order.depositStatus === 'RECEIPT_SUBMITTED';
  const inTransit = order.status === 'SHIPPED' || order.status === 'DELIVERY_FAILED' || shipments.some((so) => so.status === 'SHIPPED');
  const primary = needsPayment || order.status === 'CANCELLED' ? null : inTransit ? (
    <Button label={t('flows.order.track')} icon="car-outline" size="lg" onPress={() => setSheet('shipments')} fullWidth />
  ) : delivered && canRequestReturn(order.status) ? (
    <Button
      label={t('store.order.requestReturn')}
      icon="return-down-back-outline"
      size="lg"
      onPress={() => router.push({ pathname: '/shop/returns/new', params: { orderId: order.id } })}
      fullWidth
    />
  ) : null;
  const c = theme.colors;
  const units = items.reduce((s, i) => s + (Number(i.quantity) || 0), 0);
  const floors = ['placed', 'confirmed', 'shipped', 'delivered'].map((k) => t(`flows.floors.order.${k}`));
  const returnsList = returns.data ?? [];

  return (
    <Screen
      scroll
      refreshing={refreshing}
      onRefresh={refresh}
      footer={primary ? <View style={[styles.footer, { backgroundColor: c.card, borderTopColor: c.divider }]}>{primary}</View> : undefined}
    >
      <Stack.Screen options={{ title: t('store.orders.number', { ref }) }} />

      {placed === '1' ? (
        <View style={[styles.notice, { backgroundColor: c.successSoft }]} accessibilityRole="alert">
          <Icon name="checkmark-circle" size={24} color={c.success} />
          <View style={styles.flex}>
            <Text variant="bodyStrong" tone="success">
              {t('store.order.placedTitle')}
            </Text>
            <Text variant="caption">{t('store.order.placedHint')}</Text>
          </View>
        </View>
      ) : null}

      {/* Hero: the order floors on navy (≤ 1/3 of the screen). */}
      <Card tone="ink" style={styles.hero}>
        <View style={styles.row}>
          <Text variant="title" tone="onInk" tabular style={styles.flex} accessibilityRole="header">
            {t('store.orders.number', { ref })}
          </Text>
          <Badge label={t(`store.orderStatus.${order.status}`)} tone={order.status === 'CANCELLED' || order.status === 'DELIVERY_FAILED' ? 'danger' : 'onInk'} />
        </View>
        <Text variant="caption" tone="onInkMuted">
          {[t('flows.order.placedOn', { date: formatDate(order.createdAt, locale) }), t('store.order.items', { count: units })].join(' · ')}
        </Text>
        {order.status !== 'CANCELLED' ? <FloorIndicator steps={floors} current={orderFloor(order.status)} variant="dark" size="md" style={styles.floors} /> : null}
      </Card>
      {order.status === 'DELIVERY_FAILED' || order.status === 'CANCELLED' ? (
        <View style={[styles.notice, { backgroundColor: c.dangerSoft }]}>
          <Icon name="alert-circle-outline" size={20} color={c.danger} />
          <Text variant="body" tone="danger" style={styles.flex}>
            {order.status === 'CANCELLED' ? t('store.orderStatus.CANCELLED') : t('store.order.deliveryFailed')}
          </Text>
        </View>
      ) : null}

      {order.status !== 'CANCELLED' ? <PaymentDueBanner dueAt={order.paymentDueAt} /> : null}
      {order.status !== 'CANCELLED' ? <OrderPaymentCard order={order} onChanged={() => void refresh()} /> : null}

      <SectionHeader title={t('store.order.items', { count: items.length })} />
      <Card padded={false}>
        {items.map((i) => (
          <OrderItemRow key={i.id} line={i} currency={order.currency} />
        ))}
      </Card>

      <Card style={styles.card}>
        <View style={styles.row}>
          <Text variant="body" tone="muted">{t('store.cart.subtotal')}</Text>
          <Price amount={itemsSubtotal} currency={order.currency} variant="bodyStrong" />
        </View>
        {loyaltyDiscount > 0 ? (
          <View style={styles.row}>
            <Text variant="body" tone="success">
              {t('store.order.loyaltyDiscount')}
            </Text>
            <Text variant="bodyStrong" tone="success" tabular style={styles.ltr}>{`− ${money(loyaltyDiscount, order.currency)}`}</Text>
          </View>
        ) : null}
        <Divider />
        <View style={styles.rowEnd}>
          <View style={styles.flex}>
            <Text variant="bodyStrong">{t('store.checkout.total')}</Text>
            <Text variant="caption" tone="muted">{t('flows.order.totalNote')}</Text>
          </View>
          <Price amount={order.total} currency={order.currency} variant="title" currencyStyle={{ fontSize: 13 }} />
        </View>
        <Text variant="caption" tone="muted">
          {shippingDue > 0 ? t('store.order.shippingDue', { amount: money(shippingDue, order.currency) }) : t('store.cart.shippingNote')}
        </Text>
      </Card>

      {/* Everything else as rows that open sheets or screens. */}
      <Card padded={false}>
        <ListItem
          leading="car-outline"
          title={t('store.order.shipments')}
          subtitle={shipments.length ? t('flows.order.shipmentsSub', { n: String(shipments.length) }) : t('flows.order.shipmentsPreparing')}
          onPress={() => setSheet('shipments')}
        />
        <Divider />
        <ListItem
          leading="location-outline"
          title={t('flows.order.addressTitle')}
          subtitle={address ? [address.street, address.city, address.governorate].filter(Boolean).join(listSeparator()) : undefined}
          onPress={() => setSheet('address')}
        />
        {delivered && returnsList.length > 0 ? (
          <>
            <Divider />
            <ListItem leading="return-down-back-outline" title={t('store.order.returnsTitle')} subtitle={t('flows.order.returnsSub', { n: String(returnsList.length) })} onPress={() => setSheet('returns')} />
          </>
        ) : null}
        <Divider />
        <ListItem
          leading="receipt-outline"
          title={t('store.order.viewInvoice')}
          subtitle={t('flows.order.invoiceSub')}
          onPress={() => router.push({ pathname: '/shop/invoice/[id]', params: { id: order.id, order: '1' } })}
        />
        <Divider />
        <ListItem leading="help-circle-outline" title={t('flows.order.help')} subtitle={t('flows.order.helpSub')} onPress={() => openSupportAbout('ORDER', order.id, t('store.orders.number', { ref }))} />
      </Card>

      {order.notes ? (
        <Card style={styles.card}>
          <Text variant="label" tone="muted">{t('store.cart.notes')}</Text>
          <Text variant="body">{order.notes}</Text>
        </Card>
      ) : null}

      {delivered ? <OrderReviewCard orderId={order.id} /> : null}

      {canCancelOrder(order.status) ? (
        <Pressable
          onPress={cancel}
          disabled={cancelling}
          accessibilityRole="button"
          accessibilityState={{ disabled: cancelling, busy: cancelling }}
          style={styles.quiet}
        >
          <Text variant="bodyStrong" tone="danger">
            {t('store.order.cancel')}
          </Text>
        </Pressable>
      ) : null}

      <Modal visible={sheet === 'shipments'} onClose={() => setSheet(null)} title={t('store.order.shipments')}>
        {shipments.length === 0 ? (
          <Text variant="body" tone="muted">{t('flows.order.shipmentsPreparing')}</Text>
        ) : (
          shipments.map((so, idx) => (
            <View key={so.id} style={styles.shipment}>
              <View style={styles.row}>
                <Text variant="bodyStrong" style={styles.flex}>
                  {t('store.order.shipmentN', { n: idx + 1 })}
                </Text>
                <Badge label={t(`store.subOrderStatus.${so.status}`)} tone={subOrderTone(so.status)} />
              </View>
              <Text variant="caption" tone="muted">{t('store.order.shipmentUnits', { count: so.subOrderItems?.length ?? 0 })}</Text>
              {so.deliveryFee != null ? (
                <Text variant="caption">{t(`store.order.fee${feeState(so)}`, { amount: money(so.deliveryFee, order.currency) })}</Text>
              ) : so.deliveryFeeEstimate != null ? (
                <Text variant="caption">{t('store.estimate.shipmentLine', { amount: money(so.deliveryFeeEstimate, order.currency) })}</Text>
              ) : (
                <Text variant="caption" tone="muted">{t('store.order.feePending')}</Text>
              )}
              {so.deliveredAt ? <Text variant="caption" tone="muted">{t('store.order.deliveredOn', { date: formatDate(so.deliveredAt, locale) })}</Text> : null}
              {so.invoices?.[0] ? (
                <Button
                  label={t('store.invoice.shippingInvoice')}
                  variant="ghost"
                  size="sm"
                  icon="receipt-outline"
                  onPress={() => {
                    setSheet(null);
                    router.push({ pathname: '/shop/invoice/[id]', params: { id: so.invoices![0].id } });
                  }}
                  style={styles.start}
                />
              ) : null}
              {idx < shipments.length - 1 ? <Divider /> : null}
            </View>
          ))
        )}
      </Modal>

      <Modal visible={sheet === 'address'} onClose={() => setSheet(null)} title={t('flows.order.addressTitle')}>
        {address ? (
          <View style={styles.card}>
            <Text variant="bodyStrong">{address.fullName}</Text>
            {address.phone ? (
              <Text variant="body" tone="muted" tabular style={styles.ltr}>
                {address.phone}
              </Text>
            ) : null}
            <Text variant="body">{[address.street, address.landmark, address.city, address.governorate].filter(Boolean).join(listSeparator())}</Text>
          </View>
        ) : (
          <Text variant="body">{String(order.shippingAddress ?? '')}</Text>
        )}
      </Modal>

      <Modal visible={sheet === 'returns'} onClose={() => setSheet(null)} title={t('store.order.returnsTitle')}>
        {returnsList.map((r, i) => (
          <View key={r.id}>
            <ListItem
              title={t('store.returns.number', { ref: r.returnNumber })}
              subtitle={formatDate(r.requestedAt, locale)}
              trailing={<Badge label={t(`store.returnStatus.${r.aggregateStatus ?? r.status}`)} tone={returnTone(r.aggregateStatus ?? r.status)} />}
              onPress={() => {
                setSheet(null);
                router.push({ pathname: '/shop/returns/[id]', params: { id: r.id } });
              }}
            />
            {i < returnsList.length - 1 ? <Divider /> : null}
          </View>
        ))}
      </Modal>
    </Screen>
  );
}

/** Index of the floor waiting now; 4 = delivered. */
function orderFloor(s: storeApi.OrderStatus): number {
  switch (s) {
    case 'PENDING':
      return 1;
    case 'CONFIRMED':
    case 'PROCESSING':
      return 2;
    case 'SHIPPED':
    case 'DELIVERY_FAILED':
      return 3;
    case 'DELIVERED':
      return 4;
    default:
      return 1;
  }
}

const styles = StyleSheet.create({
  card: { gap: 8 },
  hero: { gap: 8 },
  floors: { marginTop: 8 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  rowEnd: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 8 },
  flex: { flex: 1 },
  notice: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 12 },
  shipment: { gap: 4, paddingVertical: 8 },
  ltr: { writingDirection: 'ltr', alignSelf: 'flex-start' },
  start: { alignSelf: 'flex-start' },
  quiet: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  footer: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 16, borderTopWidth: StyleSheet.hairlineWidth },
});
