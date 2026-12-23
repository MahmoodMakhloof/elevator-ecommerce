/**
 * OWNER: agent "USED-MARKET". My used-market listings, by status (counts from the server).
 */
import { useState } from 'react';
import { FlatList, ScrollView, StyleSheet, View } from 'react-native';
import { Stack, router, useLocalSearchParams, type Href } from 'expo-router';
import { Chip, EmptyState, ErrorState, ListSkeleton, useI18n, usePagedList, usedApi } from '@montra/core';
import { ListingCard, OwnerQuickActions, useSignedInUser } from '../../src/features/used/kit';
import { GuestGate } from '../../src/components/GuestGate';

const TABS: Array<usedApi.ListingStatus | 'ALL'> = ['ALL', 'ACTIVE', 'PENDING_REVIEW', 'RESERVED', 'SOLD', 'EXPIRED', 'REJECTED'];

export default function MyUsedListingsScreen() {
  const { t } = useI18n();
  const user = useSignedInUser();
  // ?status= from the sell side of the used-market home (status shortcuts).
  const params = useLocalSearchParams<{ status?: string }>();
  const [tab, setTab] = useState<usedApi.ListingStatus | 'ALL'>(TABS.includes(params.status as usedApi.ListingStatus) ? (params.status as usedApi.ListingStatus) : 'ALL');
  const [counts, setCounts] = useState<Partial<Record<usedApi.ListingStatus, number>>>({});
  const list = usePagedList(
    async (page, signal) => {
      const r = await usedApi.mine({ status: tab === 'ALL' ? undefined : tab, page, limit: 20 }, signal);
      setCounts(r.counts);
      return r;
    },
    [tab, user?.id],
    { enabled: !!user },
  );
  if (!user) return <GuestGate title={t('used.mine.title')} />;
  if (list.loading && !list.items.length) return <ListSkeleton />;
  if (list.error && !list.items.length) return <ErrorState error={list.error} onRetry={list.reload} />;
  return (
    <>
      <Stack.Screen options={{ title: t('used.mine.title') }} />
      <FlatList
        contentContainerStyle={styles.list}
        data={list.items}
        keyExtractor={(x) => x.id}
        refreshing={list.refreshing}
        onRefresh={list.refresh}
        onEndReached={() => void list.loadMore()}
        ListHeaderComponent={
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
            {TABS.map((s) => (
              <Chip
                key={s}
                label={s === 'ALL' ? t('used.mine.all') : `${t(`used.status.${s}`)}${counts[s] ? ` (${counts[s]})` : ''}`}
                selected={tab === s}
                onPress={() => setTab(s)}
              />
            ))}
          </ScrollView>
        }
        ListEmptyComponent={
          <EmptyState icon="camera-outline" title={t('used.mine.empty')} message={t('used.mine.emptyHint')} action={{ label: t('used.hub.new'), icon: 'add', onPress: () => router.push('/used/new' as Href) }} />
        }
        renderItem={({ item }) => (
          <View style={styles.item}>
            {/* sellerView: views, contacts, and the buyers who confirmed buying (deal confirmation) */}
            <ListingCard item={item} showStatus sellerView />
            <OwnerQuickActions item={item} onChanged={(l) => list.setItems((prev) => prev.map((x) => (x.id === l.id ? l : x)))} />
          </View>
        )}
      />
    </>
  );
}

const styles = StyleSheet.create({
  list: { padding: 16, gap: 12 },
  row: { flexDirection: 'row', gap: 8 },
  item: { gap: 6 },
});
