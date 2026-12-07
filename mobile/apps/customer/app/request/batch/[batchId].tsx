/**
 * OWNER: agent "customer-market" — v11 batch detail «طلب من N قطع».
 * Params: `batchId`.
 *
 * GET /market/requests/batches/:batchId: the parts sent together from the
 * cart. Each part is its own request (own traders, offers and status); a row
 * opens /request/[id], where offers, contact and rating work as for any request.
 */

import { FlatList, StyleSheet, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import {
  Card,
  EmptyState,
  ErrorState,
  Icon,
  ListSkeleton,
  Text,
  Screen,
  assetUrl,
  formatMoney,
  joinList,
  marketApi,
  relativeTime,
  useApi,
  useI18n,
  useTheme,
  type BatchRequestRow,
} from '@montra/core';
import { Image } from 'expo-image';
import { StatusBadge } from '../../../src/features/market/StatusBadge';

export default function RequestBatchScreen() {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const c = theme.colors;
  const { batchId } = useLocalSearchParams<{ batchId: string }>();
  const key = String(batchId ?? '');
  const { data, error, loading, refreshing, refresh, reload } = useApi((signal) => marketApi.getMyBatch(key, signal), [key], { enabled: !!key });
  const requests = data?.requests ?? [];

  const header = <Stack.Screen options={{ title: requests.length ? t('market.batch.cardTitle', { count: requests.length }) : t('market.batch.title') }} />;

  if (loading) {
    return (
      <Screen padded={false}>
        {header}
        <ListSkeleton />
      </Screen>
    );
  }
  if (error || !data) {
    return (
      <Screen padded={false}>
        {header}
        <ErrorState error={error} onRetry={reload} />
      </Screen>
    );
  }

  const offers = requests.reduce((n, r) => n + (r.offersCount || 0), 0);
  const currency = data.country?.currency;
  const decimals = data.country?.currencyDecimals ?? 2;

  const renderRow = ({ item }: { item: BatchRequestRow }) => {
    const photo = assetUrl(item.images?.[0]);
    const offersText = item.offersCount > 0 ? t('market.list.offers', { count: item.offersCount }) : t('market.list.waiting');
    const best = item.bestPrice != null && currency ? t('market.list.bestPrice', { price: formatMoney(item.bestPrice, currency, decimals, locale) }) : null;
    return (
      <Card
        onPress={() => router.push({ pathname: '/request/[id]', params: { id: item.id } })}
        accessibilityLabel={joinList([t('market.list.openA11y', { title: item.title }), offersText, best])}
        padded={false}
      >
        <View style={[styles.row, { padding: theme.spacing.md }]}>
          {photo ? (
            <Image source={{ uri: photo }} style={[styles.thumb, { borderRadius: theme.radius.md, backgroundColor: c.muted }]} contentFit="cover" recyclingKey={item.id} />
          ) : (
            <View style={[styles.thumb, styles.center, { borderRadius: theme.radius.md, backgroundColor: c.accent }]}>
              <Icon name="cube-outline" size={24} color={c.accentText} />
            </View>
          )}
          <View style={styles.body}>
            <View style={styles.titleRow}>
              <Text variant="bodyStrong" numberOfLines={2} style={styles.flex}>
                {item.title}
              </Text>
              <StatusBadge status={item.status} />
            </View>
            <Text variant="small" tone="muted" numberOfLines={1}>
              {joinList([item.reference, item.quantity ? t('market.batch.qty', { count: item.quantity }) : null, item.storeItemId ? t('market.catalog.chip') : null])}
            </Text>
            {item.customerNote ? (
              <Text variant="small" numberOfLines={2}>
                {item.customerNote}
              </Text>
            ) : null}
            <Text variant="label" tone={item.offersCount > 0 ? 'electric' : 'muted'} numberOfLines={1}>
              {best ? `${offersText} · ${best}` : offersText}
            </Text>
          </View>
        </View>
      </Card>
    );
  };

  return (
    <Screen padded={false}>
      {header}
      <FlatList
        data={requests}
        keyExtractor={(r: BatchRequestRow) => r.id}
        renderItem={renderRow}
        contentContainerStyle={[{ padding: theme.spacing.lg, gap: theme.spacing.md }, requests.length === 0 && styles.grow]}
        refreshing={refreshing}
        onRefresh={() => void refresh()}
        ListHeaderComponent={
          requests.length ? (
            <View style={styles.head}>
              <Text variant="body">{t('market.batch.intro')}</Text>
              <Text variant="small" tone="muted">
                {joinList([
                  offers > 0 ? t('market.list.offers', { count: offers }) : t('market.list.waiting'),
                  data.createdAt ? relativeTime(data.createdAt, t) : null,
                ])}
              </Text>
            </View>
          ) : null
        }
        ListEmptyComponent={
          <EmptyState icon="layers-outline" title={t('market.batch.empty')} action={{ label: t('market.batch.toList'), onPress: () => router.replace('/request'), icon: 'list-outline' }} />
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  grow: { flexGrow: 1 },
  head: { gap: 4 },
  row: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  thumb: { width: 60, height: 60 },
  center: { alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, gap: 3 },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  flex: { flex: 1 },
});
