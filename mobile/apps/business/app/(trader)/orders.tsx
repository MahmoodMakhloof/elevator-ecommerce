/**
 * OWNER: agent "business-trader" — Orders and sub-orders assigned to me.
 *
 * A trader's "order" is their sub-order of a customer order (GET /sub-orders/trader,
 * fetched page by page with useProgressiveList — the whole list is kept for the status counts; FlatList virtualises). Status chips
 * with counts, local search, and shortcuts to project orders and returns
 * (the More tab belongs to another agent; see CHANGE_REQUESTS.md).
 * Lands on "to ship" when there is work there, otherwise on "all".
 */

import { useCallback, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import {
  Chip,
  EmptyState,
  ErrorState,
  Icon,
  Loading,
  Screen,
  Text,
  traderApi,
  useProgressiveList,
  useI18n,
  useTheme,
  type IconName,
  listSeparator,
} from '@montra/core';
import { OrderRow } from '../../src/features/trader/orders/OrderRow';
import { ORDER_TABS, countByTab, filterOrders, type OrderTab } from '../../src/features/trader/orders/orderLogic';
import { countBuckets } from '../../src/features/trader/returns/returnLogic';
import { SearchBar } from '../../src/features/trader/shared/SearchBar';
import { useErrorToast } from '../../src/features/trader/shared/useErrorToast';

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

export default function TraderOrdersScreen() {
  const { t } = useI18n();
  const theme = useTheme();
  // Paged download (page 1 paints first, the rest follows) but the whole list stays in memory: tabs count per status.
  const { data, error, loading, refreshing, refresh, reload } = useProgressiveList((q, signal) => traderApi.listSubOrdersPage(q, signal), []);
  // Returns badge is a nice-to-have: failures stay silent (data stays undefined).
  const returns = useProgressiveList((q, signal) => traderApi.listReturnsPage(q, signal), []);
  const [tab, setTab] = useState<OrderTab | null>(null);
  const [query, setQuery] = useState('');
  const [now, setNow] = useState(() => Date.now());

  // Refresh after coming back from a detail screen where the status may have moved.
  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) firstFocus.current = false;
      else {
        void refresh();
        void returns.refresh();
      }
      setNow(Date.now());
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
  );

  useErrorToast(error, !!data);
  const all = useMemo(() => data ?? [], [data]);
  const counts = useMemo(() => countByTab(all), [all]);
  const activeTab: OrderTab = tab ?? (counts.needsShipping > 0 ? 'needsShipping' : 'all');
  const filtered = useMemo(() => filterOrders(all, activeTab, query), [all, activeTab, query]);
  const needReply = returns.data ? countBuckets(returns.data).needsReply : 0;

  const openOrder = useCallback((id: string) => router.push({ pathname: '/trader/orders/[id]', params: { id } }), []);

  const header = (
    <View style={{ gap: theme.spacing.md, paddingBottom: theme.spacing.sm }}>
      <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
        <Shortcut icon="business-outline" label={t('trader.orders.shortcuts.projects')} onPress={() => router.push('/trader/projects')} />
        <Shortcut
          icon="return-down-back-outline"
          label={t('trader.orders.shortcuts.returns')}
          hint={needReply ? t('trader.orders.shortcuts.returnsNeedReply', { count: needReply }) : undefined}
          highlight={needReply > 0}
          onPress={() => router.push('/trader/returns')}
        />
      </View>
      <SearchBar value={query} onChange={setQuery} placeholder={t('trader.orders.searchPlaceholder')} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: theme.spacing.sm }}>
        {ORDER_TABS.map((k) => (
          <Chip
            key={k}
            label={counts[k] ? `${t(`trader.orders.tabs.${k}`)} (${counts[k]})` : t(`trader.orders.tabs.${k}`)}
            selected={activeTab === k}
            onPress={() => setTab(k)}
          />
        ))}
      </ScrollView>
    </View>
  );

  if (loading) return <Screen padded={false}><Loading /></Screen>;
  if (error && !data) return <Screen padded={false}><ErrorState error={error} onRetry={reload} /></Screen>;

  const empty = !all.length ? (
    <EmptyState icon="bag-handle-outline" title={t('trader.orders.emptyTitle')} message={t('trader.orders.emptyHint')} />
  ) : query ? (
    <EmptyState icon="search-outline" title={t('trader.orders.noMatchTitle')} message={t('trader.orders.noMatchHint')} />
  ) : (
    <EmptyState icon="file-tray-outline" title={t('trader.orders.emptyTabTitle')} message={t('trader.orders.emptyTabHint')} />
  );

  return (
    <Screen padded={false}>
      <FlatList
        data={filtered}
        keyExtractor={(o: traderApi.TraderSubOrder) => o.id}
        renderItem={({ item }: { item: traderApi.TraderSubOrder }) => <OrderRow order={item} onPress={openOrder} now={now} />}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.md, flexGrow: 1 }}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={10}
        windowSize={7}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setNow(Date.now());
              void refresh();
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
