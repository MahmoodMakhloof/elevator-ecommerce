/**
 * OWNER: agent "business-factory-shared" — Cabin order detail: build spec, status updates.
 * Params: `id`
 * Stub from the foundation: replace the body, keep the default export.
 */

import { Stack } from 'expo-router';
import { ComingSoon, Screen, useI18n } from '@montra/core';

export default function FactoryCabinOrdersIdScreen() {
  const { t } = useI18n();
  return (
    <Screen padded={false}>
      <Stack.Screen options={{ title: t('factory.screens.cabinOrder') }} />
      <ComingSoon />
    </Screen>
  );
}
