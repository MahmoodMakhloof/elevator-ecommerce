/** «فواتير مونترا»: my invoices (commission, featured listings): pay by wallet or transfer receipt. Shared core screen. */
import { router, Stack } from 'expo-router';
import { ChargesListScreen, useI18n } from '@montra/core';

export default function ChargesScreen() {
  const { t } = useI18n();
  return (
    <>
      <Stack.Screen options={{ title: t('common.charges.title') }} />
      <ChargesListScreen onOpen={(id) => router.push({ pathname: '/account/charges/[id]', params: { id } })} />
    </>
  );
}
