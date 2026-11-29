/**
 * OWNER: agent "business-trader" — My listings with quick price/stock edit.
 *
 * GET /supplier/listings is fetched page by page (useProgressiveList: page 1 paints
 * first) and kept whole, so search and filter counts run locally; FlatList virtualises. One row's quick editor is open
 * at a time; saves patch the row in place without refetching the list.
 */

import { useCallback, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { Tabs, router, useFocusEffect } from 'expo-router';
import { Chip, EmptyState, ErrorState, Icon, Loading, Screen, Text, traderApi, useI18n, useProgressiveList, useTheme } from '@montra/core';
import { ListingRow } from '../../src/features/trader/products/ListingRow';
import { LISTING_FILTERS, countFilters, filterListings, type ListingFilter } from '../../src/features/trader/products/listingLogic';
import { SearchBar } from '../../src/features/trader/shared/SearchBar';
import { useErrorToast } from '../../src/features/trader/shared/useErrorToast';

export default function TraderProductsScreen() {
  const { t } = useI18n();
  const theme = useTheme();
  const { data, error, loading, refreshing, refresh, reload, setData } = useProgressiveList((q, signal) => traderApi.listListingsPage(q, signal), []);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<ListingFilter>('all');
  const [expanded, setExpanded] = useState<string | null>(null);
  useErrorToast(error, !!data);

  // Back from add / edit: pick up the new or changed listing.
  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) firstFocus.current = false;
      else void refresh();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
  );

  const all = useMemo(() => data ?? [], [data]);
  const counts = useMemo(() => countFilters(all), [all]);
  const filtered = useMemo(() => filterListings(all, filter, query), [all, filter, query]);

  const onSaved = useCallback(
    (updated: traderApi.Listing) => setData((prev) => prev?.map((l) => (l.id === updated.id ? { ...l, ...updated } : l))),
    [setData],
  );
  const onToggleExpand = useCallback((id: string) => setExpanded((cur) => (cur === id ? null : id)), []);
  const onOpen = useCallback((id: string) => router.push({ pathname: '/trader/products/[id]', params: { id } }), []);
  const onConflict = useCallback(() => void reload(), [reload]);

  const headerButton = (
    <Tabs.Screen
      options={{
        headerRight: () => (
          <Pressable
            onPress={() => router.push('/trader/products/new')}
            accessibilityRole="button"
            accessibilityLabel={t('trader.products.add')}
            hitSlop={8}
            style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center', marginEnd: 4 }}
          >
            <Icon name="add-circle-outline" size={26} color={theme.colors.electric} />
          </Pressable>
        ),
      }}
    />
  );

  if (loading) return <Screen padded={false}>{headerButton}<Loading /></Screen>;
  if (error && !data) return <Screen padded={false}>{headerButton}<ErrorState error={error} onRetry={reload} /></Screen>;

  const listHeader = (
    <View style={{ gap: theme.spacing.md, paddingBottom: theme.spacing.sm }}>
      <SearchBar value={query} onChange={setQuery} placeholder={t('trader.products.searchPlaceholder')} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: theme.spacing.sm }}>
        {LISTING_FILTERS.map((f) => (
          <Chip
            key={f}
            label={counts[f] ? `${t(`trader.products.filters.${f}`)} (${counts[f]})` : t(`trader.products.filters.${f}`)}
            selected={filter === f}
            onPress={() => setFilter(f)}
          />
        ))}
      </ScrollView>
      <Pressable onPress={() => router.push('/trader/item-requests')} accessibilityRole="link" accessibilityLabel={t('trader.products.itemRequestsLink')} style={{ minHeight: 40, justifyContent: 'center' }}>
        <Text variant="label" tone="electric">
          {t('trader.products.itemRequestsLink')}
        </Text>
      </Pressable>
    </View>
  );

  const empty = !all.length ? (
    <EmptyState
      icon="cube-outline"
      title={t('trader.products.emptyTitle')}
      message={t('trader.products.emptyHint')}
      action={{ label: t('trader.products.add'), onPress: () => router.push('/trader/products/new'), icon: 'add' }}
    />
  ) : (
    <EmptyState icon="search-outline" title={t('trader.products.noMatchTitle')} message={t('trader.products.noMatchHint')} />
  );

  return (
    <Screen padded={false}>
      {headerButton}
      <FlatList
        data={filtered}
        keyExtractor={(l: traderApi.Listing) => l.id}
        renderItem={({ item }: { item: traderApi.Listing }) => (
          <ListingRow listing={item} expanded={expanded === item.id} onToggleExpand={onToggleExpand} onOpen={onOpen} onSaved={onSaved} onConflict={onConflict} />
        )}
        extraData={expanded}
        ListHeaderComponent={listHeader}
        ListEmptyComponent={empty}
        contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.md, flexGrow: 1 }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        initialNumToRender={10}
        windowSize={9}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={theme.colors.electric} colors={[theme.colors.electric]} />}
      />
    </Screen>
  );
}
