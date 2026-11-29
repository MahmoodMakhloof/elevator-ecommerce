/**
 * OWNER: agent "customer-projects" — Cabin order detail and payment.
 * Params: `id`
 * Stub from the foundation: replace the body, keep the default export.
 */

import { Stack } from 'expo-router';
import { ComingSoon, Screen, useI18n } from '@montra/core';

export default function ProjectCabinOrdersIdScreen() {
  const { t } = useI18n();
  return (
    <Screen padded={false}>
      <Stack.Screen options={{ title: t('projects.screens.cabinOrder') }} />
      <ComingSoon />
    </Screen>
  );
}
