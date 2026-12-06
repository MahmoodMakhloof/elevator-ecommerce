/**
 * OWNER: foundation. Which mode (trader / factory) the signed-in user gets,
 * and the guard each tab group uses so a deep link can never open the wrong
 * mode or a signed-out screen. Owners get it from their role; team members
 * (CUSTOMER accounts with an ACTIVE SALES/ACCOUNTS membership) from the
 * business they act for (membership.ts).
 */

import { Redirect, type Href } from 'expo-router';
import { businessModeFor, Loading, useSession, type BusinessMode } from '@montra/core';
import { memberMode, useMembership } from './membership';

export const SIGN_IN_ROUTE = '/(auth)/sign-in' as Href;
/** «اختر النشاط»: a member of several businesses picks one. */
export const CHOOSE_BUSINESS_ROUTE = '/choose-business' as Href;

/** First screen of each mode: «الصندوق». Use group-qualified paths: every tab name exists in both groups. */
export const MODE_HOME: Record<BusinessMode, Href> = {
  trader: '/(trader)/inbox' as Href,
  factory: '/(factory)/inbox' as Href,
  unsupported: '/unsupported' as Href,
};

/** null while unknown: signed out, or a possible team member whose memberships are still loading. */
export function useBusinessMode(): BusinessMode | null {
  const user = useSession((s) => s.user);
  const membership = useMembership();
  if (!user) return null;
  const own = businessModeFor(user);
  if (own !== 'unsupported') return own;
  if (membership.loading || membership.failed) return null;
  if (membership.needsPick) return null;
  return memberMode(membership.active);
}

/** Returns a <Redirect/> when the current user must not be in `mode`, else null. */
export function useModeGuard(mode: Exclude<BusinessMode, 'unsupported'>) {
  const status = useSession((s) => s.status);
  const current = useBusinessMode();
  const membership = useMembership();
  if (status === 'loading') return null;
  if (status === 'signedOut') return <Redirect href={SIGN_IN_ROUTE} />;
  // A team member's tabs wait for the business they act for (role, X-Business-Id).
  if (membership.isMemberCandidate && !membership.active) {
    if (membership.loading) return <Loading />;
    return <Redirect href={'/' as Href} />;
  }
  if (current && current !== mode) return <Redirect href={MODE_HOME[current]} />;
  return null;
}
