/** OWNER: foundation. Shown in place of private content for guests. */

import { EmptyState, useI18n } from '@montra/core';
import { useRequireAuth } from '../lib/auth';

export function SignInPrompt({ title, message }: { title?: string; message?: string }) {
  const { t } = useI18n();
  const requireAuth = useRequireAuth();
  return (
    <EmptyState
      icon="person-circle-outline"
      title={title ?? t('nav.signInPrompt.title')}
      message={message ?? t('nav.signInPrompt.message')}
      action={{ label: t('common.signIn'), onPress: () => requireAuth(), icon: 'logo-whatsapp' }}
    />
  );
}
