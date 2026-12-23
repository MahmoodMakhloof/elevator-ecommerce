/**
 * OWNER: agent "PROVIDERS". My «اطلب فني» jobs (GET /service-jobs), newest first, with the offer
 * count. «طلب جديد» is pinned at the bottom and «عقودي» sits in the header, so the list owns the screen.
 */

import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { Stack, router } from 'expo-router';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Icon,
  ListSkeleton,
  Screen,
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

  if (!signedIn) return <Screen><GuestGate title={t('services.screens.jobs')} /></Screen>;

  const newJob = () => router.push('/technicians/request');
  return (
    <Screen padded={false} edges={['bottom']} footer={list.items.length ? <Button label={t('services.jobs.newJob')} icon="add" fullWidth onPress={newJob} /> : undefined}>
      <Stack.Screen
        options={{
          title: t('services.screens.jobs'),
          headerRight: () => (
            <Pressable onPress={() => router.push('/technicians/contracts')} accessibilityRole="button" hitSlop={4} style={({ pressed }) => [styles.contracts, pressed && styles.pressed]}>
              <Icon name="document-text-outline" size={18} color={theme.colors.actionText} />
              <Text variant="label" style={{ color: theme.colors.actionText }}>
                {t('contracts.action.myContracts')}
              </Text>
            </Pressable>
          ),
        }}
      />
      <ScreenState error={list.items.length ? null : list.error} onRetry={list.reload}>
        <FlatList
          data={list.items}
          keyExtractor={(j) => j.id}
          contentContainerStyle={styles.list}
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
          ListEmptyComponent={list.loading ? <ListSkeleton /> : <EmptyState icon="construct-outline" title={t('services.jobs.empty')} action={{ label: t('services.directory.requestCta'), onPress: newJob }} />}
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
  list: { padding: 16, gap: 12, flexGrow: 1 },
  gap: { gap: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  contracts: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 6, marginEnd: 16 },
  pressed: { opacity: 0.6 },
});
