/**
 * OWNER: foundation. Entry gate: signed out → sign-in; TRADER → trader tabs («الصندوق»);
 * CABIN_MANUFACTURER → factory tabs («الصندوق»); a team member (CUSTOMER account with an
 * ACTIVE SALES/ACCOUNTS membership) → the mode of the business it acts for, after
 * «اختر النشاط» when it belongs to several; any other role (incl. verified providers,
 * whose account moved to the customer app) → the "for businesses" screen.
 */

import { Redirect } from 'expo-router';
import { ErrorState, Loading, Screen, useI18n, useSession } from '@montra/core';
import { CHOOSE_BUSINESS_ROUTE, MODE_HOME, SIGN_IN_ROUTE, useBusinessMode } from '../src/lib/mode';
import { useMembership } from '../src/lib/membership';

export default function EntryGate() {
  const { t } = useI18n();
  const status = useSession((s) => s.status);
  const refreshMe = useSession((s) => s.refreshMe);
  const mode = useBusinessMode();
  const membership = useMembership();

  if (status === 'loading') return <Loading />;
  if (status === 'signedOut') return <Redirect href={SIGN_IN_ROUTE} />;
  if (membership.isMemberCandidate) {
    if (membership.loading) return <Loading />;
    if (membership.failed) {
      return (
        <Screen edges={['top']}>
          <ErrorState message={t('nav.loadProfileFailed')} onRetry={membership.retry} />
        </Screen>
      );
    }
    if (membership.needsPick) return <Redirect href={CHOOSE_BUSINESS_ROUTE} />;
  }
  if (!mode) {
    // Signed in from an old install without a cached profile, and offline.
    return (
      <Screen edges={['top']}>
        <ErrorState message={t('nav.loadProfileFailed')} onRetry={() => void refreshMe().catch(() => undefined)} />
      </Screen>
    );
  }
  return <Redirect href={MODE_HOME[mode]} />;
}
