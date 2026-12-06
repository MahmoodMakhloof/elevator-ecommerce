/**
 * Root-level guard for team members: a screen their role may not use
 * (memberRoutes.ts), reached by a deep link, a notification or an inbox row,
 * is replaced by «غير متاح لصلاحيتك» instead of a screen of 403 errors.
 * Owners are never redirected.
 */

import { useEffect } from 'react';
import { router, usePathname, type Href } from 'expo-router';
import { useMembership } from './membership';
import { isBlockedForMember } from './memberRoutes';
import { useTeamRole } from './teamRole';

export const ROLE_BLOCKED_ROUTE = '/role-blocked' as Href;

export function useMemberRouteGuard(): void {
  const pathname = usePathname();
  const membership = useMembership();
  const { role } = useTeamRole();
  const isMember = !!membership.active;
  useEffect(() => {
    if (isMember && isBlockedForMember(pathname, role)) router.replace(ROLE_BLOCKED_ROUTE);
  }, [isMember, pathname, role]);
}
