/**
 * «طلباتك الجارية» on the customer Home: one horizontal strip of what is in motion, shown
 * only when something is. Open quote requests (those with offers first: they need the
 * customer's reply) and store orders that are neither delivered nor cancelled.
 *
 * Data the app already loads: GET /market/requests/mine (useRoleHome) and GET /orders.
 * States: skeleton on the first load; nothing at all when there is nothing open (the hero
 * above is the next step); a one-line error with retry only when both lists failed.
 */

import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import {
  Badge,
  Card,
  Icon,
  Price,
  Rise,
  SkeletonBox,
  storeApi,
  Text,
  useApi,
  useI18n,
  useTheme,
  type PartRequestSummary,
} from '@montra/core';
import { orderTone } from '../store/lib/status';
import { SectionTitle } from './HomeParts';
import type { RoleHome } from './useRoleHome';

const WIDTH = 248;
const MAX = 8;

type Entry = { kind: 'request'; item: PartRequestSummary } | { kind: 'order'; item: storeApi.StoreOrder };

export function HomeActivity({ home, inset = 20 }: { home: RoleHome; inset?: number }) {
  const { t } = useI18n();
  const theme = useTheme();
  const orders = useApi((signal) => storeApi.listOrders(signal), [home.signedIn], { enabled: home.signedIn });
  if (!home.signedIn) return null;

  const waiting = new Set(home.needsReply.map((r) => r.id));
  const requests = [...home.needsReply, ...home.open.filter((r) => !waiting.has(r.id))];
  const active = (orders.data ?? []).filter((o) => o.status !== 'DELIVERED' && o.status !== 'CANCELLED');
  const entries: Entry[] = [
    ...requests.map((item): Entry => ({ kind: 'request', item })),
    ...active.map((item): Entry => ({ kind: 'order', item })),
  ].slice(0, MAX);

  const loading = (home.requests.loading && !home.requests.data) || (orders.loading && !orders.data);
  if (loading && !entries.length) {
    return (
      <View style={styles.gap} accessibilityRole="progressbar" accessibilityLabel={t('common.a11y.loading')}>
        <SectionTitle title={t('roleHome.customer.activity.title')} />
        <View style={styles.row}>
          <SkeletonBox width={WIDTH} height={96} />
          <SkeletonBox width={WIDTH} height={96} />
        </View>
      </View>
    );
  }
  if (!entries.length) {
    if (!(home.requests.error && orders.error)) return null;
    return (
      <Pressable
        onPress={() => void Promise.all([home.requests.reload(), orders.reload()])}
        accessibilityRole="button"
        accessibilityLabel={`${t('roleHome.customer.activity.failed')} ${t('roleHome.customer.activity.retry')}`}
        style={styles.error}
      >
        <Icon name="refresh-outline" size={20} color={theme.colors.actionText} />
        <Text variant="small" tone="muted" style={styles.flex}>
          {t('roleHome.customer.activity.failed')}
        </Text>
        <Text variant="label" tone="link">
          {t('roleHome.customer.activity.retry')}
        </Text>
      </Pressable>
    );
  }

  return (
    <View style={styles.gap}>
      <SectionTitle
        title={t('roleHome.customer.activity.title')}
        action={{ label: t('roleHome.all'), onPress: () => router.navigate('/(tabs)/requests') }}
      />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ marginHorizontal: -inset }}
        contentContainerStyle={[styles.rail, { paddingHorizontal: inset }]}
      >
        {entries.map((e, i) => (
          <Rise key={`${e.kind}-${e.item.id}`} index={i}>
            {e.kind === 'request' ? <RequestCard item={e.item} newOffers={home.newOffers[e.item.id]} /> : <OrderCard order={e.item} />}
          </Rise>
        ))}
      </ScrollView>
    </View>
  );
}

function RequestCard({ item, newOffers }: { item: PartRequestSummary; newOffers?: number }) {
  const { t } = useI18n();
  const badge = newOffers
    ? t('roleHome.newOffersBadge', { count: newOffers })
    : item.offersCount > 0
      ? t('roleHome.offersBadge', { count: item.offersCount })
      : t('roleHome.waitingShort');
  const hasBest = item.bestPrice !== null && item.bestPrice !== undefined;
  return (
    <Card
      onPress={() => router.push({ pathname: '/request/[id]', params: { id: item.id } })}
      accessibilityLabel={`${item.title}. ${badge}`}
      accessibilityHint={item.offersCount > 0 ? t('roleHome.compare') : undefined}
      style={styles.card}
    >
      <Text variant="label" numberOfLines={1}>
        {item.title}
      </Text>
      <View style={styles.meta}>
        <Badge label={badge} tone={item.offersCount > 0 ? 'verified' : 'neutral'} />
        {hasBest ? (
          <View style={styles.best}>
            <Text variant="small" tone="muted">
              {t('roleHome.lowest')}
            </Text>
            <Price amount={item.bestPrice} currency={item.country.currency} decimals={item.country.currencyDecimals} variant="label" />
          </View>
        ) : null}
      </View>
    </Card>
  );
}

function OrderCard({ order }: { order: storeApi.StoreOrder }) {
  const { t } = useI18n();
  const title = t('roleHome.customer.activity.order', { ref: order.orderNumber });
  const status = t(`store.orderStatus.${order.status}`);
  return (
    <Card
      onPress={() => router.push({ pathname: '/shop/orders/[id]', params: { id: order.id } })}
      accessibilityLabel={`${title}. ${status}`}
      style={styles.card}
    >
      <Text variant="label" numberOfLines={1}>
        {title}
      </Text>
      <View style={styles.meta}>
        <Badge label={status} tone={orderTone(order.status)} />
        <Price amount={order.total} currency={order.currency} variant="label" />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  gap: { gap: 12 },
  row: { flexDirection: 'row', gap: 12, overflow: 'hidden' },
  rail: { gap: 12, paddingBottom: 8 },
  card: { width: WIDTH, minHeight: 96, gap: 12, justifyContent: 'space-between' },
  meta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  best: { flexDirection: 'row', alignItems: 'baseline', gap: 4 },
  error: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
});
