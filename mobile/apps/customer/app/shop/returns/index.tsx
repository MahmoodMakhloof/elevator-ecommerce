/**
 * OWNER: agent "customer-store" — My returns (refund / exchange requests).
 * New requests start from a delivered order ("Request a return" there),
 * because a return is always for lines of one order.
 */

import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { router, Stack } from 'expo-router';
import { Badge, Card, EmptyState, ErrorState, formatDate, Screen, storeApi, Text, useApi, useI18n, useSession, useTheme, listSeparator } from '@montra/core';
import { SignInPrompt } from '../../../src/components/SignInPrompt';
import { ListSkeleton } from '../../../src/features/store/components/Skeleton';
import { returnTone } from '../../../src/features/store/lib/status';

function ReturnRow({ r }: { r: storeApi.StoreReturn }) {
  const { t, locale } = useI18n();
  const status = r.aggregateStatus ?? r.status;
  const units = (r.returnItems ?? []).reduce((s, i) => s + i.quantity, 0);
  const kind = r.returnType === 'REFUND_ONLY' ? t('store.returns.kindRefund') : t('store.returns.kindExchange');
  return (
    <Card
      onPress={() => router.push({ pathname: '/shop/returns/[id]', params: { id: r.id } })}
      accessibilityLabel={`${t('store.returns.number', { ref: r.returnNumber })}${listSeparator()}${t(`store.returnStatus.${status}`)}`}
      style={styles.card}
    >
      <View style={styles.row}>
        <Text variant="bodyStrong" style={styles.flex}>
          {t('store.returns.number', { ref: r.returnNumber })}
        </Text>
        <Badge label={t(`store.returnStatus.${status}`)} tone={returnTone(status)} />
      </View>
      <Text variant="caption">{`${kind} · ${t('store.orders.units', { count: units })} · ${formatDate(r.requestedAt, locale)}`}</Text>
      {r.order?.orderNumber ? <Text variant="small">{t('store.orders.number', { ref: r.order.orderNumber })}</Text> : null}
    </Card>
  );
}

export default function ShopReturnsScreen() {
  const { t } = useI18n();
  const theme = useTheme();
  const signedIn = useSession((s) => s.status === 'signedIn');
  const { data, error, loading, refreshing, refresh, reload } = useApi((signal) => storeApi.listReturns(signal), [signedIn], { enabled: signedIn });

  if (!signedIn) {
    return (
      <Screen padded={false}>
        <Stack.Screen options={{ title: t('store.screens.returns') }} />
        <SignInPrompt context="returns" />
      </Screen>
    );
  }

  return (
    <Screen padded={false}>
      <Stack.Screen options={{ title: t('store.screens.returns') }} />
      {loading ? (
        <ListSkeleton />
      ) : error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : (
        <FlatList
          data={data ?? []}
          keyExtractor={(r: storeApi.StoreReturn) => r.id}
          renderItem={({ item }: { item: storeApi.StoreReturn }) => <ReturnRow r={item} />}
          ItemSeparatorComponent={() => <View style={styles.sep} />}
          contentContainerStyle={styles.content}
          ListEmptyComponent={
            <EmptyState
              icon="return-down-back-outline"
              title={t('store.returns.empty')}
              message={t('store.returns.emptyHint')}
              action={{ label: t('store.links.orders'), onPress: () => router.push('/shop/orders'), icon: 'receipt-outline' }}
            />
          }
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={theme.colors.electric} colors={[theme.colors.electric]} />}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: 12, flexGrow: 1 },
  sep: { height: 12 },
  card: { gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
});
