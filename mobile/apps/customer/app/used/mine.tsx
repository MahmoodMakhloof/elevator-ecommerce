/**
 * OWNER: agent "USED-MARKET". My used-market listings, by status (counts from the server).
 */
import { useState } from 'react';
import { FlatList, ScrollView, StyleSheet, View } from 'react-native';
import { Stack, router, type Href } from 'expo-router';
import { Badge, Chip, EmptyState, ErrorState, Loading, useI18n, usePagedList, usedApi } from '@montra/core';
import { ListingCard, OwnerQuickActions, useSignedInUser } from '../../src/features/used/kit';
import { GuestGate } from '../../src/components/GuestGate';

const TABS: Array<usedApi.ListingStatus | 'ALL'> = ['ALL', 'ACTIVE', 'PENDING_REVIEW', 'RESERVED', 'SOLD', 'EXPIRED', 'REJECTED'];

export default function MyUsedListingsScreen() {
  const { t } = useI18n();
  const user = useSignedInUser();
  const [tab, setTab] = useState<usedApi.ListingStatus | 'ALL'>('ALL');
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
  if (!user) return <GuestGate />;
  if (list.loading && !list.items.length) return <Loading />;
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
        ListEmptyComponent={<EmptyState icon="pricetag-outline" title={t('used.mine.empty')} action={{ label: t('used.hub.new'), onPress: () => router.push('/used/new' as Href) }} />}
        renderItem={({ item }) => (
          <View style={styles.item}>
            <ListingCard item={item} showStatus />
            {/* «مباع» + the buyers' confirmation (deal confirmation) */}
            {item.confirmedBuyers ? <Badge label={t('used.deal.confirmedBuyers', { count: item.confirmedBuyers })} tone="success" /> : null}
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
