/**
 * Pure rules of the sign-in modal (no React, so node:test can run them: auth-routes.test.mjs):
 * which paths belong to it, where a person may be sent after it, and how it is left.
 */

/** The steps of the (auth) modal; the group name is not part of the path. */
const STEPS = ['welcome', 'sign-in', 'sign-in-email', 'profile', 'verify', 'status'];
const AUTH_PATH = new RegExp(`^/(\\(auth\\)/)?(${STEPS.join('|')})(/|\\?|#|$)`);

/** A step of the modal: never a place to come back to. */
export function isAuthPath(path: string | null | undefined): boolean {
  return !!path && AUTH_PATH.test(path);
}

/**
 * Only in-app absolute paths: a crafted deep link must not redirect to another
 * origin (`//host`, `/\host`), a scheme, or back into the sign-in modal.
 */
export function safeReturnTo(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 512) return null;
  if (!value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return null;
  if (isAuthPath(value)) return null;
  return value;
}

function pathOnly(value: string): string {
  const i = value.search(/[?#]/);
  return (i === -1 ? value : value.slice(0, i)).replace(/\/+$/, '') || '/';
}

export type Leave = { kind: 'close' } | { kind: 'replace'; to: string };

/**
 * How the modal is left.
 *  - Not signed in (✕, back, «لاحقًا»): it closes over the screen that was there. The person is
 *    never moved on to the page that asked for the account.
 *  - Signed in: `returnTo` takes the modal's place, or the modal just closes when `returnTo` is
 *    the screen underneath (that screen keeps its state: photos, a half-filled form…).
 *  - Nothing underneath (deep link, cold start): `returnTo`, else the Home.
 */
export function leaveSignIn(p: { signedIn: boolean; returnTo: unknown; from: unknown; underneath: boolean }): Leave {
  const target = p.signedIn ? safeReturnTo(p.returnTo) : null;
  const origin = typeof p.from === 'string' ? p.from : null;
  if (p.underneath && (!target || (origin && pathOnly(origin) === pathOnly(target)))) return { kind: 'close' };
  return { kind: 'replace', to: target ?? '/' };
}
