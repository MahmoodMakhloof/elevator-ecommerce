/**
 * OWNER: agent "customer-store" — Checkout: address, shipping, payment method, confirm (requireAuth).
 * Stub from the foundation: replace the body, keep the default export.
 */

import { Stack } from 'expo-router';
import { ComingSoon, Screen, useI18n } from '@montra/core';

export default function ShopCheckoutScreen() {
  const { t } = useI18n();
  return (
    <Screen padded={false}>
      <Stack.Screen options={{ title: t('store.screens.checkout') }} />
      <ComingSoon />
    </Screen>
  );
}
