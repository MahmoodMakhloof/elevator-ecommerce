/**
 * Screens a team member must not open (no 403 dead ends): owner-only settings
 * and the sections its role does not use (same rules as teamRole.ts tabs and
 * the portal's team-access.ts). Pure; used by the root layout's route guard.
 */

import type { TeamRole } from './teamRole';

/** Owner-only on the API, or personal to the owner's account. */
const OWNER_ONLY = [
  '/account/company',
  '/account/whatsapp',
  '/trader/opening-hours',
  '/trader/market-settings',
  '/trader/market-plan',
  '/trader/market-featured',
  '/trader/coverage',
  '/tenders',
  '/used',
];
/** Work (requests, orders, products): OWNER and SALES. */
const WORK = [
  '/trader/products',
  '/trader/orders',
  '/trader/request',
  '/trader/returns',
  '/trader/item-requests',
  '/trader/market',
  '/factory/cabin-orders',
  '/factory/catalog',
  '/account/performance',
];
/** Money (dues invoices, statement): OWNER and ACCOUNTS. */
const MONEY = ['/account/invoices', '/account/settlements'];

const under = (pathname: string, base: string) => pathname === base || pathname.startsWith(`${base}/`);

/** True when a delegated member with `role` must not see `pathname`. Owners are never blocked. */
export function isBlockedForMember(pathname: string | null | undefined, role: TeamRole | null): boolean {
  if (!pathname || role === 'OWNER') return false;
  if (OWNER_ONLY.some((b) => under(pathname, b))) return true;
  if (role !== 'SALES' && WORK.some((b) => under(pathname, b))) return true;
  if (role !== 'ACCOUNTS' && MONEY.some((b) => under(pathname, b))) return true;
  return false;
}
