"use client";

import { useSyncExternalStore } from "react";

/**
 * Bridge between the Cabin Studio and the Montra customer app, which hosts the
 * studio in a react-native-webview (mobile/apps/customer/app/project/studio.tsx).
 *
 * Before the page's own code runs, and only on the storefront origin, the app
 * injects `window.__MONTRA_APP__` (no secrets). When the user is signed in it
 * does NOT hand the page its session token: it injects a one-time, 10-minute
 * exchange token (POST /cabin/studio-token) that the injected script trades
 * at POST /auth/exchange for an httpOnly, studio-scoped session cookie
 * (backend cabin/studio-session.ts: cabin routes + GET /auth/me only, a few
 * hours, never renewed). Until that exchange settles, the script holds back
 * the page's API requests (fetch/XHR), so the first /auth/me already sees the
 * session; `appSessionReady()` exposes the same promise. The page talks back
 * with JSON strings `{ source: "montra-studio", type, payload }`, validated by
 * the app's `parseStudioMessage` (mobile/apps/customer/src/features/projects/
 * cabin/studioBridge.ts) — keep the messages below in step with it.
 *
 * On the website `__MONTRA_APP__` is absent: `isInMontraApp()` is false and
 * `postToApp()` does nothing, so callers guard app-only behaviour with it.
 */

/** What the app injects (bridgeVersion 1). All optional: never trust its shape. */
export interface MontraAppInfo {
  app?: string;
  platform?: string;
  version?: string;
  locale?: string;
  signedIn?: boolean;
  bridgeVersion?: number;
  /** bridgeVersion ≥ 2: settles once the studio session cookie is set (true) or the exchange failed (false). */
  session?: Promise<boolean>;
  /** The app's own sender: wraps `{ source: "montra-studio", type, payload }`. */
  postMessage?: (type: string, payload?: Record<string, unknown> | null) => void;
}

declare global {
  interface Window {
    __MONTRA_APP__?: MontraAppInfo;
    ReactNativeWebView?: { postMessage(data: string): void };
  }
}

/**
 * Messages the app accepts. Ids are the API's UUIDs (the app drops anything
 * else).
 * - `auth-required`: open the native sign-in; the app reloads the studio with
 *   the session (the design survives in local storage).
 * - `order-request`: the app confirms and submits the saved design natively
 *   (POST /cabin/designs/:id/submit).
 * - `design-saved`: a save succeeded (the app confirms it natively).
 * - `order-created`: an order was placed on the web review page; the app opens
 *   its cabin order screen.
 * - `close`: leave the studio.
 */
export type AppMessage =
  | { type: "auth-required" }
  | { type: "order-request"; designId: string }
  | { type: "design-saved"; designId: string }
  | { type: "order-created"; orderId: string }
  | { type: "close" };

const SOURCE = "montra-studio";

/** True inside the Montra customer app's WebView. Always false on the server. */
export function isInMontraApp(): boolean {
  return typeof window !== "undefined" && !!window.__MONTRA_APP__;
}

/** Sends one message to the app. A no-op on the website; never throws. */
export function postToApp(message: AppMessage): void {
  if (!isInMontraApp()) return;
  const { type, ...payload } = message;
  try {
    const send = window.__MONTRA_APP__?.postMessage;
    if (typeof send === "function") {
      send(type, payload);
      return;
    }
    window.ReactNativeWebView?.postMessage(JSON.stringify({ source: SOURCE, type, payload }));
  } catch {
    // The bridge is best-effort: the page must keep working without it.
  }
}

/**
 * Resolves when the app's studio session is in place: true once the cookie is
 * set, false when there is none (guest, website, or a failed exchange — the
 * page then behaves as signed out and `auth-required` asks the app again).
 */
export function appSessionReady(): Promise<boolean> {
  if (!isInMontraApp()) return Promise.resolve(false);
  const p = window.__MONTRA_APP__?.session;
  return p && typeof p.then === "function" ? p.then((ok) => ok === true, () => false) : Promise.resolve(false);
}

const subscribe = () => () => {};

/**
 * `isInMontraApp()` for render code: false during SSR and hydration (so the
 * server markup always matches), the real value right after. The marker is
 * injected before the page loads and never changes, so nothing to subscribe to.
 */
export function useInMontraApp(): boolean {
  return useSyncExternalStore(subscribe, isInMontraApp, () => false);
}
