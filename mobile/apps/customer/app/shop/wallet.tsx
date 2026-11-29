/**
 * OWNER: agent "customer-store" — Wallet balance, top-up, history.
 * Stub from the foundation: replace the body, keep the default export.
 */

import { Stack } from 'expo-router';
import { ComingSoon, Screen, useI18n } from '@montra/core';

export default function ShopWalletScreen() {
  const { t } = useI18n();
  return (
    <Screen padded={false}>
      <Stack.Screen options={{ title: t('store.screens.wallet') }} />
      <ComingSoon />
    </Screen>
  );
}
