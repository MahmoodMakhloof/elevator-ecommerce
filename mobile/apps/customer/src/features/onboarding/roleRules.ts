/**
 * Pure role rules for the Home (v11 roles), kept free of React / storage so
 * node:test can run them (role-rules.test.mjs). See role.ts.
 */
import type { User } from '@montra/core';

export type AppRole = 'TECHNICIAN' | 'COMPANY' | 'OWNER';

/**
 * The Home to show.
 *  - Signed in and the server sent `declaredRole` (null included): that, null → OWNER.
 *  - Signed in on an older API / a cached user without the field: the verified
 *    type, else owner (never the device choice: it caused the wrong «فني» home).
 *  - Guest: the device choice (A-Welcome), else owner.
 */
export function effectiveRole(
  user: (Pick<User, 'proType'> & { declaredRole?: User['declaredRole'] }) | null | undefined,
  chosen: AppRole | null,
  signedIn = !!user,
): AppRole {
  if (signedIn && user) {
    if (user.declaredRole !== undefined) return user.declaredRole ?? 'OWNER';
    return user.proType ?? 'OWNER';
  }
  return chosen ?? 'OWNER';
}

/**
 * Server wins: the device choice to keep after /auth/me answered. Returns the
 * role to store, or null when nothing should change (no server answer yet, or
 * they already agree). A server null clears nothing on the device beyond
 * following it: the device keeps OWNER so the next guest session matches.
 */
export function syncedDeviceRole(server: User['declaredRole'] | undefined, device: AppRole | null): AppRole | null {
  if (server === undefined) return null;
  const want: AppRole = server ?? 'OWNER';
  return want === device ? null : want;
}
