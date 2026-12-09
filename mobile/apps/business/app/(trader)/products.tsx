/**
 * OWNER: agent "business-trader" — My listings with quick price/stock edit.
 *
 * GET /supplier/listings, server-paged infinite scroll (core useServerPagedList): search
 * (item name, brand, category) and the status / low-stock chip are applied by the server,
 * whose `counts` label the chips. One row's quick editor is open at a time; saves patch
 * the row in place without refetching the list.
 * «منتجاتي وأسعاري» tab: also the way to bulk pricing, item requests, coverage,
 * quote-request (market) settings, the used market (docs/UX_IA.md §2) and the portal's
 * Excel import / export (opens /dashboard/listings in the browser).
 */

import { useCallback, useRef, useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { Tabs, router, useFocusEffect } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { Chip, EmptyState, ErrorState, Icon, Screen, config, pilotApi, traderApi, useI18n, useServerPagedList, useTheme } from '@montra/core';
import { usePilot } from '../../src/features/business/usePilot';
import { ListingRow } from '../../src/features/trader/products/ListingRow';
import { LISTING_FILTERS, filterCounts, filterQuery, type ListingFilter } from '../../src/features/trader/products/listingLogic';
import { ListFooter, ListSkeleton } from '../../src/features/trader/shared/PagedListParts';
import { SearchBar } from '../../src/features/trader/shared/SearchBar';

export default function TraderProductsScreen() {
  const { t } = useI18n();
  const pilot = usePilot();
  const theme = useTheme();
  const list = useServerPagedList<traderApi.Listing, ListingFilter>(
    (q, signal) => traderApi.listListingsPage({ page: q.page, limit: q.limit, search: q.search, ...filterQuery(q.filter) }, signal),
    { initialFilter: 'all' },
  );
  const { setItems, reload } = list;
  const [expanded, setExpanded] = useState<string | null>(null);

  // Back from add / edit: pick up the new or changed listing (page 1 + counts, quietly).
  const silentRefresh = useRef(list.silentRefresh);
  silentRefresh.current = list.silentRefresh;
  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) firstFocus.current = false;
      else void silentRefresh.current();
    }, []),
  );

  const counts = filterCounts(list.counts);

  const onSaved = useCallback(
    (updated: traderApi.Listing) => setItems((prev) => prev.map((l) => (l.id === updated.id ? { ...l, ...updated } : l))),
    [setItems],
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

  const listHeader = (
    <View style={{ gap: theme.spacing.md, paddingBottom: theme.spacing.sm }}>
      <SearchBar value={list.search} onChange={list.setSearch} placeholder={t('trader.products.searchPlaceholder')} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: theme.spacing.sm }}>
        {LISTING_FILTERS.map((f) => (
          <Chip
            key={f}
            label={counts?.[f] ? `${t(`trader.products.filters.${f}`)} (${counts[f]})` : t(`trader.products.filters.${f}`)}
            selected={list.filter === f}
            onPress={() => list.setFilter(f)}
          />
        ))}
      </ScrollView>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm }}>
        <Chip label={t('trader.bulk.link')} icon="pricetags-outline" onPress={() => router.push('/trader/products/bulk')} />
        <Chip label={t('trader.screens.itemRequests')} icon="add-circle-outline" onPress={() => router.push('/trader/item-requests')} />
        <Chip label={t('trader.coverage.link')} icon="map-outline" onPress={() => router.push('/trader/coverage')} />
        <Chip label={t('trader.screens.marketSettings')} icon="options-outline" onPress={() => router.push('/trader/market-settings')} />
        {pilotApi.isSectionOpen(pilot, 'used') ? <Chip label={t('used.hub.title')} icon="swap-horizontal-outline" onPress={() => router.push('/used')} /> : null}
        {/* Excel import / export lives on the portal (desktop file work): open it there. */}
        <Chip
          label={t('trader.products.excelPortal')}
          icon="open-outline"
          onPress={() => void WebBrowser.openBrowserAsync(`${config.traderWebUrl}/dashboard/listings`).catch(() => undefined)}
        />
      </View>
    </View>
  );

  const empty = list.loading ? (
    <ListSkeleton />
  ) : list.error ? (
    <ErrorState error={list.error} onRetry={() => void reload()} />
  ) : !list.appliedSearch && counts && counts.all === 0 ? (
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
        data={list.items}
        keyExtractor={(l: traderApi.Listing) => l.id}
        renderItem={({ item }: { item: traderApi.Listing }) => (
          <ListingRow listing={item} expanded={expanded === item.id} onToggleExpand={onToggleExpand} onOpen={onOpen} onSaved={onSaved} onConflict={onConflict} />
        )}
        extraData={expanded}
        ListHeaderComponent={listHeader}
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
        windowSize={9}
        refreshControl={<RefreshControl refreshing={list.refreshing} onRefresh={() => void list.refresh()} tintColor={theme.colors.electric} colors={[theme.colors.electric]} />}
      />
    </Screen>
  );
}
