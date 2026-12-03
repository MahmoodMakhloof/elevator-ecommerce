/**
 * OWNER: agent "business-trader" — Returns on my orders.
 *
 * GET /returns/trader (only my lines at my prices), server-paged infinite scroll (core
 * useServerPagedList): search and the bucket are applied by the server, whose per-status
 * `counts` label the buckets. Buckets match the portal: needs my reply → awaiting my
 * receipt → with the platform → closed. Lands on "needs reply" when something is waiting.
 */

import { useCallback, useRef } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { Stack, router, useFocusEffect, type Href } from 'expo-router';
import { Badge, Chip, EmptyState, ErrorState, Screen, Text, formatDate, formatMoney, traderApi, useI18n, useServerPagedList, useTheme, listSeparator } from '@montra/core';
import {
  RETURN_BUCKETS,
  bucketCounts,
  bucketOf,
  bucketStatuses,
  piecesCount,
  returnValue,
  type ReturnFilter,
} from '../../../src/features/trader/returns/returnLogic';
import { ListFooter, ListSkeleton } from '../../../src/features/trader/shared/PagedListParts';
import { SearchBar } from '../../../src/features/trader/shared/SearchBar';
import { StatusBadge } from '../../../src/features/trader/shared/StatusBadge';

export default function TraderReturnsScreen() {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const list = useServerPagedList<traderApi.TraderReturn, ReturnFilter>(
    (q, signal) => traderApi.listReturnsPage({ page: q.page, limit: q.limit, search: q.search, status: bucketStatuses(q.filter) }, signal),
    { initialFilter: 'needsReply', landing: (counts) => ((bucketCounts(counts)?.needsReply ?? 0) > 0 ? 'needsReply' : 'all') },
  );

  // Back from a return whose status moved: page 1 and the counts again, quietly.
  const silentRefresh = useRef(list.silentRefresh);
  silentRefresh.current = list.silentRefresh;
  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) firstFocus.current = false;
      else void silentRefresh.current();
    }, []),
  );

  const counts = bucketCounts(list.counts);
  const title = <Stack.Screen options={{ title: t('trader.screens.returns') }} />;

  const renderItem = ({ item: r }: { item: traderApi.TraderReturn }) => {
    const value = returnValue(r);
    const needsMe = bucketOf(r.status) === 'needsReply' || bucketOf(r.status) === 'awaitingReceipt';
    return (
      <Pressable
        onPress={() => router.push({ pathname: '/trader/returns/[id]', params: { id: r.id } })}
        accessibilityRole="button"
        accessibilityLabel={`${t('trader.returns.orderRef', { number: r.order?.orderNumber ?? '' })}${listSeparator()}${t(`trader.status.return.${r.status}`)}`}
        style={({ pressed }) => ({
          gap: 6,
          padding: theme.spacing.md,
          borderRadius: theme.radius.lg,
          borderWidth: needsMe ? 2 : 1,
          borderColor: needsMe ? theme.colors.electric : theme.colors.border,
          backgroundColor: pressed ? theme.colors.muted : theme.colors.card,
        })}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
          <Text variant="bodyStrong" style={{ flex: 1 }} numberOfLines={1}>
            {t('trader.returns.orderRef', { number: r.order?.orderNumber ?? '—' })}
          </Text>
          <StatusBadge kind="return" status={r.status} />
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: theme.spacing.sm }}>
          <Badge label={t(`trader.returns.type.${r.returnType}`)} tone={r.returnType === 'REFUND_ONLY' ? 'warning' : 'primary'} />
          <Text variant="small">{t('trader.common.pieces', { count: piecesCount(r) })}</Text>
          <Text variant="small">{formatDate(r.requestedAt, locale)}</Text>
        </View>
        {r.reason ? (
          <Text variant="caption" numberOfLines={2}>
            {r.reason}
          </Text>
        ) : null}
        {value !== null ? <Text variant="label">{t('trader.returns.valueAtYourPrices', { amount: formatMoney(value, traderApi.STORE_CURRENCY, null, locale) })}</Text> : null}
      </Pressable>
    );
  };

  const header = (
    <View style={{ gap: theme.spacing.md, paddingBottom: theme.spacing.sm }}>
      <SearchBar value={list.search} onChange={list.setSearch} placeholder={t('trader.returns.searchPlaceholder')} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: theme.spacing.sm }}>
        {(['all', ...RETURN_BUCKETS] as ReturnFilter[]).map((f) => (
          <Chip
            key={f}
            label={counts?.[f] ? `${t(`trader.returns.buckets.${f}`)} (${counts[f]})` : t(`trader.returns.buckets.${f}`)}
            selected={list.filter === f}
            onPress={() => list.setFilter(f)}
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
    <EmptyState
      icon="search-outline"
      title={t('trader.returns.noMatchTitle')}
      message={t('trader.returns.noMatchHint')}
      action={{ label: t('trader.common.clearSearch'), onPress: () => list.setSearch(''), variant: 'outline' }}
    />
  ) : counts && counts.all === 0 ? (
    <EmptyState
      icon="return-down-back-outline"
      title={t('trader.returns.emptyTitle')}
      message={t('trader.returns.emptyHint')}
      action={{ label: t('trader.returns.emptyAction'), onPress: () => router.push('/(trader)/orders' as Href), variant: 'outline', icon: 'list-outline' }}
    />
  ) : (
    <EmptyState
      icon="file-tray-outline"
      title={t('trader.returns.emptyBucket')}
      action={{ label: t('trader.returns.showAll'), onPress: () => list.setFilter('all'), variant: 'outline' }}
    />
  );

  return (
    <Screen padded={false}>
      {title}
      <FlatList
        data={list.items}
        keyExtractor={(r: traderApi.TraderReturn) => r.id}
        renderItem={renderItem}
        contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.md, flexGrow: 1 }}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        ListFooterComponent={<ListFooter loadingMore={list.loadingMore} moreError={list.moreError} onRetry={() => void list.loadMore()} />}
        onEndReached={() => {
          // A failed page waits for the footer's retry instead of looping on every scroll.
          if (!list.moreError) void list.loadMore();
        }}
        onEndReachedThreshold={0.5}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        initialNumToRender={8}
        windowSize={7}
        refreshControl={<RefreshControl refreshing={list.refreshing} onRefresh={() => void list.refresh()} tintColor={theme.colors.electric} colors={[theme.colors.electric]} />}
      />
    </Screen>
  );
}
