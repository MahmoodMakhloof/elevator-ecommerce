/**
 * «ادخل باسم العميل»: an admin working as a customer or a trader (owner 2026-12-21: someone calls,
 * the admin posts the quote request / used listing / tender for them).
 *
 * The admin gets a SEPARATE short session for that account, in its own cookie, so:
 *  - every feature works as it does for the customer, with no per-feature «admin version»;
 *  - the admin's own storefront session in the same browser survives (the act cookie only wins
 *    while it exists, and ending the session drops it);
 *  - the token says who is really acting (`act` = the admin's user id), expires in 2 hours, is
 *    never renewed, and dies as soon as the admin is demoted, disabled or signed out
 *    (`actTv` = the admin's tokenVersion, re-read on every request — jwt.strategy.ts);
 *  - what belongs to the person alone (sign-in phone, e-mail, password, deleting the account,
 *    taking wallet money out, linking other systems) stays closed: ACT_BLOCKED.
 * Every write is logged with the admin's id (act-as/act-as.interceptor.ts).
 */
export const ACT_SCOPE = 'act';
export const ACT_SESSION_TTL_S = 2 * 60 * 60;

export type ActAudience = 'client' | 'trader';
export const ACT_COOKIES: Record<ActAudience, string> = {
  client: 'montra_act_client',
  trader: 'montra_act_trader',
};

/** Accounts an admin may act as. Never staff: no admin can become another admin. */
export const ACTABLE_ROLES = ['CUSTOMER', 'TRADER', 'CABIN_MANUFACTURER'] as const;
export const isActable = (role: unknown): boolean => (ACTABLE_ROLES as readonly unknown[]).includes(role);

const WRITE = /^(POST|PUT|PATCH|DELETE)$/;

/** Paths after the global prefix. */
const ACT_BLOCKED: RegExp[] = [
  // Who the account belongs to and how it signs in.
  /^\/auth\/(change-password|otp|email|totp|2fa|login|register|link|exchange)(\/|$)/,
  /^\/auth\/me\/(deletion|delete)(\/|$)/,
  // Which WhatsApp speaks for the account; other systems connected to it; who else may use the business.
  /^\/(client|trader)\/whatsapp(\/|$)/,
  /^\/account\/linked-apps(\/|$)/,
  /^\/integration(\/|$)/,
  /^\/business\/team(\/|$)/,
  /^\/business-invitations(\/|$)/,
  // Push notifications of the account go to its owner's phone.
  /^\/devices(\/|$)/,
  // Money leaving the wallet to a bank account.
  /^\/wallet\/withdrawals(\/|$)/,
  // A studio token would be a second, unlogged session.
  /^\/cabin\/studio-token$/,
];

/** May an acting admin NOT call this? `path` has no prefix and no query. */
export function actBlocked(method: string, path: string, body?: unknown): boolean {
  const m = (method || 'GET').toUpperCase();
  if (!WRITE.test(m)) return false;
  const p = path.replace(/[?#].*$/, '').replace(/\/{2,}/g, '/').replace(/(.)\/+$/, '$1').toLowerCase();
  if (p === '/auth/me') {
    if (m === 'DELETE') return true;
    // The name may be corrected; the e-mail is a sign-in identity.
    const b = (body ?? {}) as Record<string, unknown>;
    return b.email !== undefined || b.currentPassword !== undefined;
  }
  return ACT_BLOCKED.some((re) => re.test(p));
}
