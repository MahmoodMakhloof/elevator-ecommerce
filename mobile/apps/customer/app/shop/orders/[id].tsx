/**
 * OWNER: agent "customer-store" — Order detail, status timeline, invoice, review.
 * Params: `id` order id
 * Stub from the foundation: replace the body, keep the default export.
 */

import { Stack } from 'expo-router';
import { ComingSoon, Screen, useI18n } from '@montra/core';

export default function ShopOrdersIdScreen() {
  const { t } = useI18n();
  return (
    <Screen padded={false}>
      <Stack.Screen options={{ title: t('store.screens.order') }} />
      <ComingSoon />
    </Screen>
  );
}
