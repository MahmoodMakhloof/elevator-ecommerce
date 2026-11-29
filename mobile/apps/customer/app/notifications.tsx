/**
 * OWNER: agent "customer-market" — In-app notifications inbox (mark read, open the related screen).
 * Stub from the foundation: replace the body, keep the default export.
 */

import { Stack } from 'expo-router';
import { ComingSoon, Screen, useI18n } from '@montra/core';

export default function NotificationsScreen() {
  const { t } = useI18n();
  return (
    <Screen padded={false}>
      <Stack.Screen options={{ title: t('market.screens.notifications') }} />
      <ComingSoon />
    </Screen>
  );
}
