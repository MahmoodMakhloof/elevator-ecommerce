/**
 * OWNER: agent "USED-MARKET". Saved used-market listings.
 */
import { FlatList, StyleSheet } from 'react-native';
import { Stack } from 'expo-router';
import { EmptyState, ErrorState, ListSkeleton, useI18n, usePagedList, usedApi } from '@montra/core';
import { ListingCard, useSignedInUser } from '../../src/features/used/kit';
import { GuestGate } from '../../src/components/GuestGate';

export default function UsedFavoritesScreen() {
  const { t } = useI18n();
  const user = useSignedInUser();
  const list = usePagedList((page, signal) => usedApi.favorites({ page, limit: 20 }, signal), [user?.id], { enabled: !!user });
  if (!user) return <GuestGate title={t('used.favorites.title')} />;
  if (list.loading && !list.items.length) return <ListSkeleton />;
  if (list.error && !list.items.length) return <ErrorState error={list.error} onRetry={list.reload} />;
  return (
    <>
      <Stack.Screen options={{ title: t('used.favorites.title') }} />
      <FlatList
        contentContainerStyle={styles.list}
        data={list.items}
        keyExtractor={(x) => x.id}
        refreshing={list.refreshing}
        onRefresh={list.refresh}
        onEndReached={() => void list.loadMore()}
        ListEmptyComponent={<EmptyState icon="heart-outline" title={t('used.favorites.empty')} message={t('used.favorites.emptyHint')} />}
        renderItem={({ item }) => <ListingCard item={item} showStatus />}
      />
    </>
  );
}

const styles = StyleSheet.create({ list: { padding: 16, gap: 12 } });
