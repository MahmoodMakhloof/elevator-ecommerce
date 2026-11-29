/**
 * OWNER: agent "business-trader" — Categories I receive requests for and countries I export to.
 * Stub from the foundation: replace the body, keep the default export.
 */

import { Stack } from 'expo-router';
import { ComingSoon, Screen, useI18n } from '@montra/core';

export default function TraderMarketSettingsScreen() {
  const { t } = useI18n();
  return (
    <Screen padded={false}>
      <Stack.Screen options={{ title: t('trader.screens.marketSettings') }} />
      <ComingSoon />
    </Screen>
  );
}
