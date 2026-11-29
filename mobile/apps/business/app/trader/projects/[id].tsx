/**
 * OWNER: agent "business-trader" — Project RFQ detail and my offer.
 * Params: `id`
 * Stub from the foundation: replace the body, keep the default export.
 */

import { Stack } from 'expo-router';
import { ComingSoon, Screen, useI18n } from '@montra/core';

export default function TraderProjectsIdScreen() {
  const { t } = useI18n();
  return (
    <Screen padded={false}>
      <Stack.Screen options={{ title: t('trader.screens.project') }} />
      <ComingSoon />
    </Screen>
  );
}
