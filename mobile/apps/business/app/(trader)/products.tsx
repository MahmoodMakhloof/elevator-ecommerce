/**
 * OWNER: agent "business-trader" — My listings with quick price/stock edit.
 *
 * GET /supplier/listings, server-paged infinite scroll (core useServerPagedList): search
 * (item name, brand, category) and the status / low-stock chip are applied by the server,
 * whose `counts` label the chips. One row's quick editor is open at a time; saves patch
 * the row in place without refetching the list.
 *
 * The products come first: one compact row each in one card, under the search and the chips.
 * «+ منتج» is the header's one primary; the tools used now and then (item requests, coverage,
 * quote-request settings, the used market, docs/UX_IA.md §2, and the portal's Excel sheet,
 * which opens /dashboard/listings in the browser) sit behind «…» beside it, and bulk pricing
 * is the link over the list.
 */

import { useCallback, useRef, useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Tabs, router, useFocusEffect, type Href } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import {
  Chip,
  EmptyState,
  ErrorState,
  Icon,
  ListItem,
  Modal,
  Screen,
  SearchField,
  Text,
  config,
  pilotApi,
  traderApi,
  useI18n,
  useServerPagedList,
  useTheme,
  type IconName,
} from '@montra/core';
import { usePilot } from '../../src/features/business/usePilot';
import { ListingRow } from '../../src/features/trader/products/ListingRow';
import { LISTING_FILTERS, filterCounts, filterQuery, type ListingFilter } from '../../src/features/trader/products/listingLogic';
import { ListFooter, ListSkeleton } from '../../src/features/trader/shared/PagedListParts';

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
  const [menu, setMenu] = useState(false);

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

  const c = theme.colors;
  const openTool = (href: Href) => {
    setMenu(false);
    router.push(href);
  };
  const tools: Array<{ key: string; label: string; icon: IconName; onPress: () => void }> = [
    { key: 'requests', label: t('trader.screens.itemRequests'), icon: 'add-circle-outline', onPress: () => openTool('/trader/item-requests') },
    { key: 'coverage', label: t('trader.coverage.link'), icon: 'map-outline', onPress: () => openTool('/trader/coverage') },
    { key: 'settings', label: t('trader.screens.marketSettings'), icon: 'options-outline', onPress: () => openTool('/trader/market-settings') },
    ...(pilotApi.isSectionOpen(pilot, 'used')
      ? [{ key: 'used', label: t('used.hub.title'), icon: 'swap-horizontal-outline' as IconName, onPress: () => openTool('/used' as Href) }]
      : []),
    // Excel import / export lives on the portal (desktop file work): open it there.
    {
      key: 'excel',
      label: t('trader.products.excelPortal'),
      icon: 'open-outline',
      onPress: () => {
        setMenu(false);
        void WebBrowser.openBrowserAsync(`${config.traderWebUrl}/dashboard/listings`).catch(() => undefined);
      },
    },
  ];

  const header = (
    <Tabs.Screen
      options={{
        headerTitle: t('trader.products.title'),
        // Two buttons at the end: a centred title (iOS) would have no room left.
        headerTitleAlign: 'left',
        headerRight: () => (
          <View style={styles.actions}>
            <Pressable
              onPress={() => setMenu(true)}
              accessibilityRole="button"
              accessibilityLabel={t('trader.products.more')}
              hitSlop={4}
              style={({ pressed }) => [styles.more, { borderRadius: theme.radius.md, borderColor: c.borderStrong, backgroundColor: pressed ? c.background : c.card }]}
            >
              <Icon name="ellipsis-horizontal" size={20} color={c.text} />
            </Pressable>
            <Pressable
              onPress={() => router.push('/trader/products/new')}
              accessibilityRole="button"
              accessibilityLabel={t('trader.products.add')}
              hitSlop={4}
              style={({ pressed }) => [styles.add, { borderRadius: theme.radius.md, backgroundColor: c.action, opacity: pressed ? 0.9 : 1 }]}
            >
              <Icon name="add" size={18} color={c.onAction} />
              <Text variant="label" style={[styles.addText, { color: c.onAction }]}>
                {t('trader.products.addShort')}
              </Text>
            </Pressable>
          </View>
        ),
      }}
    />
  );

  // «قيد المراجعة» shows only while something is under review.
  const chips = LISTING_FILTERS.filter((f) => f !== 'PENDING_REVIEW' || list.filter === f || !!counts?.PENDING_REVIEW);
  const listHeader = (
    <View style={styles.top}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.chips}>
        {chips.map((f) => (
          <Chip
            key={f}
            label={counts ? `${t(`trader.products.filters.${f}`)} ${counts[f]}` : t(`trader.products.filters.${f}`)}
            selected={list.filter === f}
            onPress={() => list.setFilter(f)}
            style={styles.chip}
          />
        ))}
      </ScrollView>
      {list.items.length ? (
        <View style={styles.line}>
          <Pressable onPress={() => router.push('/trader/products/bulk')} accessibilityRole="button" accessibilityLabel={t('trader.bulk.title')} style={({ pressed }) => [styles.bulk, pressed && styles.pressed]}>
            <Icon name="pricetags-outline" size={18} color={c.actionText} />
            <Text variant="label" style={[styles.addText, { color: c.actionText }]}>
              {t('trader.bulk.link')}
            </Text>
          </Pressable>
          <Text variant="small" tone="muted" importantForAccessibility="no" accessibilityElementsHidden>
            {t('trader.products.visible')}
          </Text>
        </View>
      ) : null}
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
      action={{ label: t('trader.bulk.catalog.link'), onPress: () => router.push({ pathname: '/trader/products/bulk', params: { add: 'catalog' } }), icon: 'albums-outline' }}
      secondaryAction={{ label: t('trader.products.add'), onPress: () => router.push('/trader/products/new'), icon: 'add' }}
    />
  ) : (
    <EmptyState icon="search-outline" title={t('trader.products.noMatchTitle')} message={t('trader.products.noMatchHint')} />
  );

  return (
    <Screen padded={false}>
      {header}
      <View style={[styles.search, { backgroundColor: c.card, borderBottomColor: c.divider }]}>
        <SearchField
          value={list.search}
          onChangeText={list.setSearch}
          placeholder={t('trader.products.searchPlaceholder')}
          accessibilityLabel={t('trader.common.search')}
          clearLabel={t('trader.common.clearSearch')}
          containerStyle={{ borderWidth: 1, borderColor: c.borderStrong }}
        />
      </View>
      <FlatList
        data={list.items}
        keyExtractor={(l: traderApi.Listing) => l.id}
        renderItem={({ item, index }: { item: traderApi.Listing; index: number }) => (
          <ListingRow
            listing={item}
            expanded={expanded === item.id}
            onToggleExpand={onToggleExpand}
            onOpen={onOpen}
            onSaved={onSaved}
            onConflict={onConflict}
            first={index === 0}
            last={index === list.items.length - 1}
          />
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
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        initialNumToRender={12}
        windowSize={9}
        refreshControl={<RefreshControl refreshing={list.refreshing} onRefresh={() => void list.refresh()} tintColor={theme.colors.electric} colors={[theme.colors.electric]} />}
      />
      <Modal visible={menu} onClose={() => setMenu(false)} title={t('trader.products.more')}>
        <View>
          {tools.map((tool) => (
            <ListItem key={tool.key} title={tool.label} leading={tool.icon} onPress={tool.onPress} />
          ))}
        </View>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8, marginEnd: 16 },
  more: { width: 40, height: 40, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  add: { height: 40, flexDirection: 'row', alignItems: 'center', gap: 6, paddingStart: 12, paddingEnd: 16 },
  addText: { fontSize: 14, fontWeight: '700' },
  search: { paddingHorizontal: 16, paddingBottom: 12, borderBottomWidth: 1 },
  list: { paddingHorizontal: 16, paddingBottom: 24, flexGrow: 1 },
  top: { paddingTop: 12 },
  bleed: { marginHorizontal: -16 },
  chips: { gap: 8, paddingHorizontal: 16 },
  chip: { minHeight: 44 },
  line: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  bulk: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 6 },
  pressed: { opacity: 0.6 },
});
