/**
 * OWNER: agent "customer-market" — Request detail with offers (cheapest first), close/cancel, polling for new offers.
 * Params: `id` request id; optional `rate` offer id → open the rating sheet (from push 'rate-offer')
 * Stub from the foundation: replace the body, keep the default export.
 */

import { Stack } from 'expo-router';
import { ComingSoon, Screen, useI18n } from '@montra/core';

export default function RequestIdScreen() {
  const { t } = useI18n();
  return (
    <Screen padded={false}>
      <Stack.Screen options={{ title: t('market.screens.request') }} />
      <ComingSoon />
    </Screen>
  );
}
