/**
 * OWNER: agent "business-factory-shared" — «طلبات الكبائن»: the full cabin-orders list.
 * Reached from «الصندوق» (type filter → full list); lives outside the factory tab
 * group, so it guards the mode itself.
 *
 * Two calls in parallel: offers awaiting my answer (GET …/orders/offered — these have
 * no manufacturerId yet, so they never appear in the orders list) and my accepted
 * orders (GET …/orders, all statuses). Status chips filter locally, like the portal,
 * so switching filters costs no request on a weak network. Offers expire, so the
 * list refreshes when the tab regains focus and every 60 s while it is focused.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, ScrollView, StyleSheet } from 'react-native';
import { Stack, router, useFocusEffect } from 'expo-router';
import { Chip, cabinApi, EmptyState, ErrorState, Loading, Screen, useApi, useI18n, usePolling, useTheme } from '@montra/core';
import { CabinOrderCard } from '../../../src/features/factory/CabinOrderCard';
import { useModeGuard } from '../../../src/lib/mode';

type Tab = 'offers' | 'active' | 'shipped' | 'delivered' | 'cancelled' | 'all';
const TABS: Tab[] = ['offers', 'active', 'shipped', 'delivered', 'cancelled', 'all'];
const TAB_STATUSES: Record<Exclude<Tab, 'offers' | 'all'>, cabinApi.CabinOrderStatus[]> = {
  // Accepting an offer lands the order in CONFIRMED; PENDING is legacy manufacturer-first orders.
  active: ['PENDING', 'CONFIRMED', 'PROCESSING'],
  shipped: ['SHIPPED'],
  delivered: ['DELIVERED'],
  cancelled: ['CANCELLED', 'DELIVERY_FAILED'],
};
const TAB_LABEL: Record<Tab, string> = {
  offers: 'factory.orders.tabOffers',
  active: 'factory.orders.tabActive',
  shipped: 'factory.orders.tabShipped',
  delivered: 'factory.orders.tabDelivered',
  cancelled: 'factory.orders.tabCancelled',
  all: 'factory.orders.tabAll',
};

type Row = { key: string; order: cabinApi.CabinOrder; respondBy?: string | null; yourPrice?: number };

export default function FactoryCabinOrdersRoute() {
  const { t } = useI18n();
  const redirect = useModeGuard('factory');
  return (
    redirect ?? (
      <>
        <Stack.Screen options={{ title: t('factory.screens.cabinOrders') }} />
        <FactoryCabinOrdersScreen />
      </>
    )
  );
}

function FactoryCabinOrdersScreen() {
  const { t } = useI18n();
  const theme = useTheme();
  const [tab, setTab] = useState<Tab | null>(null);
  const [focused, setFocused] = useState(true);
  const firstFocus = useRef(true);

  const { data, error, loading, refreshing, refresh, reload } = useApi(async (signal) => {
    const [offers, orders] = await Promise.all([cabinApi.listOffers(signal), cabinApi.listOrders(undefined, signal)]);
    return { offers, orders };
  }, []);

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      // The first focus coincides with the initial load; refetch only on returns.
      if (firstFocus.current) firstFocus.current = false;
      else void refresh();
      return () => setFocused(false);
    }, [refresh]),
  );
  usePolling(refresh, 60_000, focused && !!data);

  // Land on the offers when there are some (they expire), else on active orders.
  useEffect(() => {
    if (data && tab === null) setTab(data.offers.length > 0 ? 'offers' : 'active');
  }, [data, tab]);

  const current: Tab = tab ?? 'active';
  const counts = useMemo(() => {
    const orders = data?.orders ?? [];
    const count = (s: cabinApi.CabinOrderStatus[]) => orders.filter((o) => s.includes(o.status)).length;
    return {
      offers: data?.offers.length ?? 0,
      active: count(TAB_STATUSES.active),
      shipped: count(TAB_STATUSES.shipped),
      delivered: count(TAB_STATUSES.delivered),
      cancelled: count(TAB_STATUSES.cancelled),
      all: orders.length,
    } satisfies Record<Tab, number>;
  }, [data]);

  const rows: Row[] = useMemo(() => {
    if (!data) return [];
    if (current === 'offers') {
      return data.offers.map((o) => ({ key: `offer-${o.offerId}`, order: o.order, respondBy: o.respondBy, yourPrice: o.yourPrice }));
    }
    const list = current === 'all' ? data.orders : data.orders.filter((o) => TAB_STATUSES[current].includes(o.status));
    return list.map((o) => ({ key: o.id, order: o }));
  }, [data, current]);

  if (loading) return <Loading />;
  if (error && !data) {
    return (
      <Screen>
        <ErrorState error={error} onRetry={reload} />
      </Screen>
    );
  }

  return (
    <Screen padded={false}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bar} contentContainerStyle={[styles.chips, { padding: theme.spacing.lg }]}>
        {TABS.map((key) => {
          const label = `${t(TAB_LABEL[key])}${counts[key] ? ` (${counts[key]})` : ''}`;
          return <Chip key={key} label={label} selected={current === key} onPress={() => setTab(key)} />;
        })}
      </ScrollView>
      <FlatList
        data={rows}
        keyExtractor={(r: Row) => r.key}
        renderItem={({ item }: { item: Row }) => <CabinOrderCard order={item.order} respondBy={item.respondBy} yourPrice={item.yourPrice} />}
        contentContainerStyle={[styles.list, { paddingHorizontal: theme.spacing.lg, paddingBottom: theme.spacing.lg, gap: theme.spacing.md }]}
        refreshing={refreshing}
        onRefresh={refresh}
        ListEmptyComponent={
          current === 'offers' ? (
            <EmptyState
              icon="mail-open-outline"
              title={t('factory.orders.emptyOffers')}
              message={t('factory.orders.emptyOffersHint')}
              action={{ label: t('factory.orders.goToPrices'), onPress: () => router.push('/(factory)/catalog'), variant: 'outline' }}
            />
          ) : (
            <EmptyState icon="clipboard-outline" title={t('factory.orders.empty')} message={t('factory.orders.emptyHint')} />
          )
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  bar: { flexGrow: 0 },
  chips: { gap: 8 },
  list: { flexGrow: 1 },
});
