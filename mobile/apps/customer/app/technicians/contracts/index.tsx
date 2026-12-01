/** OWNER: agent "COMPLETE-SERVICES". «عقودي»: maintenance contracts offered to me (GET /service-contracts). */

import { FlatList } from 'react-native';
import { Stack, router } from 'expo-router';
import { EmptyState, ErrorState, Loading, Screen, Text, contractsApi, usePagedList, useI18n, useTheme } from '@montra/core';
import { ContractRow } from '../../../src/features/services/ContractKit';

export default function MyContractsScreen() {
  const { t } = useI18n();
  const theme = useTheme();
  const list = usePagedList((page, signal) => contractsApi.myContracts({ page }, signal), []);
  return (
    <Screen padded={false}>
      <Stack.Screen options={{ title: t('contracts.screens.mine') }} />
      {list.error && !list.items.length ? (
        <ErrorState error={list.error} onRetry={list.reload} />
      ) : (
        <FlatList
          data={list.items}
          keyExtractor={(c) => c.id}
          contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.sm }}
          ListHeaderComponent={
            <Text variant="small" tone="muted">
              {t('contracts.intro.customer')}
            </Text>
          }
          renderItem={({ item }) => (
            <ContractRow c={item} party={item.provider.displayName} onPress={() => router.push({ pathname: '/technicians/contracts/[id]', params: { id: item.id } })} />
          )}
          ListEmptyComponent={list.loading ? <Loading /> : <EmptyState icon="document-text-outline" title={t('contracts.empty.customer')} />}
          onEndReached={() => void list.loadMore()}
          onEndReachedThreshold={0.4}
          refreshing={list.refreshing}
          onRefresh={() => void list.refresh()}
        />
      )}
    </Screen>
  );
}
