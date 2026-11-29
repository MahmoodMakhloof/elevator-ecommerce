/**
 * OWNER: agent "business-factory-shared" — Cabin catalog item / price edit.
 * Params: `id`
 * Stub from the foundation: replace the body, keep the default export.
 */

import { Stack } from 'expo-router';
import { ComingSoon, Screen, useI18n } from '@montra/core';

export default function FactoryCatalogIdScreen() {
  const { t } = useI18n();
  return (
    <Screen padded={false}>
      <Stack.Screen options={{ title: t('factory.screens.catalogItem') }} />
      <ComingSoon />
    </Screen>
  );
}
