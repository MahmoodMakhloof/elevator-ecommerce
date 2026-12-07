/**
 * AR plumbing that needs no browser: which AR path a device takes, and the
 * phone link a desktop QR code points at. Pure, unit-tested.
 */

export type ArPlatform = "ios" | "android" | "desktop";

export interface ArEnvironment {
  userAgent: string;
  /** navigator.maxTouchPoints */
  maxTouchPoints: number;
  /** `document.createElement("a").relList.supports("ar")` — AR Quick Look is there. */
  quickLook: boolean;
}

/**
 * iPhone/iPad Safari → AR Quick Look with a USDZ; Android → WebXR / Scene
 * Viewer through <model-viewer> with a GLB; everything else is a desktop that
 * hands over to a phone with a QR code.
 */
export function arPlatform(env: ArEnvironment): ArPlatform {
  const ua = env.userAgent;
  if (env.quickLook) return "ios";
  // iPadOS reports a Mac; a touch screen gives it away (Quick Look may be off in a webview).
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && env.maxTouchPoints > 1)) return "ios";
  if (/Android/i.test(ua)) return "android";
  return "desktop";
}

/** The parameter a shared-design link carries to open straight into AR. */
export const AR_PARAM = "ar";

/**
 * The phone link for a design: its shared link with `?ar=1` (other query
 * parameters kept, any fragment dropped). Relative links resolve against
 * `origin`.
 */
export function arLink(shareUrl: string, origin = "https://montralift.com"): string {
  const url = new URL(shareUrl, origin);
  url.hash = "";
  url.searchParams.set(AR_PARAM, "1");
  return url.toString();
}

/** Whether a page's query string asks to open AR. */
export function wantsAr(search: string): boolean {
  return new URLSearchParams(search).get(AR_PARAM) === "1";
}

/** A Quick Look link: real-world scale, no pinch-to-resize (the point is the true size). */
export function quickLookHref(usdzUrl: string): string {
  return `${usdzUrl}#allowsContentScaling=0`;
}

/**
 * How the AR dialog serves a device:
 *  - "quick-look": iPhone/iPad browser → a USDZ behind an AR Quick Look link;
 *  - "viewer": Android browser → <model-viewer> with a GLB (WebXR / Scene Viewer);
 *  - "qr": desktop → a QR code that opens the design's shared link on a phone;
 *  - "browser": inside the Montra app's WebView, where AR cannot start at all
 *    (WKWebView has no AR Quick Look; Android's WebView has no WebXR, and
 *    Scene Viewer cannot read a model the page made) → say so, and hand the
 *    design to the phone's browser through its shared link.
 */
export type ArRoute = "quick-look" | "viewer" | "qr" | "browser";

export function arRoute(platform: ArPlatform, inApp: boolean): ArRoute {
  if (platform === "desktop") return "qr";
  if (inApp) return "browser";
  return platform === "ios" ? "quick-look" : "viewer";
}

/** Longest the dialog shows «Preparing the 3D model…» before it says it failed (with Retry). */
export const AR_PREPARE_TIMEOUT_MS = 30_000;
/** Longest <model-viewer> may take to load the prepared model before the dialog says so. */
export const AR_VIEWER_TIMEOUT_MS = 20_000;

/**
 * Settles with `work`, or rejects with `Error("timeout")` after `ms`. The
 * timer is always cleared, so a quick answer leaves nothing behind.
 */
export function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("timeout")), ms);
  });
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}
