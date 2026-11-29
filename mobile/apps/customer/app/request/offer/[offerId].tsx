/**
 * OWNER: agent "customer-market" — Offer detail: options, trader badge, reveal contact (call/WhatsApp), rate.
 * Params: `offerId`; `requestId` (to reload the request)
 * Stub from the foundation: replace the body, keep the default export.
 */

import { Stack } from 'expo-router';
import { ComingSoon, Screen, useI18n } from '@montra/core';

export default function RequestOfferOfferIdScreen() {
  const { t } = useI18n();
  return (
    <Screen padded={false}>
      <Stack.Screen options={{ title: t('market.screens.offer') }} />
      <ComingSoon />
    </Screen>
  );
}
