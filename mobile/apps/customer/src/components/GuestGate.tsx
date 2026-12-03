/** Shown in place of a private screen for guests: the NoPermission guest variant with a sign-in action. */

import { NoPermission, useI18n } from '@montra/core';
import { useRequireAuth } from '../lib/auth';

export function GuestGate() {
  const { t } = useI18n();
  const requireAuth = useRequireAuth();
  return <NoPermission guest action={{ label: t('common.signIn'), onPress: () => requireAuth(), icon: 'logo-whatsapp' }} />;
}
