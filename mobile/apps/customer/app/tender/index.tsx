/**
 * OWNER: agent "TENDERS". My tenders (GET /tenders/mine), newest first.
 */
import { FlatList, StyleSheet, View } from 'react-native';
import { Stack, router, type Href } from 'expo-router';
import { Card, EmptyState, ErrorState, Loading, Text, formatDate, tendersApi, useApi, useI18n, useSession } from '@montra/core';
import { ServiceBadges, TenderStatusBadge } from '../../src/features/tenders/kit';
import { GuestGate } from '../../src/components/GuestGate';

export default function MyTendersScreen() {
  const { t, locale } = useI18n();
  const signedIn = useSession((s) => s.status === 'signedIn');
  const { data, error, loading, refreshing, refresh, reload } = useApi(() => tendersApi.mine(), [], { enabled: signedIn });

  if (!signedIn) return <GuestGate />;
  if (loading && !data) return <Loading />;
  if (error && !data) return <ErrorState error={error} onRetry={reload} />;

  return (
    <>
      <Stack.Screen options={{ title: t('tenders.screens.mine') }} />
      <FlatList
        contentContainerStyle={styles.list}
        data={data?.items ?? []}
        keyExtractor={(x) => x.id}
        refreshing={refreshing}
        onRefresh={refresh}
        ListHeaderComponent={<Text variant="caption" tone="muted">{t('tenders.hub.hint')}</Text>}
        ListEmptyComponent={
          <EmptyState
            icon="hammer-outline"
            title={t('tenders.list.empty')}
            action={{ label: t('tenders.hub.new'), onPress: () => router.push('/tender/new' as Href) }}
          />
        }
        renderItem={({ item }) => (
          <Card onPress={() => router.push({ pathname: '/tender/[id]', params: { id: item.id } } as Href)} accessibilityLabel={item.title}>
            <View style={styles.head}>
              <Text variant="bodyStrong" style={styles.flex} numberOfLines={1}>{item.title}</Text>
              <TenderStatusBadge status={item.status} />
            </View>
            <ServiceBadges services={item.services} />
            <Text variant="caption" tone="muted">
              {t('tenders.list.meta', { ref: item.reference, date: formatDate(item.deadline, locale, true), companies: item.participantsCount, bids: item.bidsCount })}
            </Text>
          </Card>
        )}
      />
    </>
  );
}

const styles = StyleSheet.create({
  list: { padding: 16, gap: 12 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
});
