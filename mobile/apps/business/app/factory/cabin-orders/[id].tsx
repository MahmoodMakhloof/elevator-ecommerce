/**
 * OWNER: agent "business-factory-shared" — Cabin order detail: build spec, money, status updates.
 * Params: `id`.
 *
 * GET /cabin/manufacturer/orders/:id serves both an order I accepted and one still
 * only offered to me (`offer` set, customer hidden). Offers get accept/decline;
 * accepted orders get the production status actions. After any failed action the
 * order is reloaded, because the usual cause is that it changed meanwhile
 * (offer expired, admin cancelled, deposit state moved).
 */

import { StyleSheet, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Card, cabinApi, DetailSkeleton, ErrorState, isApiError, Screen, Text, useApi, useI18n, useTheme } from '@montra/core';
import { BuildSpec } from '../../../src/features/factory/BuildSpec';
import { CustomerCard } from '../../../src/features/factory/CustomerCard';
import { DesignCard, SummaryCard } from '../../../src/features/factory/DesignCard';
import { MoneyCard } from '../../../src/features/factory/MoneyCard';
import { OfferActions } from '../../../src/features/factory/OfferActions';
import { OfferCountdown } from '../../../src/features/factory/OfferCountdown';
import { OrderActions } from '../../../src/features/factory/OrderActions';
import { OrderProgress } from '../../../src/features/factory/OrderProgress';
import { OrderStatusBadge } from '../../../src/features/factory/StatusBadges';

export default function FactoryCabinOrderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const orderId = String(id ?? '');
  const { t } = useI18n();
  const theme = useTheme();
  const { data: order, error, loading, refreshing, refresh, reload, setData } = useApi((signal) => cabinApi.getOrder(orderId, signal), [orderId], {
    enabled: !!orderId,
  });

  const title = order ? `#${order.orderNumber}` : t('factory.screens.cabinOrder');

  if (loading) return <Screen padded={false}><Stack.Screen options={{ title }} /><DetailSkeleton /></Screen>;
  if (error && !order) {
    const notFound = isApiError(error) && error.status === 404;
    return (
      <Screen>
        <Stack.Screen options={{ title }} />
        <ErrorState error={error} message={notFound ? t('factory.detail.notFound') : undefined} onRetry={notFound ? undefined : reload} />
      </Screen>
    );
  }
  if (!order) return null;

  const offer = order.offer;
  // The status endpoint returns the order without `offer`; keep it null (an accepted order has none).
  const onUpdated = (next: cabinApi.CabinOrder) => setData({ ...next, offer: null });

  return (
    <Screen
      scroll
      refreshing={refreshing}
      onRefresh={refresh}
      footer={
        offer ? (
          <View style={{ padding: theme.spacing.lg, gap: theme.spacing.sm }}>
            <OfferCountdown respondBy={offer.respondBy} />
            <OfferActions
              orderId={order.id}
              respondBy={offer.respondBy}
              onAccepted={(o) => setData(o)}
              onDeclined={() => router.back()}
              onStale={() => void reload()}
            />
          </View>
        ) : undefined
      }
    >
      <Stack.Screen options={{ title }} />

      <View style={styles.head}>
        <Text variant="heading" style={styles.flex}>
          {title}
        </Text>
        {offer ? null : <OrderStatusBadge status={order.status} />}
      </View>

      {offer ? (
        <Card style={[styles.banner, { backgroundColor: theme.colors.accent }]}>
          <Text variant="bodyStrong">{t('factory.offers.bannerTitle')}</Text>
          <Text variant="caption">{t('factory.offers.bannerBody')}</Text>
        </Card>
      ) : null}

      {order.status === 'CANCELLED' ? <CancellationCard order={order} /> : null}
      {order.status !== 'CANCELLED' ? <OrderProgress order={order} isOffer={!!offer} /> : null}
      {!offer ? <OrderActions order={order} onUpdated={onUpdated} onStale={() => void reload()} /> : null}

      <MoneyCard order={order} />
      <CustomerCard order={order} />
      <SummaryCard order={order} />
      <DesignCard design={order.design} />
      <BuildSpec layout={order.design.layout} />
    </Screen>
  );
}

function CancellationCard({ order }: { order: cabinApi.CabinOrder }) {
  const { t } = useI18n();
  const theme = useTheme();
  const by = order.cancelledBy ? t(`factory.cancelledBy.${['MANUFACTURER', 'ADMIN', 'CUSTOMER'].includes(order.cancelledBy) ? order.cancelledBy : 'unknown'}`) : null;
  const outcome =
    order.depositStatus === 'REFUNDED'
      ? t('factory.detail.depositRefunded')
      : order.depositStatus === 'FORFEITED'
        ? t('factory.detail.depositForfeited')
        : order.depositStatus === 'CONFIRMED' || order.depositStatus === 'RECEIPT_SUBMITTED'
          ? t('factory.detail.depositWillRefund')
          : null;
  return (
    <Card style={[styles.banner, { backgroundColor: theme.colors.dangerSoft }]}>
      <Text variant="bodyStrong" tone="danger">
        {t('factory.detail.cancellation')}
      </Text>
      {by ? <Text variant="body">{t('factory.detail.cancelledByLabel', { who: by })}</Text> : null}
      {order.cancellationReason ? <Text variant="body">{t('factory.detail.cancellationReason', { reason: order.cancellationReason })}</Text> : null}
      {outcome ? <Text variant="caption">{outcome}</Text> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  banner: { gap: 4 },
});
