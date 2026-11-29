/**
 * OWNER: agent "customer-store" — Loyalty points and rewards.
 * Stub from the foundation: replace the body, keep the default export.
 */

import { Stack } from 'expo-router';
import { ComingSoon, Screen, useI18n } from '@montra/core';

export default function ShopLoyaltyScreen() {
  const { t } = useI18n();
  return (
    <Screen padded={false}>
      <Stack.Screen options={{ title: t('store.screens.loyalty') }} />
      <ComingSoon />
    </Screen>
  );
}
