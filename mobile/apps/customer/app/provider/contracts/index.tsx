/** OWNER: agent "COMPLETE-SERVICES". «عقود الصيانة» (provider): my maintenance contracts and a new offer. */

import { FlatList } from 'react-native';
import { Stack, router } from 'expo-router';
import { Button, EmptyState, ErrorState, ListSkeleton, Screen, Text, contractsApi, usePagedList, useI18n, useTheme } from '@montra/core';
import { ContractRow } from '../../../src/features/services/ContractKit';

export default function ProviderContractsScreen() {
  const { t } = useI18n();
  const theme = useTheme();
  const list = usePagedList((page, signal) => contractsApi.providerContracts({ page }, signal), []);
  return (
    <Screen padded={false}>
      <Stack.Screen options={{ title: t('contracts.screens.provider') }} />
      {list.error && !list.items.length ? (
        <ErrorState error={list.error} onRetry={list.reload} />
      ) : (
        <FlatList
          data={list.items}
          keyExtractor={(c) => c.id}
          contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.sm }}
          ListHeaderComponent={
            <>
              <Text variant="small" tone="muted">
                {t('contracts.intro.provider')}
              </Text>
              <Button label={t('contracts.action.newOffer')} icon="add" variant="electric" onPress={() => router.push('/provider/contract/new')} />
            </>
          }
          renderItem={({ item }) => (
            <ContractRow c={item} party={item.customerContact?.name ?? item.buildingAddress} onPress={() => router.push({ pathname: '/provider/contract/[id]', params: { id: item.id } })} />
          )}
          ListEmptyComponent={list.loading ? <ListSkeleton /> : <EmptyState icon="document-text-outline" title={t('contracts.empty.provider')} />}
          onEndReached={() => void list.loadMore()}
          onEndReachedThreshold={0.4}
          refreshing={list.refreshing}
          onRefresh={() => void list.refresh()}
        />
      )}
    </Screen>
  );
}
