/**
 * OWNER: agent "TENDERS". My tenders (GET /tenders/mine), newest first, with
 * «مناقصة جديدة» pinned at the bottom. The Home «المناقصات» tile lands here; guests see the
 * intro and «مناقصة جديدة» (sign-in is asked when sending).
 * The tender scene (publish → sealed bids → open → award) explains the idea to someone who has
 * no tender yet; whoever has one sees their own from the first line.
 */
import { FlatList, StyleSheet, View } from 'react-native';
import { Stack, router, type Href } from 'expo-router';
import { Button, Card, EmptyState, ErrorState, Icon, ListSkeleton, Screen, TenderScene, Text, formatDate, tendersApi, useApi, useI18n, useSession, useTheme } from '@montra/core';
import { ServiceLine, TenderStatusBadge } from '../../src/features/tenders/kit';
import { GuestGate } from '../../src/components/GuestGate';

export default function MyTendersScreen() {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const signedIn = useSession((s) => s.status === 'signedIn');
  const { data, error, loading, refreshing, refresh, reload } = useApi(() => tendersApi.mine(), [], { enabled: signedIn });

  const newTender = () => router.push('/tender/new' as Href);
  const idea = (
    <View style={styles.idea}>
      <TenderScene />
      <Text variant="caption" tone="muted">{t('tenders.hub.hint')}</Text>
    </View>
  );

  if (!signedIn) {
    return (
      <Screen scroll>
        <Stack.Screen options={{ title: t('tenders.hub.title') }} />
        {idea}
        {/* The gate's sign-in is the one primary action; «مناقصة جديدة» steps back to secondary. */}
        <Button label={t('tenders.hub.new')} icon="add" variant="outline" fullWidth onPress={newTender} />
        <GuestGate />
      </Screen>
    );
  }
  if (loading && !data) return <Screen padded={false}><ListSkeleton rows={4} height={96} /></Screen>;
  if (error && !data) return <ErrorState error={error} onRetry={reload} />;

  const items = data?.items ?? [];
  return (
    <Screen padded={false} edges={['bottom']} footer={items.length ? <Button label={t('tenders.hub.new')} icon="add" fullWidth onPress={newTender} /> : undefined}>
      <Stack.Screen options={{ title: t('tenders.screens.mine') }} />
      <FlatList
        contentContainerStyle={styles.list}
        data={items}
        keyExtractor={(x: tendersApi.MyTenderRow) => x.id}
        refreshing={refreshing}
        onRefresh={refresh}
        ListHeaderComponent={items.length ? null : idea}
        ListEmptyComponent={
          <EmptyState
            icon="hammer-outline"
            title={t('tenders.list.empty')}
            action={{ label: t('tenders.hub.new'), onPress: newTender }}
          />
        }
        renderItem={({ item }: { item: tendersApi.MyTenderRow }) => (
          <Card onPress={() => router.push({ pathname: '/tender/[id]', params: { id: item.id } } as Href)} accessibilityLabel={item.title} style={styles.card}>
            <View style={styles.head}>
              <Text variant="bodyStrong" style={styles.title} numberOfLines={2}>{item.title}</Text>
              <TenderStatusBadge status={item.status} />
            </View>
            <ServiceLine services={item.services} />
            <View style={styles.meta}>
              <Icon name="time-outline" size={16} color={theme.colors.textMuted} />
              <Text variant="small" style={styles.detail}>
                {t(item.status === 'OPEN' || item.status === 'DRAFT' || item.status === 'PENDING_PAYMENT' ? 'tenders.list.deadline' : 'tenders.list.closed', { date: formatDate(item.deadline, locale, item.status === 'OPEN') })}
              </Text>
            </View>
            <View style={styles.meta}>
              <Icon name="mail-outline" size={16} color={theme.colors.textMuted} />
              <Text variant="small" style={styles.detail}>
                {item.bidsCount || item.participantsCount
                  ? [t('tenders.list.bids', { count: item.bidsCount }), t('tenders.list.companies', { count: item.participantsCount })].join(' · ')
                  : t('tenders.list.bids', { count: 0 })}
              </Text>
            </View>
          </Card>
        )}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { padding: 16, gap: 12, flexGrow: 1 },
  card: { gap: 6 },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  title: { flex: 1, fontSize: 15, lineHeight: 22 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  detail: { fontSize: 13, flexShrink: 1 },
  idea: { gap: 12 },
});
