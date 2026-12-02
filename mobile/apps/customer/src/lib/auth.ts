/**
 * OWNER: foundation. Guests can browse everything; sign-in is asked for only
 * at the moment of an action (post a request, checkout…).
 *
 *   const requireAuth = useRequireAuth();
 *   const onPost = () => { if (!requireAuth()) return; submit(); };
 *   if (requireAuth('/shop/orders')) router.push('/shop/orders'); // go somewhere that needs an account
 *
 * After signing in, the user continues to `returnTo`:
 * - returnTo is the screen under the sign-in modal (the default) → the modal just
 *   closes, so that screen keeps its state (photos, form draft…);
 * - returnTo is another screen (a link that needs an account, cart → checkout) →
 *   the modal is replaced by that screen, so Back returns to where the user was.
 */

import { useCallback, useEffect } from 'react';
import { router, usePathname, type Href } from 'expo-router';
import { isSignedIn } from '@montra/core';

export const SIGN_IN_ROUTE = '/(auth)/sign-in';

/** Path of the screen currently shown (kept by useTrackCurrentPath in the root layout). */
let currentPath: string | null = null;

/** Root layout only: remembers the visible path so requireAuth() works outside components. */
export function useTrackCurrentPath(): void {
  const pathname = usePathname();
  useEffect(() => {
    // The sign-in modal itself is never a place to come back to.
    if (pathname && !pathname.startsWith('/sign-in')) currentPath = pathname;
  }, [pathname]);
}

/**
 * Only in-app absolute paths: a crafted deep link must not redirect to another
 * origin (`//host`, `/\host`), a scheme, or back into the sign-in screen.
 */
export function safeReturnTo(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 512) return null;
  if (!value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return null;
  if (/^\/(\(auth\)\/)?sign-in(\/|\?|$)/.test(value)) return null;
  return value;
}

function pathOnly(value: string): string {
  const i = value.search(/[?#]/);
  return (i === -1 ? value : value.slice(0, i)).replace(/\/+$/, '') || '/';
}

/**
 * True when signed in. Otherwise opens the sign-in modal and returns false;
 * after signing in the user lands on `returnTo` (default: where they were).
 */
export function requireAuth(returnTo?: string): boolean {
  if (isSignedIn()) return true;
  const target = safeReturnTo(returnTo ?? currentPath);
  const params: Record<string, string> = {};
  if (target) params.returnTo = target;
  if (currentPath) params.from = currentPath;
  router.push({ pathname: SIGN_IN_ROUTE, params } as Href);
  return false;
}

/** requireAuth bound to the current screen as the default return target. */
export function useRequireAuth(): (returnTo?: string) => boolean {
  const pathname = usePathname();
  return useCallback(
    (returnTo?: string) => {
      // The hook's pathname is exact even before the root tracker's effect runs.
      if (pathname && !pathname.startsWith('/sign-in')) currentPath = pathname;
      return requireAuth(returnTo ?? pathname);
    },
    [pathname],
  );
}

/** Called by the sign-in screen once the session is stored (params from the route). */
export function finishSignIn(returnTo: unknown, from?: unknown): void {
  const target = safeReturnTo(returnTo);
  const origin = typeof from === 'string' ? from : null;
  if (router.canGoBack()) {
    // Going back to the screen that asked keeps its state.
    if (!target || (origin && pathOnly(origin) === pathOnly(target))) {
      router.back();
      return;
    }
    router.replace(target as Href);
    return;
  }
  // Opened directly (deep link, cold start): nothing underneath.
  router.replace((target ?? '/') as Href);
}

/**
 * `{ pathname: '/project/[id]', params: { id: '1', tab: 'x' } }` → '/project/1?tab=x', for use as a returnTo.
 * Strings pass through; anything else gives undefined (then the current screen is used).
 */
export function hrefToPath(href: unknown): string | undefined {
  if (typeof href === 'string') return href;
  if (!href || typeof href !== 'object') return undefined;
  const { pathname, params } = href as { pathname?: unknown; params?: Record<string, unknown> };
  if (typeof pathname !== 'string') return undefined;
  const rest: string[] = [];
  const path = pathname.replace(/\[([^\]]+)\]/g, (_m, key: string) => {
    const v = params?.[key];
    return encodeURIComponent(v == null ? '' : String(v));
  });
  for (const [k, v] of Object.entries(params ?? {})) {
    if (pathname.includes(`[${k}]`) || v == null || v === '') continue;
    rest.push(`${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`);
  }
  return rest.length ? `${path}?${rest.join('&')}` : path;
}
