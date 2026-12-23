/** OWNER: agent "COMPLETE-SERVICES". One maintenance contract (customer): accept/decline, confirm or dispute visits, request a needed part, cancel. */

import { Stack, router, useLocalSearchParams } from 'expo-router';
import { ErrorState, DetailSkeleton, Screen, contractsApi, useApi, useI18n, useSession } from '@montra/core';
import { ContractView } from '../../../src/features/services/ContractKit';
import { EMPTY_DRAFT, hasContent, loadDraft } from '../../../src/features/market/draft';
import { MarketKeys, setChunkedJson } from '../../../src/features/market/storage';
import { GuestGate } from '../../../src/components/GuestGate';

/**
 * «اطلب القطعة»: the issue's part-request draft goes into the request form's
 * saved draft (unless the customer has another request in progress), then the
 * form opens pre-filled; the customer adds photos, reviews and sends it.
 */
async function openPartDraft(d: contractsApi.PartDraft) {
  const current = await loadDraft().catch(() => null);
  if (!hasContent(current)) {
    await setChunkedJson(MarketKeys.draft, {
      ...EMPTY_DRAFT,
      title: d.title,
      description: d.description,
      brand: d.brand ?? '',
      countryCode: d.countryCode,
      regionId: d.regionId ?? '',
      city: d.city ?? '',
    }).catch(() => undefined);
  }
  router.push({ pathname: '/request/new', params: { title: d.title, ...(d.brand ? { brand: d.brand } : {}) } });
}

export default function ContractScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useI18n();
  const signedIn = useSession((s) => s.status === 'signedIn');
  const { data, error, loading, refreshing, refresh, reload, setData } = useApi((signal) => contractsApi.getContract(String(id), signal), [id], { enabled: signedIn });
  if (!signedIn) return <Screen><GuestGate title={t('contracts.screens.detail')} /></Screen>;
  if (loading && !data) return <DetailSkeleton />;
  if (error || !data) return <ErrorState error={error} onRetry={reload} />;
  return (
    <Screen scroll refreshing={refreshing} onRefresh={refresh}>
      <Stack.Screen options={{ title: t('contracts.screens.detail') }} />
      <ContractView
        role="customer"
        c={data}
        onChange={(c) => setData(c)}
        onOpenPart={(pid) => router.push({ pathname: '/request/[id]', params: { id: pid } })}
        onRequestPart={(d) => void openPartDraft(d)}
      />
    </Screen>
  );
}
