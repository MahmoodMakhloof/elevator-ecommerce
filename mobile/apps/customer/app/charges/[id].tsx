/** One Montra invoice: bank / InstaPay details, pay from wallet, upload the receipt, status. Shared core screen. */
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { ChargeDetailScreen, useI18n, useSession } from '@montra/core';
import { SignInPrompt } from '../../src/components/SignInPrompt';

export default function ChargeDetailRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useI18n();
  const signedIn = useSession((s) => s.status === 'signedIn');
  return (
    <>
      <Stack.Screen options={{ title: t('common.charges.detail') }} />
      {signedIn ? <ChargeDetailScreen id={String(id)} onClosed={() => router.back()} /> : <SignInPrompt context="charges" />}
    </>
  );
}
