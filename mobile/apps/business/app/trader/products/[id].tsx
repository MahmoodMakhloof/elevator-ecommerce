/**
 * OWNER: agent "business-trader" — Edit a listing.
 * Params: `id` listing id
 * Stub from the foundation: replace the body, keep the default export.
 */

import { Stack } from 'expo-router';
import { ComingSoon, Screen, useI18n } from '@montra/core';

export default function TraderProductsIdScreen() {
  const { t } = useI18n();
  return (
    <Screen padded={false}>
      <Stack.Screen options={{ title: t('trader.screens.product') }} />
      <ComingSoon />
    </Screen>
  );
}
