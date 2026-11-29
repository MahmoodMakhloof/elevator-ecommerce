/**
 * OWNER: agent "business-factory-shared".
 * Sign out with a confirmation, shared by the More tab and settings. The
 * session store only clears this device (it deliberately does not call
 * /auth/logout, which would end the web portal sessions too); the entry gate
 * then redirects to sign-in.
 */

import { router } from 'expo-router';
import { getSession, getT } from '@montra/core';
import { confirmAction } from './confirm';

export async function confirmSignOut(): Promise<void> {
  const t = getT();
  const ok = await confirmAction({
    title: t('common.signOut'),
    message: t('common.signOutConfirm'),
    confirmLabel: t('common.signOut'),
    destructive: true,
  });
  if (!ok) return;
  await getSession().signOut();
  router.replace('/');
}
