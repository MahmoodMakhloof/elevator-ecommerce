/**
 * An account opened by a partner approval gets a random temporary password
 * by email (backend partner-application.util.ts temporaryPassword: 16
 * characters, upper + lower + digit + symbol, no look-alikes). The API has no
 * "must change" flag yet, so after an e-mail sign-in the portal recognises
 * that shape and suggests changing it. Pure, unit-tested.
 */
const UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const LOWER = "abcdefghijkmnpqrstuvwxyz";
const DIGITS = "23456789";
const SYMBOLS = "@#%+=!?";
const ALL = new Set(UPPER + LOWER + DIGITS + SYMBOLS);
const has = (s: string, set: string) => [...s].some((ch) => set.includes(ch));

export function looksTemporaryPassword(password: string | null | undefined): boolean {
  const p = String(password ?? "");
  if (p.length !== 16) return false;
  if (![...p].every((ch) => ALL.has(ch))) return false;
  return has(p, UPPER) && has(p, LOWER) && has(p, DIGITS) && has(p, SYMBOLS);
}

/** Where the portal changes the password (settings → account → password). */
export const CHANGE_PASSWORD_HREF = "/dashboard/settings?tab=account";
