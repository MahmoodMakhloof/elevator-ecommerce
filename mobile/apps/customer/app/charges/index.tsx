/** «فواتير مونترا»: my invoices (commission, featured listings): pay by wallet or transfer receipt. Shared core screen. */
import { router, Stack } from 'expo-router';
import { ChargesListScreen, useI18n, useSession } from '@montra/core';
import { SignInPrompt } from '../../src/components/SignInPrompt';

export default function ChargesScreen() {
  const { t } = useI18n();
  const signedIn = useSession((s) => s.status === 'signedIn');
  return (
    <>
      <Stack.Screen options={{ title: t('common.charges.title') }} />
      {signedIn ? <ChargesListScreen onOpen={(id) => router.push({ pathname: '/charges/[id]', params: { id } })} /> : <SignInPrompt context="charges" />}
    </>
  );
}
