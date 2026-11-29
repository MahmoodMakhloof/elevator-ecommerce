/**
 * OWNER: agent "customer-store" — Items of one brand.
 * Params: `id` brand id or slug
 * Stub from the foundation: replace the body, keep the default export.
 */

import { Stack } from 'expo-router';
import { ComingSoon, Screen, useI18n } from '@montra/core';

export default function ShopBrandIdScreen() {
  const { t } = useI18n();
  return (
    <Screen padded={false}>
      <Stack.Screen options={{ title: t('store.screens.brand') }} />
      <ComingSoon />
    </Screen>
  );
}
