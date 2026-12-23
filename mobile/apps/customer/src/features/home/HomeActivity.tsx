/**
 * What is in motion on the customer Home, as white cards of rows (the sideways strip hid
 * everything after the first two):
 *   NeedsReplyCard   «يحتاج ردك»: open requests with offers. The first one is open, with its
 *                    photo, best price, stage line and the screen's one primary button; the
 *                    others are compact rows. Above the needs.
 *   RunningCard      «طلباتك الجارية»: open requests still waiting for offers and store orders
 *                    that are neither delivered nor cancelled. Above the needs when nothing
 *                    waits for a reply, under them otherwise.
 *
 * Data the app already loads: GET /market/requests/mine (useRoleHome) and GET /orders.
 * States: a skeleton on the first load; nothing at all when nothing is open; a one-line
 * error with retry only when both lists failed.
 */

import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import {
  Button,
  Icon,
  SkeletonBox,
  storeApi,
  Text,
  assetUrl,
  elevation,
  formatMoney,
  inReadingOrder,
  joinList,
  useApi,
  useI18n,
  useMarketCopy,
  useTheme,
  type PartRequestSummary,
} from '@montra/core';
import { InlineMoney } from '../../components/InlineMoney';
import { Thumb } from '../../components/Thumb';
import { summaryFloor } from '../market/stage';
import { StageLine } from '../market/StageLine';
import { SectionTitle } from './HomeParts';
import type { RoleHome } from './useRoleHome';

/** Rows per card; «كل طلباتي» has the rest. */
const MAX = 3;

type Running = { kind: 'request'; item: PartRequestSummary } | { kind: 'order'; item: storeApi.StoreOrder };

export interface HomeActivityState {
  /** First load, nothing to show yet. */
  loading: boolean;
  /** Both lists failed. */
  failed: boolean;
  reply: PartRequestSummary[];
  running: Running[];
  refresh: () => Promise<unknown>;
  reload: () => void;
}

export function useHomeActivity(home: RoleHome): HomeActivityState {
  const orders = useApi((signal) => storeApi.listOrders(signal), [home.signedIn], { enabled: home.signedIn });
  const waiting = new Set(home.needsReply.map((r) => r.id));
  const running: Running[] = home.signedIn
    ? [
        ...(orders.data ?? []).filter((o) => o.status !== 'DELIVERED' && o.status !== 'CANCELLED').map((item): Running => ({ kind: 'order', item })),
        ...home.open.filter((r) => !waiting.has(r.id)).map((item): Running => ({ kind: 'request', item })),
      ]
    : [];
  const empty = !home.needsReply.length && !running.length;
  return {
    loading: home.signedIn && empty && ((home.requests.loading && !home.requests.data) || (orders.loading && !orders.data)),
    failed: home.signedIn && empty && !!home.requests.error && !!orders.error,
    reply: home.signedIn ? home.needsReply : [],
    running,
    refresh: () => (home.signedIn ? orders.refresh() : Promise.resolve()),
    reload: () => void Promise.all([home.requests.reload(), orders.reload()]),
  };
}

const openRequests = () => router.navigate('/(tabs)/requests');
const openRequest = (id: string) => router.push({ pathname: '/request/[id]', params: { id } });

/** The card above the needs: what waits for a reply, else what is running, else its loading / error line. */
export function HomeActivityTop({ home, activity }: { home: RoleHome; activity: HomeActivityState }) {
  const { t } = useI18n();
  const theme = useTheme();
  if (activity.loading) {
    return (
      <View style={styles.gap} accessibilityRole="progressbar" accessibilityLabel={t('common.a11y.loading')}>
        <SectionTitle title={t('roleHome.customer.activity.title')} />
        <SkeletonBox height={140} />
      </View>
    );
  }
  if (activity.failed) {
    return (
      <Pressable
        onPress={activity.reload}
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
  if (!activity.reply.length) return <RunningCard activity={activity} all />;

  const [first, ...rest] = activity.reply.slice(0, MAX);
  return (
    <View style={styles.gap}>
      <SectionTitle title={t('roleHome.needsReply')} action={{ label: t('roleHome.customer.allRequests'), onPress: openRequests }} />
      <View style={[{ backgroundColor: theme.colors.card, borderRadius: theme.radius.lg }, elevation(1)]}>
        <Lead item={first!} newOffers={home.newOffers[first!.id]} />
        {rest.map((r) => (
          <RequestRow key={r.id} item={r} newOffers={home.newOffers[r.id]} divided />
        ))}
      </View>
    </View>
  );
}

/** «طلباتك الجارية»; `all` adds the «كل طلباتي» link when no card above has it. */
export function RunningCard({ activity, all = false }: { activity: HomeActivityState; all?: boolean }) {
  const { t } = useI18n();
  const theme = useTheme();
  const rows = activity.running.slice(0, MAX);
  if (!rows.length) return null;
  return (
    <View style={styles.gap}>
      <SectionTitle title={t('roleHome.customer.activity.title')} action={all ? { label: t('roleHome.customer.allRequests'), onPress: openRequests } : undefined} />
      <View style={[{ backgroundColor: theme.colors.card, borderRadius: theme.radius.lg }, elevation(1)]}>
        {rows.map((e, i) =>
          e.kind === 'request' ? <RequestRow key={e.item.id} item={e.item} divided={i > 0} /> : <OrderRow key={e.item.id} order={e.item} divided={i > 0} />,
        )}
      </View>
    </View>
  );
}

/** «3 عروض» / «عرضان جديدان», and the best price in words for screen readers. */
function useOffers(item: PartRequestSummary, newOffers?: number) {
  const { t, locale } = useI18n();
  const offers = newOffers ? t('roleHome.newOffersBadge', { count: newOffers }) : t('roleHome.offersBadge', { count: item.offersCount });
  const best = item.bestPrice === null || item.bestPrice === undefined ? null : formatMoney(item.bestPrice, item.country.currency, item.country.currencyDecimals, locale);
  return { offers, best };
}

function OffersLine({ item, newOffers, size }: { item: PartRequestSummary; newOffers?: number; size: number }) {
  const { t } = useI18n();
  const { t: mt } = useMarketCopy();
  const { offers, best } = useOffers(item, newOffers);
  const text = { fontSize: size };
  if (!item.offersCount) {
    return (
      <Text variant="small" numberOfLines={1} style={text}>
        {mt('roleHome.customer.waiting')}
      </Text>
    );
  }
  return (
    <Text variant="small" tabular numberOfLines={2} style={text}>
      {best === null ? (
        offers
      ) : (
        <>
          {t(item.offersCount > 1 ? 'roleHome.customer.offersFrom' : 'roleHome.customer.offerAt', { offers })}{' '}
          <InlineMoney amount={item.bestPrice} currency={item.country.currency} decimals={item.country.currencyDecimals} size={size} />
        </>
      )}
    </Text>
  );
}

/** The first request that waits for a reply, with the screen's one primary button. */
function Lead({ item, newOffers }: { item: PartRequestSummary; newOffers?: number }) {
  const { t, locale } = useI18n();
  const { offers, best } = useOffers(item, newOffers);
  return (
    <View style={styles.lead}>
      <Pressable
        onPress={() => openRequest(item.id)}
        accessibilityRole="button"
        accessibilityLabel={joinList([item.title, offers, best], locale)}
        style={({ pressed }) => [styles.leadTop, pressed && styles.pressed]}
      >
        <Thumb uri={assetUrl(item.images?.[0])} size={56} />
        <View style={styles.flex}>
          <Text variant="subheading" numberOfLines={1}>
            {inReadingOrder(item.title, locale)}
          </Text>
          <OffersLine item={item} newOffers={newOffers} size={14} />
        </View>
      </Pressable>
      <View style={styles.leadFoot}>
        <StageLine current={summaryFloor(item)} style={styles.flex} />
        <Button label={t(item.offersCount > 1 ? 'roleHome.compare' : 'roleHome.customer.viewOffer')} onPress={() => openRequest(item.id)} />
      </View>
    </View>
  );
}

function RequestRow({ item, newOffers, divided }: { item: PartRequestSummary; newOffers?: number; divided: boolean }) {
  const { locale } = useI18n();
  const { t: mt } = useMarketCopy();
  const { offers, best } = useOffers(item, newOffers);
  return (
    <Row
      divided={divided}
      onPress={() => openRequest(item.id)}
      label={joinList([item.title, item.offersCount ? offers : mt('roleHome.customer.waiting'), best], locale)}
      thumb={<Thumb uri={assetUrl(item.images?.[0])} size={44} />}
      title={item.title}
    >
      <OffersLine item={item} newOffers={newOffers} size={13} />
    </Row>
  );
}

function OrderRow({ order, divided }: { order: storeApi.StoreOrder; divided: boolean }) {
  const { t, locale } = useI18n();
  const title = t('roleHome.customer.activity.order', { ref: order.orderNumber });
  const status = t(`store.orderStatus.${order.status}`);
  return (
    <Row
      divided={divided}
      onPress={() => router.push({ pathname: '/shop/orders/[id]', params: { id: order.id } })}
      label={joinList([title, status, formatMoney(order.total, order.currency, null, locale)], locale)}
      thumb={<Thumb uri={null} size={44} icon="bag-handle-outline" />}
      title={title}
    >
      <Text variant="small" tabular numberOfLines={1} style={styles.detail}>
        {`${status} · `}
        <InlineMoney amount={order.total} currency={order.currency} />
      </Text>
    </Row>
  );
}

function Row({ divided, onPress, label, thumb, title, children }: { divided: boolean; onPress: () => void; label: string; thumb: ReactNode; title: string; children: ReactNode }) {
  const c = useTheme().colors;
  const { locale } = useI18n();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.row, divided && { borderTopWidth: 1, borderTopColor: c.divider }, pressed && styles.pressed]}
    >
      {thumb}
      <View style={styles.flex}>
        <Text variant="bodyStrong" numberOfLines={1} style={styles.rowTitle}>
          {inReadingOrder(title, locale)}
        </Text>
        {children}
      </View>
      <Icon name="chevron-forward" size={20} color={c.tabInactive} flipRTL />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  gap: { gap: 12 },
  lead: { padding: 16, gap: 14 },
  leadTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  leadFoot: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12, minHeight: 68 },
  rowTitle: { fontWeight: '700' },
  pressed: { opacity: 0.7 },
  detail: { fontSize: 13 },
  error: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
});
