/**
 * OWNER: foundation. Guests can browse everything; sign-in is asked for only
 * at the moment of an action (post a request, checkout…).
 *
 *   const requireAuth = useRequireAuth();
 *   const onPost = () => { if (!requireAuth()) return; submit(); };
 */

import { useCallback } from 'react';
import { router, usePathname, type Href } from 'expo-router';
import { isSignedIn } from '@montra/core';

export const SIGN_IN_ROUTE = '/(auth)/sign-in';

/** Only in-app absolute paths: a crafted deep link must not redirect elsewhere. */
export function safeReturnTo(value: unknown): string | null {
  return typeof value === 'string' && value.startsWith('/') && !value.startsWith('//') ? value : null;
}

/**
 * True when signed in. Otherwise opens the sign-in modal and returns false;
 * after signing in the user lands back on `returnTo` (default: where they were).
 */
export function requireAuth(returnTo?: string): boolean {
  if (isSignedIn()) return true;
  const target = safeReturnTo(returnTo);
  router.push({ pathname: SIGN_IN_ROUTE, params: target ? { returnTo: target } : {} } as Href);
  return false;
}

/** requireAuth bound to the current screen as the return target. */
export function useRequireAuth(): (returnTo?: string) => boolean {
  const pathname = usePathname();
  return useCallback((returnTo?: string) => requireAuth(returnTo ?? pathname), [pathname]);
}

/** Called by the sign-in screen once the session is stored. */
export function finishSignIn(returnTo: unknown): void {
  // The sign-in modal sits on top of the screen that asked for it: closing
  // it returns there with the state the user left (photos, form…).
  if (router.canGoBack()) {
    router.back();
    return;
  }
  router.replace((safeReturnTo(returnTo) ?? '/') as Href);
}
