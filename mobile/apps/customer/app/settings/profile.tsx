/**
 * OWNER: agent "customer-market" — Name and phone (read-only phone).
 * Stub from the foundation: replace the body, keep the default export.
 */

import { Stack } from 'expo-router';
import { ComingSoon, Screen, useI18n } from '@montra/core';

export default function SettingsProfileScreen() {
  const { t } = useI18n();
  return (
    <Screen padded={false}>
      <Stack.Screen options={{ title: t('account.screens.profile') }} />
      <ComingSoon />
    </Screen>
  );
}
