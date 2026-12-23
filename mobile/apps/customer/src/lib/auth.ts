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

import { useCallback, useEffect, useRef } from 'react';
import { router, useFocusEffect, useNavigation, usePathname, type Href } from 'expo-router';
import { isSignedIn } from '@montra/core';
import { isAuthPath, leaveSignIn, safeReturnTo } from './authRoutes';

export const SIGN_IN_ROUTE = '/(auth)/sign-in';

/** Path of the screen currently shown (kept by useTrackCurrentPath in the root layout). */
let currentPath: string | null = null;
/** The sign-in modal is the screen on top. */
let modalOnTop = false;
/** When the modal was last asked for: a double tap comes before it is on screen. */
let askedAt = 0;
const DOUBLE_TAP_MS = 800;

/** Root layout only: remembers the visible path so requireAuth() works outside components. */
export function useTrackCurrentPath(): void {
  const pathname = usePathname();
  useEffect(() => {
    // The sign-in modal itself is never a place to come back to.
    modalOnTop = isAuthPath(pathname);
    if (pathname && !modalOnTop) currentPath = pathname;
  }, [pathname]);
}

/**
 * True when signed in. Otherwise opens the sign-in modal and returns false;
 * after signing in the user lands on `returnTo` (default: where they were).
 * Call it from a tap, never from an effect: a screen that opens the sign-in by
 * itself opens it again each time it is closed. A screen that is all private
 * shows <SignInPrompt /> or <GuestGate /> instead.
 */
export function requireAuth(returnTo?: string): boolean {
  if (isSignedIn()) return true;
  // One sign-in at a time, or closing it would only show the one below.
  if (modalOnTop || Date.now() - askedAt < DOUBLE_TAP_MS) return false;
  askedAt = Date.now();
  const target = safeReturnTo(returnTo ?? currentPath);
  const params: Record<string, string> = {};
  if (target) params.returnTo = target;
  if (currentPath) params.from = currentPath;
  router.push({ pathname: SIGN_IN_ROUTE, params } as Href);
  return false;
}

/** requireAuth bound to the current screen as the default return target (the function never changes). */
export function useRequireAuth(): (returnTo?: string) => boolean {
  const pathname = usePathname();
  // The hook's pathname is exact even before the root tracker's effect runs. It is the path of the
  // screen on top: while the modal is open this screen keeps its own.
  const own = useRef(pathname);
  if (!isAuthPath(pathname)) own.current = pathname;
  return useCallback((returnTo?: string) => {
    if (own.current && !isAuthPath(own.current)) currentPath = own.current;
    return requireAuth(returnTo ?? own.current);
  }, []);
}

/**
 * «أرسل» / «احفظ» on a form a guest may fill in: runs `action` now, or by itself once the person is
 * back from the sign-in it asked for. Closed without signing in: nothing is sent.
 */
export function useSignedInAction(action: () => void): () => void {
  const requireAuth = useRequireAuth();
  const latest = useRef(action);
  latest.current = action;
  const waiting = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (!waiting.current) return;
      waiting.current = false;
      if (isSignedIn()) latest.current();
    }, []),
  );
  return useCallback(() => {
    if (requireAuth()) latest.current();
    else waiting.current = true;
  }, [requireAuth]);
}

/** The (auth) modals on screen, the one on top last. */
const modals: Array<{ canClose: () => boolean; close: () => void }> = [];

/** (auth) layout only: lets finishSignIn() close the whole modal, however many steps it holds. */
export function useAuthModal(): void {
  // The modal's own place in the root stack, not the step inside it.
  const navigation = useNavigation();
  useEffect(() => {
    const modal = { canClose: () => navigation.canGoBack(), close: () => navigation.goBack() };
    modals.push(modal);
    return () => {
      modals.splice(modals.indexOf(modal), 1);
    };
  }, [navigation]);
}

/**
 * Leaves the sign-in: after signing in, or closed without it (params from the route).
 * The rules are leaveSignIn()'s (authRoutes.ts).
 */
export function finishSignIn(returnTo: unknown, from?: unknown): void {
  const modal = modals[modals.length - 1];
  const leave = leaveSignIn({ signedIn: isSignedIn(), returnTo, from, underneath: !!modal?.canClose() });
  askedAt = 0;
  if (leave.kind === 'close') modal?.close();
  else router.replace(leave.to as Href);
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
