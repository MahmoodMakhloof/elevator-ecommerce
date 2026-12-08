/**
 * Which home a signed-in customer sees (S-Tech / S-Company / S-Customer).
 *
 * v11 roles: the server's `declaredRole` (GET /auth/me, edited on /profile
 * «ما الذي يصفك؟») is the single source of truth: OWNER or null → customer,
 * TECHNICIAN → tech, COMPANY → company. A verified pro type never overrides an
 * explicit OWNER. The sign-up answer kept on this device («من أنت؟») only seeds
 * the account at sign-up (register page); it never picks a signed-in home. A device hint that disagrees with the
 * server is replaced (server wins): see `syncRoleHint`.
 */
export type SignupRole = "TECHNICIAN" | "COMPANY" | "OWNER";
export type HomeRole = "tech" | "company" | "customer";

const KEY = "montra.role";

export function rememberRole(role: SignupRole) {
  try {
    localStorage.setItem(KEY, role);
  } catch {
    /* storage unavailable */
  }
}

export function readRoleHint(): SignupRole | null {
  try {
    const v = localStorage.getItem(KEY);
    return v === "TECHNICIAN" || v === "COMPANY" || v === "OWNER" ? v : null;
  } catch {
    return null;
  }
}

type RoleUser = { proType?: "TECHNICIAN" | "COMPANY" | null; declaredRole?: SignupRole | null } | null;

const toHome = (r: SignupRole | null | undefined): HomeRole => (r === "TECHNICIAN" ? "tech" : r === "COMPANY" ? "company" : "customer");

/** Signed-in visitors only (guests get the marketing home); the device hint never decides (server wins). */
export function homeRole(user: RoleUser): HomeRole {
  if (user && user.declaredRole !== undefined) return toHome(user.declaredRole);
  // Older API without the field: the verified type, else customer (never the device hint).
  return toHome(user?.proType ?? null);
}

/** The device hint to store after /auth/me answered (null: nothing to change). */
export function syncedHint(user: RoleUser, hint: SignupRole | null): SignupRole | null {
  if (!user || user.declaredRole === undefined) return null;
  const want: SignupRole = user.declaredRole ?? "OWNER";
  return want === hint ? null : want;
}

/** Server wins: rewrite the device hint when it disagrees with the account. */
export function syncRoleHint(user: RoleUser) {
  const next = syncedHint(user, readRoleHint());
  if (next) rememberRole(next);
}
