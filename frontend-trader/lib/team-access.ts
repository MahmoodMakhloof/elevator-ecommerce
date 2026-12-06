/**
 * Which portal sections each team role sees — the same rules as the business app
 * (mobile/apps/business/src/lib/teamRole.ts, docs/BUSINESS_ACCOUNT.md §3):
 * OWNER everything; SALES the work (requests, orders, listings, tenders…) but no money
 * and no team; ACCOUNTS the money (balance, dues) but no work and no team.
 * Hiding a section is navigation only: the API enforces every permission itself (403).
 * Pure: unit-tested in __tests__/team-access.test.ts.
 */
import type { MemberRole } from "./types/business";

export type TeamAccessRole = MemberRole;

/** Every role. */
const ALL: readonly MemberRole[] = ["OWNER", "SALES", "ACCOUNTS"];
const WORK: readonly MemberRole[] = ["OWNER", "SALES"];
const MONEY: readonly MemberRole[] = ["OWNER", "ACCOUNTS"];
const OWNER: readonly MemberRole[] = ["OWNER"];

/** Sidebar keys (components/shell/nav-config.ts) → roles. A key not listed is OWNER-only. */
export const NAV_ROLES: Record<string, readonly MemberRole[]> = {
  home: ALL,
  inbox: ALL,
  market: WORK,
  used: WORK,
  tenders: WORK,
  orders: WORK,
  listings: WORK,
  "item-requests": WORK,
  returns: WORK,
  "cabin-orders": WORK,
  "cabin-catalog": WORK,
  team: OWNER,
  trust: ALL,
  balance: MONEY,
  support: ALL,
  settings: ALL,
};

/** Default-deny like the app: no role yet → only what every role sees. */
export function canSeeNav(role: MemberRole | null, key: string): boolean {
  const roles = NAV_ROLES[key] ?? OWNER;
  if (!role) return roles === ALL;
  return roles.includes(role);
}

export const canSeeMoney = (role: MemberRole | null) => role === "OWNER" || role === "ACCOUNTS";
export const canSeeWork = (role: MemberRole | null) => role === "OWNER" || role === "SALES";
/** Company profile (PATCH /traders/me) and team management: owner only. */
export const canEditProfile = (role: MemberRole | null) => role === "OWNER";
