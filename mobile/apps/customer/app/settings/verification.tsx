/**
 * OWNER: agent "customer-market" — Technician/company verification: status, required documents, upload, submit.
 * Stub from the foundation: replace the body, keep the default export.
 */

import { Stack } from 'expo-router';
import { ComingSoon, Screen, useI18n } from '@montra/core';

export default function SettingsVerificationScreen() {
  const { t } = useI18n();
  return (
    <Screen padded={false}>
      <Stack.Screen options={{ title: t('market.screens.verification') }} />
      <ComingSoon />
    </Screen>
  );
}
