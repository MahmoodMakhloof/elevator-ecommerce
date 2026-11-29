/**
 * OWNER: agent "business-trader" — Sub-order detail: accept, prepare, ship, delivery note.
 * Params: `id`
 * Stub from the foundation: replace the body, keep the default export.
 */

import { Stack } from 'expo-router';
import { ComingSoon, Screen, useI18n } from '@montra/core';

export default function TraderSubOrdersIdScreen() {
  const { t } = useI18n();
  return (
    <Screen padded={false}>
      <Stack.Screen options={{ title: t('trader.screens.subOrder') }} />
      <ComingSoon />
    </Screen>
  );
}
