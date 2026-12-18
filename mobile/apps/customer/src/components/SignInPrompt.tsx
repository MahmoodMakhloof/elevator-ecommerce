/** OWNER: foundation. Shown in place of private content for guests. */

import { EmptyState, useI18n } from '@montra/core';
import { useRequireAuth } from '../lib/auth';

/** Screens that give the gate its own title (nav.signInPrompt.titles.<context>). */
export type SignInContext =
  | 'requests'
  | 'favorites'
  | 'checkout'
  | 'chat'
  | 'charges'
  | 'invite'
  | 'profile'
  | 'wallet'
  | 'loyalty'
  | 'orders'
  | 'returns';

export function SignInPrompt({
  title,
  message,
  context,
  secondaryAction,
}: {
  title?: string;
  message?: string;
  /** Picks a screen-specific title; without it the neutral «سجّل الدخول للمتابعة» is used. */
  context?: SignInContext;
  secondaryAction?: { label: string; onPress: () => void };
}) {
  const { t } = useI18n();
  const requireAuth = useRequireAuth();
  return (
    <EmptyState
      icon="person-circle-outline"
      title={title ?? (context ? t(`nav.signInPrompt.titles.${context}`) : t('nav.signInPrompt.title'))}
      message={message ?? t('nav.signInPrompt.message')}
      action={{ label: t('common.signIn'), onPress: () => requireAuth(), icon: 'logo-whatsapp' }}
      secondaryAction={secondaryAction}
    />
  );
}
