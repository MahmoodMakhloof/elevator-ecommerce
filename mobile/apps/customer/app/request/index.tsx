/**
 * OWNER: agent "customer-market" — My open-market requests list (status, offers count, best price).
 * Was the «طلباتي» tab; now the full «قطع» list behind «عرض الكل» in «طلباتي» (docs/UX_IA.md §1).
 * Paginated, pull-to-refresh, refreshed silently when the tab regains focus
 * (offers may have arrived while the user was elsewhere).
 * v11: requests sent together from the cart (one batchId) show as one «طلب من N قطع»
 * row that opens the batch detail.
 */

import { useCallback, useMemo, useRef } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { router, Stack, useFocusEffect } from 'expo-router';
import { Button, EmptyState, ErrorState, Icon, ListSkeleton, Loading, marketApi, Screen, Text, type PartRequestSummary, useI18n, usePagedList, useSession, useTheme } from '@montra/core';
import { SignInPrompt } from '../../src/components/SignInPrompt';
import { RequestCard } from '../../src/features/market/RequestCard';
import { BatchCard } from '../../src/features/market/BatchCard';
import { groupRequests, type RequestRow } from '../../src/features/market/batches';

/** Small pages keep the first paint fast on 3G. */
const PAGE_SIZE = 15;

export default function MyQuoteRequestsScreen() {
  const theme = useTheme();
  const { t } = useI18n();
  const signedIn = useSession((st) => st.status === 'signedIn');
  const list = usePagedList<PartRequestSummary>((page) => marketApi.listMyRequests({ page, limit: PAGE_SIZE }), [], { enabled: signedIn });
  const rows = useMemo(() => groupRequests(list.items), [list.items]);
  const focusedOnce = useRef(false);
  const refreshRef = useRef(list.refresh);
  refreshRef.current = list.refresh;
  const signedInRef = useRef(signedIn);
  signedInRef.current = signedIn;

  useFocusEffect(
    useCallback(() => {
      // Skip the first focus: the initial load already runs.
      if (focusedOnce.current && signedInRef.current) void refreshRef.current();
      focusedOnce.current = true;
    }, []),
  );

  const newRequest = () => router.push('/request/new');
  const headerAction = (
    <Stack.Screen
      options={{
        title: t('nav.orders.filter.parts'),
        headerRight: () => (
          <Pressable onPress={newRequest} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('market.list.newRequest')} style={styles.headerBtn}>
            <Icon name="add-circle" size={28} color={theme.colors.electric} />
          </Pressable>
        ),
      }}
    />
  );

  if (!signedIn) {
    return (
      <Screen padded={false}>
        {headerAction}
        <SignInPrompt />
      </Screen>
    );
  }

  return (
    <Screen padded={false}>
      {headerAction}
      {list.loading ? (
        <ListSkeleton />
      ) : list.error && list.items.length === 0 ? (
        <ErrorState error={list.error} onRetry={() => void list.reload()} />
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(r: RequestRow) => r.key}
          contentContainerStyle={[styles.content, { padding: theme.spacing.lg }, rows.length === 0 && styles.grow]}
          ItemSeparatorComponent={() => <View style={{ height: theme.spacing.md }} />}
          renderItem={({ item }: { item: RequestRow }) =>
            item.kind === 'batch' ? (
              <BatchCard batchId={item.batchId} size={item.size} requests={item.requests} />
            ) : (
              <RequestCard item={item.request} onPress={() => router.push({ pathname: '/request/[id]', params: { id: item.request.id } })} />
            )
          }
          refreshing={list.refreshing}
          onRefresh={() => void list.refresh()}
          onEndReached={() => void list.loadMore()}
          onEndReachedThreshold={0.4}
          ListEmptyComponent={
            <EmptyState
              icon="camera-outline"
              title={t('market.list.emptyTitle')}
              message={t('market.list.emptyMessage')}
              action={{ label: t('market.list.emptyAction'), onPress: () => router.push({ pathname: '/request/new', params: { mode: 'camera' } }), icon: 'camera' }}
            />
          }
          ListFooterComponent={
            list.loadingMore ? (
              <Loading inline />
            ) : list.moreError ? (
              <View style={styles.more}>
                <Text variant="caption" tone="danger">
                  {t('market.list.loadMoreFailed')}
                </Text>
                <Button label={t('common.retry')} size="sm" variant="outline" icon="refresh" onPress={() => void list.loadMore()} />
              </View>
            ) : null
          }
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {},
  grow: { flexGrow: 1 },
  more: { alignItems: 'center', gap: 8, paddingVertical: 12 },
  headerBtn: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
});
