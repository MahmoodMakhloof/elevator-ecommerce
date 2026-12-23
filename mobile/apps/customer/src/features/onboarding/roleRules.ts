/**
 * Pure role rules for the four states of the app (guest, customer, technician, company), kept
 * free of React / storage so node:test can run them (role-rules.test.mjs). See role.ts.
 */
import type { User } from '@montra/core';

export type AppRole = 'TECHNICIAN' | 'COMPANY' | 'OWNER';

type RoleUser = Pick<User, 'proType'> & { declaredRole?: User['declaredRole']; proVerifiedAt?: User['proVerifiedAt'] };

/**
 * The role to show.
 *  - Signed in and the server sent `declaredRole` (null included): that, null → OWNER.
 *  - Signed in on an older API / a cached user without the field: the verified type, else owner.
 *  - Guest: always OWNER, the common Home. Nobody is a «فني» before signing in, whatever was
 *    answered on this device or whoever used it last (owner, 2026-12-23).
 */
export function effectiveRole(user: RoleUser | null | undefined): AppRole {
  if (!user) return 'OWNER';
  if (user.declaredRole !== undefined) return user.declaredRole ?? 'OWNER';
  return user.proType ?? 'OWNER';
}

/**
 * Verified for the role the person says they have: a verified technician who now says «شركة» is
 * not a verified company (owner, 2026-12-21). `proType` is only set once an admin approved it.
 */
export function isVerifiedRole(user: RoleUser | null | undefined): boolean {
  const role = effectiveRole(user);
  return role !== 'OWNER' && !!user?.proVerifiedAt && user.proType === role;
}
