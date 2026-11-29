/**
 * OWNER: agent "customer-projects" — New quote request.
 * Stub from the foundation: replace the body, keep the default export.
 */

import { Stack } from 'expo-router';
import { ComingSoon, Screen, useI18n } from '@montra/core';

export default function ProjectQuotesNewScreen() {
  const { t } = useI18n();
  return (
    <Screen padded={false}>
      <Stack.Screen options={{ title: t('projects.screens.newQuote') }} />
      <ComingSoon />
    </Screen>
  );
}
