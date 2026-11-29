/**
 * OWNER: agent "business-factory-shared" — Profile, language, notification settings, sign out.
 * Stub from the foundation: replace the body, keep the default export.
 */

import { Stack } from 'expo-router';
import { ComingSoon, Screen, useI18n } from '@montra/core';

export default function AccountSettingsScreen() {
  const { t } = useI18n();
  return (
    <Screen padded={false}>
      <Stack.Screen options={{ title: t('shared.screens.settings') }} />
      <ComingSoon />
    </Screen>
  );
}
