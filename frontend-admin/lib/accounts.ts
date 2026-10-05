/**
 * Accounts area (traders, users, admins): local tone/label overrides, kept in
 * one place so the list, form and detail pages agree (ADMIN_DESIGN_SYSTEM.md §3).
 */
import type { BadgeVariant } from "@/components/ui/badge";
import type { Tone } from "@/lib/status/status-tones";
import type { TraderProfile, UserRole } from "@/lib/types";

/** Reliability score bands: ≥80 good, ≥50 watch, below 50 poor (unchanged thresholds). */
export function reliabilityVariant(score: number): BadgeVariant {
  if (score >= 80) return "success";
  if (score >= 50) return "warning";
  return "danger";
}

/**
 * The trader portal serves suppliers and cabin manufacturers alike; a profile
 * is a cabin manufacturer when the profile flag or the owner's role says so.
 */
export function isCabinManufacturerProfile(trader: TraderProfile): boolean {
  const flagged = (trader as TraderProfile & { isCabinManufacturer?: boolean }).isCabinManufacturer;
  return Boolean(flagged) || trader.user?.role === "CABIN_MANUFACTURER";
}

/** Account active flag → backend-style status for <StatusBadge>. */
export function accountStatus(isActive: boolean | undefined): "ACTIVE" | "INACTIVE" {
  return isActive !== false ? "ACTIVE" : "INACTIVE";
}

/**
 * Admin accounts: a disabled admin is locked out (sessions revoked), so it
 * reads as "معطّل" in danger, not the global neutral "غير نشط".
 */
export const ADMIN_STATUS_LABELS: Record<"ACTIVE" | "INACTIVE", string> = { ACTIVE: "نشط", INACTIVE: "معطّل" };
export const ADMIN_STATUS_TONES: Partial<Record<string, Tone>> = { INACTIVE: "danger" };

/** Role badge: admins stand out, every other role is neutral. */
export function roleVariant(role: UserRole | string | undefined): BadgeVariant {
  return role === "ADMIN" ? "primary" : "neutral";
}
