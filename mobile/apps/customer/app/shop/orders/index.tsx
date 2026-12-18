/**
 * OWNER: agent "customer-store" — My store orders.
 * GET /orders returns the whole list (no paging on the API); a FlatList keeps
 * long histories smooth and the filter tabs work locally.
 */

import { useCallback, useMemo, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { router, Stack, useFocusEffect } from 'expo-router';
import { EmptyState, ErrorState, Screen, SegmentedTabs, storeApi, useApi, useI18n, useSession, useTheme } from '@montra/core';
import { SignInPrompt } from '../../../src/components/SignInPrompt';
import { OrderCard } from '../../../src/features/store/components/OrderCard';
import { ListSkeleton } from '../../../src/features/store/components/Skeleton';

type Tab = 'all' | 'active' | 'delivered' | 'cancelled';

function inTab(o: storeApi.StoreOrder, tab: Tab): boolean {
  if (tab === 'all') return true;
  if (tab === 'delivered') return o.status === 'DELIVERED';
  if (tab === 'cancelled') return o.status === 'CANCELLED';
  return o.status !== 'DELIVERED' && o.status !== 'CANCELLED';
}

export default function ShopOrdersScreen() {
  const { t } = useI18n();
  const theme = useTheme();
  const signedIn = useSession((s) => s.status === 'signedIn');
  const { data, error, loading, refreshing, refresh, reload } = useApi((signal) => storeApi.listOrders(signal), [signedIn], { enabled: signedIn });
  const [tab, setTab] = useState<Tab>('all');

  // Coming back from an order (cancelled, receipt sent) should show its new state.
  useFocusEffect(
    useCallback(() => {
      if (signedIn && data) void refresh();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [signedIn]),
  );

  const shown = useMemo(() => (data ?? []).filter((o) => inTab(o, tab)), [data, tab]);

  if (!signedIn) {
    return (
      <Screen padded={false}>
        <Stack.Screen options={{ title: t('store.screens.orders') }} />
        <SignInPrompt context="orders" message={t('store.orders.signInHint')} />
      </Screen>
    );
  }

  return (
    <Screen padded={false}>
      <Stack.Screen options={{ title: t('store.screens.orders') }} />
      <View style={styles.tabs}>
        <SegmentedTabs<Tab>
          value={tab}
          onChange={setTab}
          options={[
            { key: 'all', label: t('store.orders.tabs.all') },
            { key: 'active', label: t('store.orders.tabs.active') },
            { key: 'delivered', label: t('store.orders.tabs.delivered') },
            { key: 'cancelled', label: t('store.orders.tabs.cancelled') },
          ]}
        />
      </View>
      {loading ? (
        <ListSkeleton />
      ) : error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : (
        <FlatList
          data={shown}
          keyExtractor={(o: storeApi.StoreOrder) => o.id}
          renderItem={({ item }: { item: storeApi.StoreOrder }) => <OrderCard order={item} />}
          contentContainerStyle={styles.content}
          ItemSeparatorComponent={() => <View style={styles.sep} />}
          ListEmptyComponent={
            <EmptyState
              icon="receipt-outline"
              title={t('store.orders.empty')}
              message={t('store.orders.emptyHint')}
              action={{ label: t('store.cart.browse'), onPress: () => router.push('/shop/search'), icon: 'search' }}
            />
          }
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={theme.colors.electric} colors={[theme.colors.electric]} />}
          initialNumToRender={10}
          windowSize={9}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  tabs: { padding: 12, paddingBottom: 0 },
  content: { padding: 12, flexGrow: 1 },
  sep: { height: 12 },
});
