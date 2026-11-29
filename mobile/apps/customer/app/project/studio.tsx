/**
 * OWNER: agent "customer-projects" — Cabin Studio in a WebView (montralift.com/studio) with auth handoff.
 * Params: optional `design` id
 * Stub from the foundation: replace the body, keep the default export.
 */

import { Stack } from 'expo-router';
import { ComingSoon, Screen, useI18n } from '@montra/core';

export default function ProjectStudioScreen() {
  const { t } = useI18n();
  return (
    <Screen padded={false}>
      <Stack.Screen options={{ title: t('projects.screens.studio') }} />
      <ComingSoon />
    </Screen>
  );
}
