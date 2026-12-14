/** One Montra invoice: bank / InstaPay details, pay from wallet, upload the receipt, status. Shared core screen. */
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { ChargeDetailScreen, useI18n } from '@montra/core';

export default function ChargeDetailRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useI18n();
  return (
    <>
      <Stack.Screen options={{ title: t('common.charges.detail') }} />
      <ChargeDetailScreen id={String(id)} onClosed={() => router.back()} />
    </>
  );
}
