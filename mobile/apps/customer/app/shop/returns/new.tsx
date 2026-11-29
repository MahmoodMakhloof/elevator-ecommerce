/**
 * OWNER: agent "customer-store" — New return request for an order line.
 * Params: `orderId`
 * Stub from the foundation: replace the body, keep the default export.
 */

import { Stack } from 'expo-router';
import { ComingSoon, Screen, useI18n } from '@montra/core';

export default function ShopReturnsNewScreen() {
  const { t } = useI18n();
  return (
    <Screen padded={false}>
      <Stack.Screen options={{ title: t('store.screens.newReturn') }} />
      <ComingSoon />
    </Screen>
  );
}
