/**
 * OWNER: agent "business-trader" — Order detail.
 * Params: `id` — the sub-order id (a trader's «طلب» is their sub-order of a customer order).
 *
 * Actions the backend allows a trader (sub-orders.controller.ts):
 *  - ASSIGNED / ACCEPTED / RE_SCHEDULED → SHIPPED with a shipment size (PATCH …/status)
 *  - SHIPPED → DELIVERED (PATCH …/status), or report a failed delivery (POST …/delivery-failed)
 *  - SHIPPED / DELIVERY_FAILED → correct the shipment size (PATCH …/delivery-fee)
 *  - ASSIGNED / ACCEPTED → «تعذّر التوفير» with a reason (POST …/cannot-source, v10): the order
 *    goes to the next supplier (or the admin sourcing queue) and leaves my list.
 * Customer name, phone and allow-listed address are what the API exposes to the supplier for delivery.
 */

import { useState } from 'react';
import { Linking, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { Button, DetailSkeleton, Divider, ErrorState, formatDate, formatMoney, listSeparator, Price, Screen, Text, toast, traderApi, useApi, useI18n, useTheme } from '@montra/core';
import { ShipSheet } from '../../../src/features/trader/orders/ShipSheet';
import {
  canRepickSize,
  guidanceKey,
  parseFailure,
  primaryAction,
  progressSteps,
} from '../../../src/features/trader/orders/orderLogic';
import { OrderItems } from '../../../src/features/trader/orders/OrderItems';
import { ContactButtons } from '../../../src/features/trader/shared/ContactButtons';
import { PortalLink } from '../../../src/features/trader/shared/PortalLink';
import { ReasonSheet } from '../../../src/features/trader/shared/ReasonSheet';
import { InfoRow, Section } from '../../../src/features/trader/shared/Section';
import { StatusBadge } from '../../../src/features/trader/shared/StatusBadge';
import { Steps } from '../../../src/features/trader/shared/Steps';
import { formatAddress } from '../../../src/features/trader/shared/address';
import { confirmAction } from '../../../src/features/trader/shared/confirm';
import { actionErrorMessage, isConflict } from '../../../src/features/trader/shared/errors';
import { tOr } from '../../../src/features/trader/shared/tOr';
import { useErrorToast } from '../../../src/features/trader/shared/useErrorToast';

const CUR = traderApi.STORE_CURRENCY;

/** Quick reasons for «تعذّر التوفير» (sent as text; the API takes a free reason). */
const CANNOT_SOURCE_REASONS = ['OUT_OF_STOCK', 'SUPPLIER_DELAY', 'PRICE_CHANGED', 'OTHER'] as const;
type CannotSourceReason = (typeof CANNOT_SOURCE_REASONS)[number];

export default function TraderOrderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, locale } = useI18n();
  const theme = useTheme();
  const { data: order, error, loading, refreshing, refresh, reload } = useApi(() => traderApi.getSubOrder(String(id)), [id], { enabled: !!id });
  const [sheet, setSheet] = useState<'ship' | 'repick' | 'failure' | 'cannot' | null>(null);
  const [delivering, setDelivering] = useState(false);
  useErrorToast(error, !!order);

  const title = <Stack.Screen options={{ title: t('trader.screens.order') }} />;
  if (loading) return <Screen padded={false}>{title}<DetailSkeleton /></Screen>;
  if (!order) {
    return (
      <Screen padded={false}>
        {title}
        <ErrorState error={error} onRetry={reload} />
      </Screen>
    );
  }

  const action = primaryAction(order.status);
  const view = order.supplierView;
  const number = order.order?.orderNumber ?? order.orderId.slice(0, 8);
  const address = formatAddress(order.order?.shippingAddress, listSeparator(locale));
  const failure = parseFailure(order.deliveryFailureReason);
  const guidance = guidanceKey(order);
  const customerName = address?.recipientName || order.order?.user?.name || t('trader.common.customer');
  const customerPhone = address?.recipientPhone || order.order?.user?.phone || null;
  const [s1, s2, s3] = progressSteps(order.status);

  const afterAction = async (message: string) => {
    toast.success(message);
    setSheet(null);
    await refresh();
  };
  const onActionError = (err: unknown) => {
    toast.error(actionErrorMessage(err, t));
    if (isConflict(err)) {
      setSheet(null);
      void reload();
    }
  };

  const ship = async (cls: traderApi.ShippingClass) => {
    try {
      await traderApi.updateSubOrderStatus(order.id, 'SHIPPED', cls);
      await afterAction(t('trader.orders.shipped'));
    } catch (err) {
      onActionError(err);
    }
  };

  const repick = async (cls: traderApi.ShippingClass) => {
    try {
      await traderApi.repickDeliveryFee(order.id, cls);
      await afterAction(t('trader.orders.sizeUpdated'));
    } catch (err) {
      onActionError(err);
    }
  };

  const deliver = async () => {
    const collect = view?.amountToCollectFromCustomer ?? 0;
    const ok = await confirmAction({
      title: t('trader.orders.deliverTitle'),
      message: [t('trader.orders.deliverBody'), collect > 0 ? t('trader.orders.deliverCollect', { amount: formatMoney(collect, CUR, null, locale) }) : '']
        .filter(Boolean)
        .join('\n\n'),
      confirmLabel: t('trader.orders.confirmDeliver'),
    });
    if (!ok) return;
    setDelivering(true);
    try {
      await traderApi.updateSubOrderStatus(order.id, 'DELIVERED');
      await afterAction(t('trader.orders.delivered'));
    } catch (err) {
      onActionError(err);
    } finally {
      setDelivering(false);
    }
  };

  const reportFailure = async (reason: traderApi.DeliveryFailureReason | null, notes: string) => {
    if (!reason) return;
    try {
      await traderApi.reportDeliveryFailure(order.id, reason, notes || undefined);
      await afterAction(t('trader.orders.failureReported'));
    } catch (err) {
      onActionError(err);
    }
  };

  // «تعذّر التوفير»: the assigned supplier hands the order back (it leaves my list).
  const canDecline = order.status === 'ASSIGNED' || order.status === 'ACCEPTED';
  const cannotSource = async (reason: CannotSourceReason | null, notes: string) => {
    if (!reason) return;
    const label = t(`seller.cannotSource.reasons.${reason}`);
    const text = (reason === 'OTHER' ? notes : notes ? `${label}: ${notes}` : label).slice(0, 500);
    try {
      const r = await traderApi.cannotSource(order.id, text);
      toast.success(r.reassigned ? t('seller.cannotSource.doneReassigned') : t('seller.cannotSource.done'));
      setSheet(null);
      if (router.canGoBack()) router.back();
      else router.replace('/trader/orders');
    } catch (err) {
      onActionError(err);
    }
  };

  const footer =
    action === 'ship' ? (
      <View style={{ gap: theme.spacing.sm }}>
        <Button label={t('trader.orders.shipAction')} icon="cube-outline" variant="electric" size="lg" fullWidth onPress={() => setSheet('ship')} />
        {canDecline ? (
          <Button label={t('seller.cannotSource.action')} icon="close-circle-outline" variant="outline" fullWidth onPress={() => setSheet('cannot')} />
        ) : null}
      </View>
    ) : action === 'deliver' ? (
      <View style={{ gap: theme.spacing.sm }}>
        <Button label={t('trader.orders.deliverAction')} icon="checkmark-done" variant="electric" size="lg" fullWidth loading={delivering} onPress={() => void deliver()} />
        <Button label={t('trader.orders.failedAction')} icon="alert-circle-outline" variant="outline" fullWidth disabled={delivering} onPress={() => setSheet('failure')} />
      </View>
    ) : undefined;

  const timeline: Array<[string, string | null | undefined]> = [
    ['created', order.order?.createdAt],
    ['assigned', order.assignedAt],
    ['shipped', order.shippedAt],
    ['deliveryFailed', order.deliveryFailedAt],
    ['rescheduled', order.reScheduledAt],
    ['delivered', order.deliveredAt],
  ];

  return (
    <Screen scroll refreshing={refreshing} onRefresh={() => void refresh()} footer={footer}>
      <Stack.Screen options={{ title: t('trader.orders.orderNumber', { number }) }} />

      <Section>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
          <Text variant="heading" style={{ flex: 1, writingDirection: 'ltr' }} selectable>
            {`#${number}`}
          </Text>
          <StatusBadge kind="subOrder" status={order.status} />
        </View>
        <Steps
          label={t('trader.orders.progress')}
          steps={[
            { label: t('trader.orders.steps.assigned'), state: s1 },
            { label: t('trader.orders.steps.shipped'), state: s2 },
            { label: t('trader.orders.steps.delivered'), state: s3 },
          ]}
        />
        {guidance ? <Text variant="body">{t(`trader.orders.guidance.${guidance}`)}</Text> : null}
        {failure ? (
          <Text variant="caption" tone="warning">
            {t('trader.orders.failureLabel', {
              reason: tOr(t, `trader.orders.failureReasons.${failure.reason}`, failure.reason),
            })}
            {failure.notes ? ` — ${failure.notes}` : ''}
          </Text>
        ) : null}
        {order.cancellationReason ? <Text variant="caption" tone="danger">{t('trader.orders.cancellationReason', { reason: order.cancellationReason })}</Text> : null}
        {order.shippingClass ? (
          <InfoRow label={t('trader.orders.shipmentSize')} value={t(`trader.orders.shippingClasses.${order.shippingClass}`)} />
        ) : null}
        {canRepickSize(order.status) ? (
          <Button label={t('trader.orders.changeSize')} icon="resize-outline" variant="ghost" size="sm" onPress={() => setSheet('repick')} style={{ alignSelf: 'flex-start' }} />
        ) : null}
      </Section>

      <Section title={t('trader.orders.moneySection')} icon="cash-outline">
        <InfoRow label={t('trader.orders.owedToYou')} value={<Price amount={view?.amountOwedToSupplier} currency={CUR} />} />
        <Text variant="small">{t('trader.orders.owedHint')}</Text>
        <Divider />
        {view && view.amountToCollectFromCustomer > 0 ? (
          <>
            <InfoRow label={t('trader.orders.collectOnDelivery')} value={<Price amount={view.amountToCollectFromCustomer} currency={CUR} tone="warning" />} />
            {view.deliveryFee > 0 ? <Text variant="small">{t('trader.orders.deliveryFee', { amount: formatMoney(view.deliveryFee, CUR, null, locale) })}</Text> : null}
          </>
        ) : (
          <Text variant="body" tone="success">{t('trader.orders.nothingToCollect')}</Text>
        )}
        {view && view.depositHeldByPlatform > 0 ? (
          <Text variant="small">{t('trader.orders.depositHeld', { amount: formatMoney(view.depositHeldByPlatform, CUR, null, locale) })}</Text>
        ) : null}
      </Section>

      <Section title={t('trader.orders.customerSection')} icon="person-outline">
        <InfoRow label={t('trader.orders.recipient')} value={customerName} strong />
        {customerPhone ? <InfoRow label={t('trader.common.phone')} value={<Text style={{ writingDirection: 'ltr' }} selectable>{customerPhone}</Text>} /> : null}
        <ContactButtons phone={customerPhone} name={customerName} />
        {address?.line ? (
          <View style={{ gap: 4 }}>
            <Text variant="label">{t('trader.orders.deliveryAddress')}</Text>
            <Text variant="body" selectable>{address.line}</Text>
            <Button
              label={t('trader.orders.openMaps')}
              icon="map-outline"
              variant="ghost"
              size="sm"
              style={{ alignSelf: 'flex-start' }}
              onPress={() => void Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address.line)}`).catch(() => undefined)}
            />
          </View>
        ) : null}
        {address?.notes || order.order?.notes ? (
          <View style={{ gap: 4 }}>
            <Text variant="label">{t('trader.orders.customerNotes')}</Text>
            <Text variant="body" selectable>{[address?.notes, order.order?.notes].filter(Boolean).join('\n')}</Text>
          </View>
        ) : null}
      </Section>

      <Section title={t('trader.orders.itemsSection')} icon="list-outline">
        <OrderItems items={order.subOrderItems ?? []} />
        {order.assignmentReason ? (
          <Text variant="small">
            {t(
              order.assignmentReason === 'PRICED'
                ? 'trader.orders.assignedPriced'
                : order.assignmentReason === 'MANUAL'
                  ? 'trader.orders.assignedManual'
                  : 'trader.orders.assignedFallback',
            )}
          </Text>
        ) : null}
      </Section>

      <Section title={t('trader.orders.timeline')} icon="time-outline">
        {timeline
          .filter(([, at]) => !!at)
          .map(([key, at]) => (
            <InfoRow key={key} label={t(`trader.orders.timelineEvents.${key}`)} value={formatDate(at as string, locale, true)} />
          ))}
      </Section>

      <PortalLink
        path={`/dashboard/orders/${encodeURIComponent(order.id)}`}
        docs={[
          // Order details (no prices) to prepare the parcel before shipping, as on the portal.
          ...(order.status !== 'CANCELLED' && order.status !== 'REJECTED'
            ? [{ key: 'details', label: t('trader.common.printOrderDetails'), load: () => traderApi.subOrderDetailsHtml(order.id) }]
            : []),
          // The backend creates a delivery note only once the sub-order has shipped.
          ...(order.status === 'SHIPPED' || order.status === 'DELIVERED'
            ? [{ key: 'note', label: t('trader.common.printDeliveryNote'), load: () => traderApi.subOrderDeliveryNoteHtml(order.id) }]
            : []),
        ]}
      />

      <ShipSheet visible={sheet === 'ship' || sheet === 'repick'} subOrderId={order.id} current={order.shippingClass} mode={sheet === 'repick' ? 'repick' : 'ship'} onClose={() => setSheet(null)} onSubmit={sheet === 'repick' ? repick : ship} />
      <ReasonSheet<traderApi.DeliveryFailureReason>
        visible={sheet === 'failure'}
        onClose={() => setSheet(null)}
        title={t('trader.orders.failureTitle')}
        hint={t('trader.orders.failureHint')}
        reasons={traderApi.DELIVERY_FAILURE_REASONS.map((r) => ({ key: r, label: t(`trader.orders.failureReasons.${r}`) }))}
        notesRequiredFor="OTHER"
        notesLabel={t('trader.orders.failureNotes')}
        notesPlaceholder={t('trader.orders.failureNotesPlaceholder')}
        submitLabel={t('trader.orders.confirmFailure')}
        onSubmit={reportFailure}
      />
      <ReasonSheet<CannotSourceReason>
        visible={sheet === 'cannot'}
        onClose={() => setSheet(null)}
        title={t('seller.cannotSource.title')}
        hint={t('seller.cannotSource.hint')}
        reasons={CANNOT_SOURCE_REASONS.map((r) => ({ key: r, label: t(`seller.cannotSource.reasons.${r}`) }))}
        notesRequiredFor="OTHER"
        notesLabel={t('seller.cannotSource.notes')}
        notesPlaceholder={t('seller.cannotSource.notesPlaceholder')}
        submitLabel={t('seller.cannotSource.confirm')}
        destructive
        onSubmit={cannotSource}
      />
    </Screen>
  );
}
