/**
 * OWNER: agent "customer-store" — Category listing (sub-categories + items).
 * Params: `id` category id
 * Stub from the foundation: replace the body, keep the default export.
 */

import { Stack } from 'expo-router';
import { ComingSoon, Screen, useI18n } from '@montra/core';

export default function ShopCategoryIdScreen() {
  const { t } = useI18n();
  return (
    <Screen padded={false}>
      <Stack.Screen options={{ title: t('store.screens.category') }} />
      <ComingSoon />
    </Screen>
  );
}
