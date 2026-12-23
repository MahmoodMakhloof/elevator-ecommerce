/** OWNER: agent "COMPLETE-SERVICES". «عقود الصيانة» (provider): my maintenance contracts and a new offer. */

import { FlatList } from 'react-native';
import { Stack, router } from 'expo-router';
import { Button, EmptyState, ErrorState, ListSkeleton, Screen, Text, contractsApi, usePagedList, useI18n, useSession, useTheme } from '@montra/core';
import { ContractRow } from '../../../src/features/services/ContractKit';
import { signedInOnly } from '../../../src/components/signedInOnly';

function ProviderContractsScreen() {
  const { t } = useI18n();
  const theme = useTheme();
  // Maintenance contracts are a company product (owner, 2026-12-21).
  const isCompany = useSession((s) => s.user?.proType === 'COMPANY');
  const list = usePagedList((page, signal) => contractsApi.providerContracts({ page }, signal), [], { enabled: isCompany });
  if (!isCompany) {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('contracts.screens.provider') }} />
        <EmptyState icon="document-text-outline" title={t('contracts.companyOnly.title')} message={t('contracts.companyOnly.body')} action={{ label: t('contracts.companyOnly.jobs'), onPress: () => router.replace('/provider') }} />
      </Screen>
    );
  }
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

export default signedInOnly('contracts.screens.provider', ProviderContractsScreen);
