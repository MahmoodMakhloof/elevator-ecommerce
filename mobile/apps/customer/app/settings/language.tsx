/**
 * OWNER: agent "customer-market" — Language picker (uses useI18n().setLocale; restarts on direction change).
 * Stub from the foundation: replace the body, keep the default export.
 */

import { Stack } from 'expo-router';
import { ComingSoon, Screen, useI18n } from '@montra/core';

export default function SettingsLanguageScreen() {
  const { t } = useI18n();
  return (
    <Screen padded={false}>
      <Stack.Screen options={{ title: t('account.screens.language') }} />
      <ComingSoon />
    </Screen>
  );
}
