/** OWNER: foundation. */

import { router, Stack } from 'expo-router';
import { EmptyState, Screen, useI18n } from '@montra/core';

export default function NotFoundScreen() {
  const { t } = useI18n();
  return (
    <Screen>
      <Stack.Screen options={{ title: t('nav.notFound.title') }} />
      <EmptyState
        icon="help-circle-outline"
        title={t('nav.notFound.title')}
        message={t('nav.notFound.message')}
        action={{ label: t('nav.notFound.goHome'), onPress: () => router.replace('/') }}
      />
    </Screen>
  );
}
