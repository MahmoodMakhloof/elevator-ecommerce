/**
 * Who this portal is for.
 *
 * It serves two audiences that share almost everything — sign-in, balance,
 * support, settings — and differ only in a handful of role-gated pages:
 * suppliers (TRADER) and cabin factories (CABIN_MANUFACTURER). Admins and
 * customers have their own apps and must not land here.
 *
 * The rule lives here because it was previously spelled out by hand as
 * `role === "TRADER"` in the login page, the root redirect and the dashboard,
 * and each copy silently excluded manufacturers. Anything deciding "may this
 * account use the portal?" calls this — never the literal.
 */
export const PORTAL_ROLES = ["TRADER", "CABIN_MANUFACTURER"] as const;

export type PortalRole = (typeof PORTAL_ROLES)[number];

export function canUsePortal(role: string | null | undefined): boolean {
  if (!role) return false;
  return (PORTAL_ROLES as readonly string[]).includes(role);
}
