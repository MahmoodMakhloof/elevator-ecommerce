/**
 * Team members in the portal (docs/BUSINESS_ACCOUNT.md).
 *
 * A SALES or ACCOUNTS member invited by phone keeps a plain CUSTOMER account:
 * the portal admits them through an ACTIVE membership instead of their account
 * role, acts for the chosen business with `X-Business-Id`, and shows the pages
 * of that business's audience (supplier or cabin factory), trimmed by the team
 * role (lib/team-access.ts). The API re-checks every permission (403).
 * Pure: unit-tested in __tests__/member-access.test.ts.
 */
import { canUsePortal, type PortalRole } from "./portal-access";
import type { MemberBusiness } from "./types/business";

/** localStorage key of the business a member last chose. */
export const ACTIVE_BUSINESS_KEY = "montra.trader.activeBusinessId";

/** The stored choice when it is still one of the memberships, else the most recent one. */
export function pickActiveBusiness(memberships: readonly MemberBusiness[], storedId: string | null | undefined): MemberBusiness | null {
  if (!memberships.length) return null;
  return memberships.find((m) => m.id === storedId) ?? memberships[0];
}

/**
 * Which audience's pages to show: the account's own role for owners, else the
 * capabilities of the business the member acts for (a factory that does not
 * also supply parts gets the factory pages). Null: no access to the portal.
 */
export function portalRoleFor(accountRole: string | null | undefined, active: MemberBusiness | null): PortalRole | null {
  if (canUsePortal(accountRole)) return accountRole as PortalRole;
  if (!active) return null;
  return active.capabilities.cabinManufacturer && !active.capabilities.supplier ? "CABIN_MANUFACTURER" : "TRADER";
}
