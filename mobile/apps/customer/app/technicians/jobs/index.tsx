/** OWNER: agent "PROVIDERS". My «اطلب فني» jobs (GET /service-jobs), newest first, with the offer count. */

import { FlatList, StyleSheet, View } from 'react-native';
import { Stack, router } from 'expo-router';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ListSkeleton, Screen,
  ScreenState,
  Text,
  localizedName,
  placeLabel,
  relativeTime,
  servicesApi,
  usePagedList,
  useI18n,
  useTheme,
  useSession,
} from '@montra/core';
import { jobStatusTone } from '../../../src/features/services/status';
import { GuestGate } from '../../../src/components/GuestGate';

export default function MyJobsScreen() {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const signedIn = useSession((s) => s.status === 'signedIn');
  const list = usePagedList((page, signal) => servicesApi.listMyJobs({ page, limit: 20 }, signal), [], { enabled: signedIn });

  if (!signedIn) return <Screen><GuestGate /></Screen>;

  return (
    <Screen padded={false}>
      <Stack.Screen options={{ title: t('services.screens.jobs') }} />
      <ScreenState error={list.items.length ? null : list.error} onRetry={list.reload}>
        <FlatList
          data={list.items}
          keyExtractor={(j) => j.id}
          contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.sm }}
          ListHeaderComponent={
            <View style={styles.gap}>
              <Button label={t('services.jobs.newJob')} icon="add" variant="electric" onPress={() => router.push('/technicians/request')} />
              <Button label={t('contracts.action.myContracts')} icon="document-text-outline" variant="outline" onPress={() => router.push('/technicians/contracts')} style={styles.cta} />
            </View>
          }
          renderItem={({ item }) => (
            <Card onPress={() => router.push({ pathname: '/technicians/jobs/[id]', params: { id: item.id } })} accessibilityLabel={item.title}>
              <View style={styles.gap}>
                <View style={styles.row}>
                  <Text variant="bodyStrong" numberOfLines={1} style={styles.flex}>
                    {item.title}
                  </Text>
                  <Badge label={t(`services.status.${item.status}`)} tone={jobStatusTone(item.status)} />
                </View>
                <Text variant="small" tone="muted">
                  {localizedName(item.category, locale)} · {item.reference} · {placeLabel(item, locale)} · {relativeTime(item.createdAt, t)}
                </Text>
                <Text variant="caption" tone={item.offersCount ? 'electric' : 'muted'}>
                  {t('services.jobs.offers', { count: item.offersCount })}
                </Text>
              </View>
            </Card>
          )}
          ListEmptyComponent={list.loading ? <ListSkeleton /> : <EmptyState icon="construct-outline" title={t('services.jobs.empty')} />}
          onEndReached={() => void list.loadMore()}
          onEndReachedThreshold={0.4}
          refreshing={list.refreshing}
          onRefresh={() => void list.refresh()}
        />
      </ScreenState>
    </Screen>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  cta: { marginBottom: 8 },
});
