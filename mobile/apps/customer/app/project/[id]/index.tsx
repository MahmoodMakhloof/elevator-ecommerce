/**
 * OWNER: agent "customer-projects" — Project detail: BOM, status.
 * Params: `id` project id
 * Stub from the foundation: replace the body, keep the default export.
 */

import { Stack } from 'expo-router';
import { ComingSoon, Screen, useI18n } from '@montra/core';

export default function ProjectIdScreen() {
  const { t } = useI18n();
  return (
    <Screen padded={false}>
      <Stack.Screen options={{ title: t('projects.screens.project') }} />
      <ComingSoon />
    </Screen>
  );
}
