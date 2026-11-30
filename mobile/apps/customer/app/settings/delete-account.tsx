/**
 * OWNER: agent "ACCOUNT" — Account → «حذف الحساب» (App Store 5.1.1(v) / Google Play).
 * The flow lives in core's DeleteAccountForm (shared with the business app); this
 * screen only frames it. Signed-out users are sent back to the account tab.
 */

import { Redirect, router, Stack } from 'expo-router';
import { DeleteAccountForm, Screen, useI18n, useSession } from '@montra/core';
import { openWebPage } from '../../src/features/account/links';

export default function DeleteAccountScreen() {
  const { t } = useI18n();
  const signedIn = useSession((s) => s.status === 'signedIn');
  if (!signedIn) return <Redirect href="/account" />;

  return (
    <Screen scroll>
      <Stack.Screen options={{ title: t('common.deleteAccount.title') }} />
      <DeleteAccountForm
        audience="customer"
        onLearnMore={() => void openWebPage('/account/delete')}
        onDeleted={() => router.replace('/')}
      />
    </Screen>
  );
}
