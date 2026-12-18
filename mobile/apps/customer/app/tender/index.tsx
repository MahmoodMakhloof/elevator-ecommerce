/**
 * OWNER: agent "TENDERS". My tenders (GET /tenders/mine), newest first, with
 * «مناقصة جديدة» on top (like the web /tenders). The Home «المناقصات» tile lands
 * here; guests see the intro and «مناقصة جديدة» (sign-in is asked when sending).
 * v7 motion: the flagship tender scene (publish → sealed bids → open → award)
 * heads the screen; it plays while the screen is focused.
 */
import { FlatList, StyleSheet, View } from 'react-native';
import { Stack, router, type Href } from 'expo-router';
import { Button, Card, EmptyState, ErrorState, ListSkeleton, Screen, TenderScene, Text, formatDate, tendersApi, useApi, useI18n, useSession } from '@montra/core';
import { ServiceBadges, TenderStatusBadge } from '../../src/features/tenders/kit';
import { GuestGate } from '../../src/components/GuestGate';

export default function MyTendersScreen() {
  const { t, locale } = useI18n();
  const signedIn = useSession((s) => s.status === 'signedIn');
  const { data, error, loading, refreshing, refresh, reload } = useApi(() => tendersApi.mine(), [], { enabled: signedIn });

  const newTender = () => router.push('/tender/new' as Href);
  const intro = (
    <View style={styles.intro}>
      <TenderScene />
      <Text variant="caption" tone="muted">{t('tenders.hub.hint')}</Text>
      {/* Signed out, the gate's sign-in is the one primary action; «مناقصة جديدة» steps back to secondary. */}
      <Button label={t('tenders.hub.new')} icon="add" variant={signedIn ? 'electric' : 'outline'} fullWidth onPress={newTender} />
    </View>
  );

  if (!signedIn) {
    return (
      <Screen scroll>
        <Stack.Screen options={{ title: t('tenders.hub.title') }} />
        {intro}
        <GuestGate />
      </Screen>
    );
  }
  if (loading && !data) return <Screen padded={false}><ListSkeleton rows={4} height={96} /></Screen>;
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
        ListHeaderComponent={
          (data?.items.length ?? 0) > 0 ? (
            intro
          ) : (
            <View style={styles.intro}>
              <TenderScene />
              <Text variant="caption" tone="muted">{t('tenders.hub.hint')}</Text>
            </View>
          )
        }
        ListEmptyComponent={
          <EmptyState
            icon="hammer-outline"
            title={t('tenders.list.empty')}
            action={{ label: t('tenders.hub.new'), onPress: newTender }}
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
  intro: { gap: 12 },
});
