/** OWNER: agent "COMPLETE-SERVICES". One maintenance contract (provider): log visits, withdraw, cancel, renew. */

import { Stack, router, useLocalSearchParams } from 'expo-router';
import { ErrorState, Loading, Screen, contractsApi, useApi, useI18n } from '@montra/core';
import { ContractView } from '../../../src/features/services/ContractKit';
import { signedInOnly } from '../../../src/components/signedInOnly';

function ProviderContractScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useI18n();
  const { data, error, loading, refreshing, refresh, reload, setData } = useApi((signal) => contractsApi.providerContract(String(id), signal), [id]);
  if (loading && !data) return <Loading />;
  if (error || !data) return <ErrorState error={error} onRetry={reload} />;
  return (
    <Screen scroll refreshing={refreshing} onRefresh={refresh}>
      <Stack.Screen options={{ title: t('contracts.screens.detail') }} />
      <ContractView role="provider" c={data} onChange={(c) => setData(c)} onRenewed={(n) => router.replace({ pathname: '/provider/contract/[id]', params: { id: n.id } })} />
    </Screen>
  );
}

export default signedInOnly('contracts.screens.detail', ProviderContractScreen);
