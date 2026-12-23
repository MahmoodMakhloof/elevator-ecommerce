/**
 * Where a technician or a company stands with its verification (the app's rules:
 * mobile/apps/customer/src/features/onboarding/roleRules.ts, account/useProStatus.ts).
 */
import type { MyVerification } from "@/lib/market/types";
import { homeRole } from "./role";

export type ProRole = "TECHNICIAN" | "COMPANY";
export type VerifyState = "verified" | "pending" | "rejected" | "none";

export type ProUser = {
  role?: string;
  proType?: ProRole | null;
  proVerifiedAt?: string | null;
  serviceProviderId?: string | null;
  declaredRole?: ProRole | "OWNER" | null;
} | null;

/** What the account says it is; null for guests, customers and business accounts. */
export function proRole(user: ProUser): ProRole | null {
  if (!user || (user.role !== undefined && user.role !== "CUSTOMER")) return null;
  const home = homeRole(user);
  return home === "tech" ? "TECHNICIAN" : home === "company" ? "COMPANY" : null;
}

/**
 * Verified for the role the person says they have: a verified technician who now says «شركة» is
 * not a verified company (owner, 2026-12-21). `proType` is only set once an admin approved it.
 */
export function isVerifiedPro(user: ProUser): boolean {
  const role = proRole(user);
  return !!role && !!user?.proVerifiedAt && user.proType === role;
}

/** Works through Montra: verified, or with a provider profile (a customer may have one too). */
export function isProvider(user: ProUser): boolean {
  return !!user && (!!user.serviceProviderId || (!!user.proType && !!user.proVerifiedAt));
}

export function verifyState(user: ProUser, latest: Pick<NonNullable<MyVerification["latest"]>, "status"> | null | undefined): VerifyState {
  if (isVerifiedPro(user)) return "verified";
  return latest?.status === "PENDING" ? "pending" : latest?.status === "REJECTED" ? "rejected" : "none";
}
