/**
 * OWNER: agent "business-trader" — Orders and sub-orders assigned to me.
 *
 * A trader's "order" is their sub-order of a customer order (GET /sub-orders/trader).
 * Server-paged infinite scroll (core useServerPagedList): search (order number, customer,
 * item) and the status tab are applied by the server; the tab counts come from the
 * server's per-status `counts`, so only the pages scrolled to are in memory.
 * Shortcut to returns. Lands on "to ship" when there is work there, otherwise on "all".
 * «طلبات المتجر»: reached from «الصندوق» (type filter → full list); lives outside the
 * trader tab group, so it guards the mode itself.
 */

import { useCallback, useRef, useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { Stack, router, useFocusEffect } from 'expo-router';
import { Chip, EmptyState, ErrorState, Icon, listSeparator, Screen, Text, traderApi, type IconName, useApi, useI18n, useServerPagedList, useTheme } from '@montra/core';
import { OrderRow } from '../../../src/features/trader/orders/OrderRow';
import { ORDER_TABS, landingTab, tabCounts, tabStatuses, type OrderTab } from '../../../src/features/trader/orders/orderLogic';
import { bucketStatuses } from '../../../src/features/trader/returns/returnLogic';
import { ListFooter, ListSkeleton } from '../../../src/features/trader/shared/PagedListParts';
import { SearchBar } from '../../../src/features/trader/shared/SearchBar';
import { useModeGuard } from '../../../src/lib/mode';

function Shortcut({ icon, label, hint, onPress, highlight }: { icon: IconName; label: string; hint?: string; onPress: () => void; highlight?: boolean }) {
  const theme = useTheme();
  const c = theme.colors;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={hint ? `${label}${listSeparator()}${hint}` : label}
      style={({ pressed }) => ({
        flex: 1,
        minHeight: 56,
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.sm,
        padding: theme.spacing.md,
        borderRadius: theme.radius.lg,
        borderWidth: 1,
        borderColor: highlight ? c.electric : c.border,
        backgroundColor: pressed ? c.muted : c.card,
      })}
    >
      <Icon name={icon} size={22} color={c.primary} />
      <View style={{ flex: 1 }}>
        <Text variant="label" numberOfLines={1}>
          {label}
        </Text>
        {hint ? (
          <Text variant="small" tone={highlight ? 'electric' : 'muted'} numberOfLines={1}>
            {hint}
          </Text>
        ) : null}
      </View>
      <Icon name="chevron-forward" size={16} color={c.textMuted} flipRTL />
    </Pressable>
  );
}

export default function TraderOrdersRoute() {
  const redirect = useModeGuard('trader');
  return redirect ?? <TraderOrdersScreen />;
}

function TraderOrdersScreen() {
  const { t } = useI18n();
  const theme = useTheme();
  const list = useServerPagedList<traderApi.TraderSubOrder, OrderTab>(
    (q, signal) => traderApi.listSubOrdersPage({ page: q.page, limit: q.limit, search: q.search, status: tabStatuses(q.filter) }, signal),
    { initialFilter: 'needsShipping', landing: (counts) => landingTab(counts) },
  );
  // Returns badge: one tiny request whose total is the "needs my reply" bucket. Failures stay silent.
  const returns = useApi(
    (signal) => traderApi.listReturnsPage({ page: 1, limit: 1, status: bucketStatuses('needsReply') }, signal),
    [],
  );
  const [now, setNow] = useState(() => Date.now());

  // Back from a detail screen where the status may have moved: page 1 and the counts again, quietly.
  const latest = useRef({ silentRefresh: list.silentRefresh, refreshReturns: returns.refresh });
  latest.current = { silentRefresh: list.silentRefresh, refreshReturns: returns.refresh };
  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) firstFocus.current = false;
      else {
        void latest.current.silentRefresh();
        void latest.current.refreshReturns();
      }
      setNow(Date.now());
    }, []),
  );

  const counts = tabCounts(list.counts);
  const needReply = returns.data?.total ?? 0;
  const openOrder = useCallback((id: string) => router.push({ pathname: '/trader/orders/[id]', params: { id } }), []);

  const header = (
    <View style={{ gap: theme.spacing.md, paddingBottom: theme.spacing.sm }}>
      <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
        <Shortcut
          icon="return-down-back-outline"
          label={t('trader.orders.shortcuts.returns')}
          hint={needReply ? t('trader.orders.shortcuts.returnsNeedReply', { count: needReply }) : undefined}
          highlight={needReply > 0}
          onPress={() => router.push('/trader/returns')}
        />
      </View>
      <SearchBar value={list.search} onChange={list.setSearch} placeholder={t('trader.orders.searchPlaceholder')} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: theme.spacing.sm }}>
        {ORDER_TABS.map((k) => (
          <Chip
            key={k}
            label={counts?.[k] ? `${t(`trader.orders.tabs.${k}`)} (${counts[k]})` : t(`trader.orders.tabs.${k}`)}
            selected={list.filter === k}
            onPress={() => list.setFilter(k)}
          />
        ))}
      </ScrollView>
    </View>
  );

  const empty = list.loading ? (
    <ListSkeleton />
  ) : list.error ? (
    <ErrorState error={list.error} onRetry={() => void list.reload()} />
  ) : list.appliedSearch ? (
    <EmptyState icon="search-outline" title={t('trader.orders.noMatchTitle')} message={t('trader.orders.noMatchHint')} />
  ) : counts && counts.all === 0 ? (
    <EmptyState
      icon="bag-handle-outline"
      title={t('trader.orders.emptyTitle')}
      message={t('trader.orders.emptyHint')}
      action={{ label: t('trader.orders.emptyAction'), onPress: () => router.push('/(trader)/products'), variant: 'outline', icon: 'pricetags-outline' }}
    />
  ) : (
    <EmptyState icon="file-tray-outline" title={t('trader.orders.emptyTabTitle')} message={t('trader.orders.emptyTabHint')} />
  );

  return (
    <Screen padded={false}>
      <Stack.Screen options={{ title: t('trader.screens.orders') }} />
      <FlatList
        data={list.items}
        keyExtractor={(o: traderApi.TraderSubOrder) => o.id}
        renderItem={({ item }: { item: traderApi.TraderSubOrder }) => <OrderRow order={item} onPress={openOrder} now={now} />}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        ListFooterComponent={<ListFooter loadingMore={list.loadingMore} moreError={list.moreError} onRetry={() => void list.loadMore()} />}
        onEndReached={() => {
          // A failed page waits for the footer's retry instead of looping on every scroll.
          if (!list.moreError) void list.loadMore();
        }}
        onEndReachedThreshold={0.5}
        contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.md, flexGrow: 1 }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        initialNumToRender={10}
        windowSize={7}
        refreshControl={
          <RefreshControl
            refreshing={list.refreshing}
            onRefresh={() => {
              setNow(Date.now());
              void list.refresh();
              void returns.refresh();
            }}
            tintColor={theme.colors.electric}
            colors={[theme.colors.electric]}
          />
        }
      />
    </Screen>
  );
}
