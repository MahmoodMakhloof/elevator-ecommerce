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

/**
 * Sections a delegated team member never gets, whatever its role: used-market
 * listings and tender bids are personal to an account, and settings edit the
 * company profile and notification links (owner-only on the API).
 */
export const MEMBER_HIDDEN_NAV: readonly string[] = ["used", "tenders", "settings"];

/** Pages inside a visible section that only the owner may use (the API refuses the rest). */
export const OWNER_ONLY_PATHS: readonly string[] = ["/dashboard/market/settings", "/dashboard/market/plan", "/dashboard/charges", "/dashboard/settings"];

/** Default-deny like the app: no role yet → only what every role sees. */
export function canSeeNav(role: MemberRole | null, key: string, isMember = false): boolean {
  if (isMember && MEMBER_HIDDEN_NAV.includes(key)) return false;
  const roles = NAV_ROLES[key] ?? OWNER;
  if (!role) return roles === ALL;
  return roles.includes(role);
}

/** A page a non-owner must not land on (it would only answer 403). */
export function isOwnerOnlyPath(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  return OWNER_ONLY_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

export const canSeeMoney = (role: MemberRole | null) => role === "OWNER" || role === "ACCOUNTS";
export const canSeeWork = (role: MemberRole | null) => role === "OWNER" || role === "SALES";
/** Company profile (PATCH /traders/me) and team management: owner only. */
export const canEditProfile = (role: MemberRole | null) => role === "OWNER";
