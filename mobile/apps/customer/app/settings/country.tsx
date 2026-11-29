/**
 * OWNER: agent "customer-market" — Default delivery country picker.
 * Stub from the foundation: replace the body, keep the default export.
 */

import { Stack } from 'expo-router';
import { ComingSoon, Screen, useI18n } from '@montra/core';

export default function SettingsCountryScreen() {
  const { t } = useI18n();
  return (
    <Screen padded={false}>
      <Stack.Screen options={{ title: t('account.screens.country') }} />
      <ComingSoon />
    </Screen>
  );
}
