/** Role helpers: one place decides who sees which app mode. */

import type { User, UserRole } from '../api/auth';

export type BusinessMode = 'trader' | 'factory' | 'unsupported';

export function hasRole(user: Pick<User, 'role'> | null | undefined, ...roles: UserRole[]): boolean {
  return !!user && roles.includes(user.role);
}

export const isCustomer = (u: Pick<User, 'role'> | null | undefined) => hasRole(u, 'CUSTOMER');
export const isTrader = (u: Pick<User, 'role'> | null | undefined) => hasRole(u, 'TRADER');
export const isCabinManufacturer = (u: Pick<User, 'role'> | null | undefined) => hasRole(u, 'CABIN_MANUFACTURER');
/** Roles that own a TraderProfile and use the business app. */
export const isBusiness = (u: Pick<User, 'role'> | null | undefined) => hasRole(u, 'TRADER', 'CABIN_MANUFACTURER');

/**
 * A verified technician/company (admin-approved pro) or a user with a service
 * provider profile: the customer app's «حسابي كمقدّم خدمة» area (the business
 * app no longer has a services mode; these accounts see a pointer to the customer app).
 */
export function isServiceProvider(
  u: (Pick<User, 'role'> & Partial<Pick<User, 'proType' | 'proVerifiedAt' | 'serviceProviderId'>>) | null | undefined,
): boolean {
  return !!u && (!!u.serviceProviderId || (!!u.proType && !!u.proVerifiedAt));
}

/** Which business-app mode a user lands in. */
export function businessModeFor(
  user: (Pick<User, 'role'> & Partial<Pick<User, 'proType' | 'proVerifiedAt' | 'serviceProviderId'>>) | null | undefined,
): BusinessMode {
  if (isTrader(user)) return 'trader';
  if (isCabinManufacturer(user)) return 'factory';
  return 'unsupported';
}
