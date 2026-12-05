/**
 * Business account: one inbox for everything the business is handed — part
 * orders and open-market requests (supplier capability), cabin orders
 * (manufacturer capability) and supply tenders. GET /business/inbox decides
 * which sources appear; this screen lists what comes back, filtered by status.
 * Reached from More (both modes).
 */
import { useMemo, useState } from 'react';
import { FlatList, ScrollView, StyleSheet, View } from 'react-native';
import { Stack, router, type Href } from 'expo-router';
import {
  Badge,
  Card,
  Chip,
  EmptyState,
  ErrorState,
  Loading,
  SegmentedTabs,
  Text,
  businessApi,
  formatDate,
  relativeTime,
  usePagedList,
  useApi,
  useI18n,
  type BadgeTone,
} from '@montra/core';

type BucketTab = 'all' | businessApi.InboxBucket;
type KindFilter = 'all' | businessApi.InboxKind;

const PAGE_SIZE = 20;
const BUCKET_TONE: Record<businessApi.InboxBucket, BadgeTone> = { NEW: 'warning', ACTIVE: 'electric', DONE: 'success', CLOSED: 'neutral' };

/** Each source opens its own existing detail screen. */
function open(item: businessApi.InboxItem) {
  const go = (pathname: string) => router.push({ pathname, params: { id: item.sourceId } } as Href);
  switch (item.kind) {
    case 'PART_ORDER':
      return go('/trader/orders/[id]');
    case 'PART_REQUEST':
      return go('/trader/request/[id]');
    case 'CABIN_ORDER':
      return go('/factory/cabin-orders/[id]');
    case 'TENDER':
      return go('/tenders/[id]');
  }
}

export default function InboxScreen() {
  const { t, locale } = useI18n();
  const [bucket, setBucket] = useState<BucketTab>('all');
  const [kind, setKind] = useState<KindFilter>('all');
  const counts = useApi((signal) => businessApi.inboxCounts(undefined, signal), []);
  const list = usePagedList<businessApi.InboxItem>(
    (page, signal) =>
      businessApi.inbox(
        { page, limit: PAGE_SIZE, status: bucket === 'all' ? undefined : bucket, kind: kind === 'all' ? undefined : kind },
        undefined,
        signal,
      ),
    [bucket, kind],
  );

  const tabs = useMemo(
    () => [
      { key: 'all' as BucketTab, label: t('business.inbox.all') },
      ...businessApi.INBOX_BUCKETS.map((b) => ({
        key: b as BucketTab,
        label: t(`business.inbox.buckets.${b}`),
        badge: b === 'NEW' ? counts.data?.NEW : undefined,
      })),
    ],
    [t, counts.data?.NEW],
  );

  const filtering = bucket !== 'all' || kind !== 'all';

  return (
    <>
      <Stack.Screen options={{ title: t('business.inbox.title') }} />
      <View style={styles.top}>
        <Text variant="caption" tone="muted">{t('business.inbox.intro')}</Text>
        <SegmentedTabs<BucketTab> options={tabs} value={bucket} onChange={setBucket} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          <Chip label={t('business.inbox.all')} selected={kind === 'all'} onPress={() => setKind('all')} />
          {businessApi.INBOX_KINDS.map((k) => (
            <Chip key={k} label={t(`business.inbox.kinds.${k}`)} selected={kind === k} onPress={() => setKind(kind === k ? 'all' : k)} />
          ))}
        </ScrollView>
      </View>
      {list.loading && list.items.length === 0 ? (
        <Loading />
      ) : list.error && list.items.length === 0 ? (
        <ErrorState error={list.error} onRetry={list.reload} />
      ) : (
        <FlatList
          contentContainerStyle={styles.list}
          data={list.items}
          keyExtractor={(x) => x.id}
          refreshing={list.refreshing}
          onRefresh={() => {
            void list.refresh();
            counts.refresh();
          }}
          onEndReached={() => void list.loadMore()}
          onEndReachedThreshold={0.4}
          ListEmptyComponent={
            <EmptyState
              icon="file-tray-full-outline"
              title={filtering ? t('business.inbox.emptyFiltered') : t('business.inbox.empty')}
              message={filtering ? undefined : t('business.inbox.emptyHint')}
            />
          }
          renderItem={({ item }: { item: businessApi.InboxItem }) => (
            <Card onPress={() => open(item)} accessibilityLabel={item.title}>
              <View style={styles.head}>
                <Text variant="bodyStrong" style={styles.flex} numberOfLines={2}>{item.title}</Text>
                <Badge label={t(`business.inbox.buckets.${item.bucket}`)} tone={BUCKET_TONE[item.bucket]} />
              </View>
              <Text variant="caption" tone="muted">
                {[t(`business.inbox.kinds.${item.kind}`), item.reference, relativeTime(item.createdAt, t)].filter(Boolean).join(' · ')}
              </Text>
              {item.deadline ? (
                <Text variant="caption">{t('business.inbox.deadline', { date: formatDate(item.deadline, locale, true) })}</Text>
              ) : null}
            </Card>
          )}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  top: { padding: 16, gap: 10 },
  chips: { gap: 8 },
  list: { padding: 16, paddingTop: 0, gap: 12 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
});
