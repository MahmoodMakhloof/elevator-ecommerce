/**
 * OWNER: agent "business-factory-shared" — Settlement history.
 * Stub from the foundation: replace the body, keep the default export.
 */

import { Stack } from 'expo-router';
import { ComingSoon, Screen, useI18n } from '@montra/core';

export default function AccountSettlementsScreen() {
  const { t } = useI18n();
  return (
    <Screen padded={false}>
      <Stack.Screen options={{ title: t('shared.screens.settlements') }} />
      <ComingSoon />
    </Screen>
  );
}
