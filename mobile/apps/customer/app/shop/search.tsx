/**
 * OWNER: agent "customer-store" — Catalog search with filters.
 * Params: optional `q`
 * Stub from the foundation: replace the body, keep the default export.
 */

import { Stack } from 'expo-router';
import { ComingSoon, Screen, useI18n } from '@montra/core';

export default function ShopSearchScreen() {
  const { t } = useI18n();
  return (
    <Screen padded={false}>
      <Stack.Screen options={{ title: t('store.screens.search') }} />
      <ComingSoon />
    </Screen>
  );
}
