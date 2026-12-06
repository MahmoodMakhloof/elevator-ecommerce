/**
 * Permission matrix of a business account (docs/BUSINESS_ACCOUNT.md).
 *
 * The matrix is the single source of truth; guard, service and tests all read it.
 * It is DEFAULT-DENY twice over: a role not listed for an action cannot do it,
 * and an action not in the matrix (a typo, a new handler nobody classified)
 * is denied to everyone, the owner included.
 */
export type BusinessRole = 'OWNER' | 'SALES' | 'ACCOUNTS';

export const BUSINESS_ACTIONS = [
  /** See the team list. */
  'team.read',
  /** Invite, change role, remove. */
  'team.manage',
  /** Read the unified inbox (part orders, requests, cabin orders, tenders). */
  'inbox.read',
  /** Answer requests, send/withdraw offers, advance orders. */
  'requests.respond',
  /** Catalog, listings and prices. */
  'catalog.write',
  /** See dues, invoices, statements. */
  'money.read',
  /** Record money received for an order (cash collected on delivery). */
  'money.confirm',
  /** Pay dues, bank details, payouts, withdrawals. */
  'money.write',
  /** Company profile and capability settings. */
  'profile.write',
] as const;

export type BusinessAction = (typeof BUSINESS_ACTIONS)[number];

export const BUSINESS_PERMISSIONS: Readonly<Record<BusinessAction, readonly BusinessRole[]>> = {
  'team.read': ['OWNER', 'SALES', 'ACCOUNTS'],
  'team.manage': ['OWNER'],
  'inbox.read': ['OWNER', 'SALES', 'ACCOUNTS'],
  'requests.respond': ['OWNER', 'SALES'],
  'catalog.write': ['OWNER', 'SALES'],
  'money.read': ['OWNER', 'ACCOUNTS'],
  'money.confirm': ['OWNER', 'ACCOUNTS'],
  'money.write': ['OWNER'],
  'profile.write': ['OWNER'],
};

/** True only when `role` is explicitly allowed `action`. Anything unknown is false. */
export function can(role: string | null | undefined, action: string | null | undefined): boolean {
  if (!role || !action) return false;
  const allowed = (BUSINESS_PERMISSIONS as Record<string, readonly string[]>)[action];
  return Array.isArray(allowed) && allowed.includes(role);
}

/** Roles an owner may hand out. OWNER is never assignable: exactly one, the account user. */
export const ASSIGNABLE_ROLES = ['SALES', 'ACCOUNTS'] as const;

/** Capabilities of a business: what kinds of work it receives. */
export interface BusinessCapabilities {
  supplier: boolean;
  cabinManufacturer: boolean;
}

export function capabilitiesOf(profile: { isSupplier?: boolean | null; isCabinManufacturer?: boolean | null }): BusinessCapabilities {
  return { supplier: profile.isSupplier === true, cabinManufacturer: profile.isCabinManufacturer === true };
}
