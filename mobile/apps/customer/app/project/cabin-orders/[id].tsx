/**
 * OWNER: agent "customer-projects" — Cabin order detail and deposit payment.
 * Params: `id`
 *
 * Mirrors the web /cabin-orders/[id]: number, total, status, the escrow
 * deposit card (bank details + receipt upload while pending/under review),
 * and the frozen design snapshot (both the new `lines` and legacy `selections` shapes).
 * Also: pay the deposit from the wallet, and «استلمت الكابينة» / report a problem
 * (CabinDeliveryCard) once shipped.
 */

import { Stack, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import {
  Card,
  Divider,
  ErrorState,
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

export default function ProjectCabinOrdersIdScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, locale } = useI18n();
  const theme = useTheme();
  const signedIn = useSession((s) => s.status === 'signedIn');
  const { data: order, error, loading, refreshing, refresh, reload, setData } = useApi((signal) => projectsApi.cabinOrder(id, signal), [id], { enabled: signedIn && !!id });

  const title = <Stack.Screen options={{ title: t('projects.screens.cabinOrder') }} />;
  if (!signedIn) return <Screen>{title}<GuestGate /></Screen>;
  if (loading) return <Screen>{title}<Loading /></Screen>;
  if (error || !order) return <Screen>{title}<ErrorState error={error} onRetry={reload} /></Screen>;

  const snap = order.configSnapshot ?? {};
  const dims = snap.dimensions;
  const rows = snapshotRows(snap, locale);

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
          <InfoRow label={t('projects.cabin.orderedOn')} value={formatDate(order.createdAt, locale)} />
          <InfoRow label={t('projects.orders.total')} value={<Price amount={order.total} currency={order.currency} />} />
          <InfoRow label={t('projects.cabin.payment')} value={t(`projects.status.payment.${order.paymentStatus}`)} />
          {order.shippedAt ? <InfoRow label={t('projects.cabin.shippedOn')} value={formatDate(order.shippedAt, locale)} /> : null}
          {order.deliveredAt ? <InfoRow label={t('projects.cabin.deliveredOn')} value={formatDate(order.deliveredAt, locale)} /> : null}
          {order.cancellationReason ? <Text variant="caption" tone="danger">{order.cancellationReason}</Text> : null}
        </View>
      </Card>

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
    </Screen>
  );
}
