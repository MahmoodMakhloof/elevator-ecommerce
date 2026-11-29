/**
 * OWNER: agent "customer-store" — Item detail: images, price, specs, add to cart.
 * Params: `id` item id or slug
 * Stub from the foundation: replace the body, keep the default export.
 */

import { Stack } from 'expo-router';
import { ComingSoon, Screen, useI18n } from '@montra/core';

export default function ShopItemIdScreen() {
  const { t } = useI18n();
  return (
    <Screen padded={false}>
      <Stack.Screen options={{ title: t('store.screens.item') }} />
      <ComingSoon />
    </Screen>
  );
}
