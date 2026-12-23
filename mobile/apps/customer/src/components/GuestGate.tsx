/** Shown in place of a private screen for guests: the NoPermission guest variant with a sign-in action. */

import { Stack } from 'expo-router';
import { NoPermission, useI18n } from '@montra/core';
import { useRequireAuth } from '../lib/auth';

/** `title` names the screen in the header (its own <Stack.Screen> is not rendered for a guest). */
export function GuestGate({ title }: { title?: string }) {
  const { t } = useI18n();
  const requireAuth = useRequireAuth();
  return (
    <>
      {title ? <Stack.Screen options={{ title }} /> : null}
      <NoPermission guest action={{ label: t('common.signIn'), onPress: () => requireAuth(), icon: 'logo-whatsapp' }} />
    </>
  );
}
