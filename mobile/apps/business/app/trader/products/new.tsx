/**
 * OWNER: agent "business-trader" — Add a listing (camera-first).
 * Stub from the foundation: replace the body, keep the default export.
 */

import { Stack } from 'expo-router';
import { ComingSoon, Screen, useI18n } from '@montra/core';

export default function TraderProductsNewScreen() {
  const { t } = useI18n();
  return (
    <Screen padded={false}>
      <Stack.Screen options={{ title: t('trader.screens.newProduct') }} />
      <ComingSoon />
    </Screen>
  );
}
