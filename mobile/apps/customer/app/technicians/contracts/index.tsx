/** OWNER: agent "COMPLETE-SERVICES". «عقودي»: maintenance contracts offered to me (GET /service-contracts). */

import { FlatList } from 'react-native';
import { Stack, router } from 'expo-router';
import { EmptyState, ListSkeleton, Screen, ScreenState, Text, contractsApi, usePagedList, useI18n, useTheme, useSession } from '@montra/core';
import { ContractRow } from '../../../src/features/services/ContractKit';
import { GuestGate } from '../../../src/components/GuestGate';

export default function MyContractsScreen() {
  const { t } = useI18n();
  const theme = useTheme();
  const signedIn = useSession((s) => s.status === 'signedIn');
  const list = usePagedList((page, signal) => contractsApi.myContracts({ page }, signal), [], { enabled: signedIn });
  if (!signedIn) return <Screen><GuestGate title={t('contracts.screens.mine')} /></Screen>;

  return (
    <Screen padded={false}>
      <Stack.Screen options={{ title: t('contracts.screens.mine') }} />
      <ScreenState error={list.items.length ? null : list.error} onRetry={list.reload}>
        <FlatList
          data={list.items}
          keyExtractor={(c) => c.id}
          contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.sm, flexGrow: 1 }}
          ListHeaderComponent={
            <Text variant="small" tone="muted">
              {t('contracts.intro.customer')}
            </Text>
          }
          renderItem={({ item }) => (
            <ContractRow c={item} party={item.provider.displayName} onPress={() => router.push({ pathname: '/technicians/contracts/[id]', params: { id: item.id } })} />
          )}
          ListEmptyComponent={
            list.loading ? (
              <ListSkeleton />
            ) : (
              <EmptyState
                icon="document-text-outline"
                title={t('contracts.empty.customer')}
                message={t('contracts.empty.customerHint')}
                action={{ label: t('services.directory.requestCta'), onPress: () => router.push('/technicians/request') }}
              />
            )
          }
          onEndReached={() => void list.loadMore()}
          onEndReachedThreshold={0.4}
          refreshing={list.refreshing}
          onRefresh={() => void list.refresh()}
        />
      </ScreenState>
    </Screen>
  );
}
