/**
 * OWNER: agent "customer-store".
 * Infinite two-column product grid used by category, brand and search
 * screens. Owns the loading / empty / error / load-more states so every
 * catalogue screen behaves identically.
 */

import type { ReactElement } from 'react';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { Button, ErrorState, Loading, Text, useI18n, useTheme, type storeApi } from '@montra/core';
import type { PagedItems } from '../hooks/usePagedItems';
import { ItemCard } from './ItemCard';
import { ItemGridSkeleton } from './Skeleton';

export interface ItemGridProps {
  paged: PagedItems;
  header?: ReactElement | null;
  /** Shown when the first page is empty. */
  empty: ReactElement;
  /** Show only the first `limit` products, then `footer` (the store's home); without it the list is endless. */
  limit?: number;
  footer?: ReactElement;
  /** Something else on the screen to reload with the list. */
  onRefresh?: () => void;
}

const keyExtractor = (item: storeApi.StoreItem) => item.id;
const renderItem = ({ item }: { item: storeApi.StoreItem }) => <ItemCard item={item} />;

export function ItemGrid({ paged, header, empty, limit, footer: after, onRefresh }: ItemGridProps) {
  const { t } = useI18n();
  const theme = useTheme();

  if (paged.loading) {
    return (
      <View style={styles.flex}>
        {header}
        <ItemGridSkeleton />
      </View>
    );
  }
  if (paged.error && paged.items.length === 0) {
    return (
      <View style={styles.flex}>
        {header}
        <ErrorState error={paged.error} onRetry={paged.reload} />
      </View>
    );
  }

  const footer = limit ? (
    after
  ) : paged.loadingMore ? (
    <Loading inline />
  ) : paged.moreError ? (
    <View style={styles.footer}>
      <Text variant="caption" center>
        {t('store.list.loadMoreFailed')}
      </Text>
      <Button label={t('common.retry')} variant="outline" size="sm" icon="refresh" onPress={paged.reload} />
    </View>
  ) : null;

  return (
    <FlatList
      data={limit ? paged.items.slice(0, limit) : paged.items}
      keyExtractor={keyExtractor}
      renderItem={renderItem}
      numColumns={2}
      columnWrapperStyle={styles.row}
      contentContainerStyle={styles.content}
      ListHeaderComponent={header}
      ListEmptyComponent={empty}
      ListFooterComponent={footer}
      onEndReached={limit ? undefined : paged.loadMore}
      onEndReachedThreshold={0.6}
      // Cheap phones: render a little at a time and drop off-screen cells.
      initialNumToRender={8}
      maxToRenderPerBatch={8}
      windowSize={7}
      removeClippedSubviews
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl
          refreshing={paged.refreshing}
          onRefresh={() => {
            paged.refresh();
            onRefresh?.();
          }}
          tintColor={theme.colors.electric}
          colors={[theme.colors.electric]}
        />
      }
    />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingBottom: 24, flexGrow: 1 },
  row: { gap: 12, paddingHorizontal: 16, marginBottom: 12 },
  footer: { alignItems: 'center', gap: 8, padding: 16 },
});
