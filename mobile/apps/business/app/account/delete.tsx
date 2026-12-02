/**
 * OWNER: agent "ACCOUNT" — Settings → «حذف الحساب» for traders and cabin factories.
 * Core's DeleteAccountForm does the work; the server deactivates the trader
 * profile (offers withdrawn, no more market dispatch) and keeps the books.
 */

import * as WebBrowser from 'expo-web-browser';
import { router, Stack } from 'expo-router';
import { config, DeleteAccountForm, Screen, useI18n } from '@montra/core';

export default function BusinessDeleteAccountScreen() {
  const { t } = useI18n();
  return (
    <Screen scroll>
      <Stack.Screen options={{ title: t('common.deleteAccount.title') }} />
      <DeleteAccountForm
        audience="business"
        onLearnMore={() => void WebBrowser.openBrowserAsync(`${config.webUrl}/account/delete`).catch(() => undefined)}
        onDeleted={() => router.replace('/(auth)/sign-in')}
      />
    </Screen>
  );
}
