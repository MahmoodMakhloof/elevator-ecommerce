/**
 * OWNER: agent "customer-projects" — Cabin order detail and deposit payment.
 * Params: `id`
 *
 * Mirrors the web /cabin-orders/[id]: number, total, status, the escrow
 * deposit card (bank details + receipt upload while pending/under review),
 * and the frozen design snapshot (both the new `lines` and legacy `selections` shapes).
 * Also: pay the deposit from the wallet, and «استلمت الكابينة» / report a problem
 * (CabinDeliveryCard) once shipped. Progress as five floors ending «الاستلام»
 * (features/projects/cabin/floors.ts, port of the web lib/cabin/floors.ts). From shipping on: «اطلب فني للتركيب» opens the
 * open-market technician request (installation pre-selected): the factory makes
 * and ships; installation is done by the customer's own technician or company.
 * v10: «ادفع قبل …» (paymentDueAt), the remaining amount paid in cash to the
 * factory on delivery, the factory's shipping note / expected arrival, cancel
 * until a factory accepts (canCancel), and «تحتاج مساعدة؟» with the order ref.
 */

import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import {
  Button,
  Card,
  Divider,
  ErrorState,
  FloorIndicator,
  Loading,
  Price,
  Screen,
  Text,
  formatDate,
  formatMoney,
  projectsApi,
  useApi,
  useI18n,
  useTheme,
  useSession,
} from '@montra/core';
import { StatusBadge } from '../../../src/features/projects/shared/StatusBadge';
import { InfoRow } from '../../../src/features/projects/shared/InfoRow';
import { CabinDepositCard } from '../../../src/features/projects/cabin/CabinDepositCard';
import { snapshotRows } from '../../../src/features/projects/cabin/snapshot';
import { CabinDeliveryCard } from '../../../src/features/projects/cabin/CabinDeliveryCard';
import { WalletPayButton } from '../../../src/features/store/components/WalletPayButton';
import { GuestGate } from '../../../src/components/GuestGate';
import { technicianRequestHref } from '../../../src/features/services/technicianRequest';
import { PaymentDueBanner } from '../../../src/components/PaymentDueBanner';
import { CabinCancelSheet } from '../../../src/features/projects/cabin/CabinCancelSheet';
import { SupportAboutRow } from '../../../src/features/support/ref';
import { CABIN_FLOOR_KEYS, cabinFloor, cabinNeedsInstaller } from '../../../src/features/projects/cabin/floors';

export default function ProjectCabinOrdersIdScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, locale } = useI18n();
  const theme = useTheme();
  const signedIn = useSession((s) => s.status === 'signedIn');
  const { data: order, error, loading, refreshing, refresh, reload, setData } = useApi((signal) => projectsApi.cabinOrder(id, signal), [id], { enabled: signedIn && !!id });
  const [cancelOpen, setCancelOpen] = useState(false);

  const title = <Stack.Screen options={{ title: t('projects.screens.cabinOrder') }} />;
  if (!signedIn) return <Screen>{title}<GuestGate /></Screen>;
  if (loading) return <Screen>{title}<Loading /></Screen>;
  if (error || !order) return <Screen>{title}<ErrorState error={error} onRetry={reload} /></Screen>;

  const snap = order.configSnapshot ?? {};
  const dims = snap.dimensions;
  const rows = snapshotRows(snap, locale);
  const floor = cabinFloor(order);

  return (
    <Screen scroll refreshing={refreshing} onRefresh={refresh}>
      {title}
      <Card>
        <View style={{ gap: theme.spacing.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
            <Text variant="heading" selectable style={{ flex: 1, writingDirection: 'ltr', textAlign: 'left' }}>
              {order.orderNumber}
            </Text>
            <StatusBadge kind="order" status={order.status} />
          </View>
          {floor !== null ? (
            <FloorIndicator steps={CABIN_FLOOR_KEYS.map((k) => t(`projects.cabin.floors.${k}`))} current={floor} digits="latin" />
          ) : null}
          <InfoRow label={t('projects.cabin.orderedOn')} value={formatDate(order.createdAt, locale)} />
          <InfoRow label={t('projects.orders.total')} value={<Price amount={order.total} currency={order.currency} />} />
          {order.status !== 'CANCELLED' && order.remainingAmount != null && order.remainingAmount > 0 ? (
            <View style={{ gap: 2 }}>
              <InfoRow label={t('buyer.cabin.remaining')} value={<Price amount={order.remainingAmount} currency={order.currency} />} />
              <Text variant="caption" tone="muted">
                {t('buyer.cabin.remainingNote')}
              </Text>
            </View>
          ) : null}
          <InfoRow label={t('projects.cabin.payment')} value={t(`projects.status.payment.${order.paymentStatus}`)} />
          {order.shippedAt ? <InfoRow label={t('projects.cabin.shippedOn')} value={formatDate(order.shippedAt, locale)} /> : null}
          {order.shippedAt && order.shippingEta && !order.deliveredAt ? (
            <InfoRow label={t('buyer.cabin.eta')} value={formatDate(order.shippingEta, locale)} />
          ) : null}
          {order.shippedAt && order.shippingNote ? (
            <View style={{ gap: 2 }}>
              <Text variant="caption" tone="muted">
                {t('buyer.cabin.shippingNote')}
              </Text>
              <Text variant="body" selectable>
                {order.shippingNote}
              </Text>
            </View>
          ) : null}
          {order.deliveredAt ? <InfoRow label={t('projects.cabin.deliveredOn')} value={formatDate(order.deliveredAt, locale)} /> : null}
          {order.cancellationReason ? <Text variant="caption" tone="danger">{order.cancellationReason}</Text> : null}
        </View>
      </Card>

      {order.status !== 'CANCELLED' ? <PaymentDueBanner dueAt={order.paymentDueAt} /> : null}

      {/* Wallet pays (the rest of) the deposit; the transfer covers whatever is left. */}
      {order.status !== 'CANCELLED' && (order.depositStatus === 'PENDING' || order.depositStatus === 'RECEIPT_SUBMITTED') ? (
        <>
          {Number(order.walletPaidAmount ?? 0) > 0 ? (
            <Text variant="caption">{t('projects.cabin.walletPaid', { amount: formatMoney(order.walletPaidAmount ?? 0, order.currency, null, locale) })}</Text>
          ) : null}
          <WalletPayButton
            due={Math.max(0, Number(order.depositAmount) - Number(order.walletPaidAmount ?? 0))}
            currency={order.currency}
            underReview={order.depositStatus === 'RECEIPT_SUBMITTED'}
            pay={(key) => projectsApi.payCabinDepositFromWallet(order.id, undefined, key)}
            onPaid={() => void refresh()}
          />
        </>
      ) : null}
      <CabinDepositCard order={order} onUpdated={(o) => setData(o)} />
      <CabinDeliveryCard order={order} onChanged={() => void refresh()} />

      {/* The factory's job ends at delivery; installation is open market (owner decision 2026-12-06). */}
      {cabinNeedsInstaller(order.status) ? (
        <Card>
          <View style={{ gap: theme.spacing.sm }}>
            <Text variant="subheading" accessibilityRole="header">{t('projects.cabin.install.title')}</Text>
            <Text variant="caption">{t('projects.cabin.install.hint')}</Text>
            <Button
              label={t('projects.cabin.install.cta')}
              variant="electric"
              icon="construct-outline"
              onPress={() =>
                router.push(technicianRequestHref({ service: 'installation', title: t('projects.cabin.install.prefill', { number: order.orderNumber }) }))
              }
              fullWidth
            />
          </View>
        </Card>
      ) : null}

      <Card>
        <View style={{ gap: theme.spacing.sm }}>
          <Text variant="subheading" accessibilityRole="header">{t('projects.cabin.designDetails')}</Text>
          {snap.elevatorType ? <InfoRow label={t('projects.cabin.elevatorType')} value={t(`projects.cabin.type.${snap.elevatorType}`)} /> : null}
          {dims ? <InfoRow label={t('projects.cabin.dimensions')} value={t('projects.cabin.dims', { w: dims.widthMm, d: dims.depthMm, h: dims.heightMm })} /> : null}
          {rows.length ? <Divider /> : null}
          {rows.map((r, i) => (
            <View key={`${r.group}-${i}`} style={{ flexDirection: 'row', gap: theme.spacing.sm, alignItems: 'center', minHeight: 36 }}>
              <View style={{ flex: 1 }}>
                <Text variant="caption">{r.group}</Text>
                <Text variant="bodyStrong">{r.option}</Text>
              </View>
              {r.amount != null && Number(r.amount) > 0 ? <Price amount={r.amount} currency={order.currency} variant="label" /> : null}
            </View>
          ))}
        </View>
      </Card>

      {order.notes ? (
        <Card>
          <View style={{ gap: 4 }}>
            <Text variant="caption">{t('projects.cabin.notes')}</Text>
            <Text variant="body">{order.notes}</Text>
          </View>
        </Card>
      ) : null}

      <SupportAboutRow type="CABIN_ORDER" id={order.id} label={t('buyer.cabin.ref', { number: order.orderNumber })} />

      {order.canCancel ? (
        <Pressable
          onPress={() => setCancelOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={t('buyer.cabin.cancel')}
          style={{ minHeight: 48, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text variant="bodyStrong" tone="danger">
            {t('buyer.cabin.cancel')}
          </Text>
        </Pressable>
      ) : null}
      {order.canCancel ? (
        <CabinCancelSheet visible={cancelOpen} onClose={() => setCancelOpen(false)} order={order} onCancelled={(o) => setData(o)} />
      ) : null}
    </Screen>
  );
}
