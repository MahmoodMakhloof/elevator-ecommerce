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
