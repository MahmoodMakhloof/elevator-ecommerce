/**
 * «غير متاح لصلاحيتك»: where a team member lands when it opens a screen its
 * role may not use (memberRouteGuard.ts). One way out: back to its home.
 */

import { router } from 'expo-router';
import { EmptyState, Screen, useI18n } from '@montra/core';

export default function RoleBlockedScreen() {
  const { t } = useI18n();
  return (
    <Screen edges={['top', 'bottom']}>
      <EmptyState
        icon="lock-closed-outline"
        title={t('nav.roleBlocked.title')}
        message={t('nav.roleBlocked.message')}
        action={{ label: t('nav.roleBlocked.home'), onPress: () => router.replace('/'), icon: 'home-outline' }}
      />
    </Screen>
  );
}
