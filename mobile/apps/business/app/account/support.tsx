/**
 * OWNER: agent "business-factory-shared" — Support tickets and WhatsApp contact.
 * Stub from the foundation: replace the body, keep the default export.
 */

import { Stack } from 'expo-router';
import { ComingSoon, Screen, useI18n } from '@montra/core';

export default function AccountSupportScreen() {
  const { t } = useI18n();
  return (
    <Screen padded={false}>
      <Stack.Screen options={{ title: t('shared.screens.support') }} />
      <ComingSoon />
    </Screen>
  );
}
