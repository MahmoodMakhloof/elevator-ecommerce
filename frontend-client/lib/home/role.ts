/**
 * Which home a signed-in customer sees (S-Tech / S-Company / S-Customer).
 * A verified pro type from the API wins; before verification, the answer to
 * «من أنت؟» at sign-up (kept on this device) decides; otherwise «customer».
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

export function homeRole(user: { proType?: "TECHNICIAN" | "COMPANY" | null } | null, hint: SignupRole | null): HomeRole {
  const t = user?.proType ?? hint;
  return t === "TECHNICIAN" ? "tech" : t === "COMPANY" ? "company" : "customer";
}
