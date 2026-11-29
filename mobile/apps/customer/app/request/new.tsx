/**
 * OWNER: agent "customer-market" — Create a part request: photos, voice note, quick chips, category, country/region, quantity.
 * Params: optional `photo` (local uri from the home camera)
 * Stub from the foundation: replace the body, keep the default export.
 */

import { Stack } from 'expo-router';
import { ComingSoon, Screen, useI18n } from '@montra/core';

export default function RequestNewScreen() {
  const { t } = useI18n();
  return (
    <Screen padded={false}>
      <Stack.Screen options={{ title: t('market.screens.newRequest') }} />
      <ComingSoon />
    </Screen>
  );
}
