/**
 * OWNER: agent "customer-projects" — Chat assistant (backend chat module).
 * Stub from the foundation: replace the body, keep the default export.
 */

import { Stack } from 'expo-router';
import { ComingSoon, Screen, useI18n } from '@montra/core';

export default function ProjectAssistantScreen() {
  const { t } = useI18n();
  return (
    <Screen padded={false}>
      <Stack.Screen options={{ title: t('projects.screens.assistant') }} />
      <ComingSoon />
    </Screen>
  );
}
