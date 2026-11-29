/**
 * OWNER: agent "business-trader" — One market request (marks seen) with the offer form: prices/options, agent, origin, warranty, delivery, note; withdraw; decline.
 * Params: `id` part request id (also opened from push 'trader-request')
 * Stub from the foundation: replace the body, keep the default export.
 */

import { Stack } from 'expo-router';
import { ComingSoon, Screen, useI18n } from '@montra/core';

export default function TraderRequestIdScreen() {
  const { t } = useI18n();
  return (
    <Screen padded={false}>
      <Stack.Screen options={{ title: t('trader.screens.request') }} />
      <ComingSoon />
    </Screen>
  );
}
