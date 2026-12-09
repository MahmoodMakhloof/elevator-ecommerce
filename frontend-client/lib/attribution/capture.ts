/**
 * First-touch attribution (growth item 5): where did this visitor come from?
 *
 * Remembered once, in localStorage, from the first landing that carries
 * campaign data (utm_*, fbclid, gclid, ?ref=, a QR scan). Later visits never
 * overwrite it («first touch»); it expires after the window the server also
 * enforces (growth.attributionWindowDays, default 30). Sent with «post a
 * request» and with the OTP sign-up; the server re-checks everything.
 *
 * No personal data: UTM values that look like a phone number or e-mail are
 * dropped here and again on the server.
 */

export interface FirstTouch {
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmContent?: string;
  utmTerm?: string;
  qrCode?: string;
  refCode?: string;
  fbclid?: string;
  gclid?: string;
  landingPath?: string;
  /** ISO time of the first touch. */
  capturedAt?: string;
}

export const FIRST_TOUCH_KEY = "montra_first_touch";
/** Read by the /q/<code> route handler and by server code; same JSON as the storage value. */
export const FIRST_TOUCH_COOKIE = "montra_ft";
/** Longest we ever keep a first touch, whatever the server window is. */
const MAX_AGE_DAYS = 90;

const SEARCH_HOSTS = /(^|\.)(google|bing|yahoo|duckduckgo|yandex|baidu)\./i;

const looksLikePii = (v: string) => /[^\s@]+@[^\s@]+/.test(v) || /\+?\d{7,}/.test(v.replace(/[\s().-]/g, ""));

function clean(v: string | null, max: number): string | undefined {
  if (!v) return undefined;
  const t = v.replace(/\s+/g, " ").trim().slice(0, max);
  return t && !looksLikePii(t) ? t : undefined;
}

/** Pure: what a landing URL (+ referrer host) tells us. Null when it tells nothing. */
export function parseFirstTouch(search: string, pathname: string, referrerHost = "", now = new Date()): FirstTouch | null {
  const p = new URLSearchParams(search);
  // «هات زميلك» (growth item 4): /invite/<CODE> carries the friend's code in the path.
  const invite = /^\/invite\/([A-Za-z0-9]{4,12})\/?$/.exec(pathname);
  if (invite && !p.get("ref")) p.set("ref", invite[1]);
  const t: FirstTouch = {
    utmSource: clean(p.get("utm_source"), 80),
    utmMedium: clean(p.get("utm_medium"), 80),
    utmCampaign: clean(p.get("utm_campaign"), 120),
    utmContent: clean(p.get("utm_content"), 120),
    utmTerm: clean(p.get("utm_term"), 120),
    qrCode: /^[A-Za-z0-9]{4,16}$/.test(p.get("qr") ?? "") ? (p.get("qr") as string).toUpperCase() : undefined,
    refCode: /^[A-Za-z0-9_-]{3,32}$/.test(p.get("ref") ?? "") ? (p.get("ref") as string).toUpperCase() : undefined,
    fbclid: /^[A-Za-z0-9_.-]{5,200}$/.test(p.get("fbclid") ?? "") ? (p.get("fbclid") as string) : undefined,
    gclid: /^[A-Za-z0-9_.-]{5,200}$/.test(p.get("gclid") ?? "") ? (p.get("gclid") as string) : undefined,
  };
  // A visit from a search engine with no campaign data is organic search.
  if (!t.utmSource && !t.utmMedium && !t.fbclid && !t.gclid && referrerHost && SEARCH_HOSTS.test(referrerHost)) {
    t.utmSource = referrerHost.replace(/^www\./, "").split(".")[0].toLowerCase();
    t.utmMedium = "organic";
  }
  const meaningful = Object.values(t).some(Boolean);
  if (!meaningful) return null;
  const path = pathname.startsWith("/") && !pathname.startsWith("//") ? pathname.slice(0, 300) : undefined;
  return { ...t, ...(path ? { landingPath: path } : {}), capturedAt: now.toISOString() };
}

function fresh(t: FirstTouch | null, now = new Date()): t is FirstTouch {
  if (!t?.capturedAt) return false;
  const ms = now.getTime() - new Date(t.capturedAt).getTime();
  return Number.isFinite(ms) && ms <= MAX_AGE_DAYS * 86_400_000;
}

export function readFirstTouch(): FirstTouch | null {
  try {
    const raw = window.localStorage.getItem(FIRST_TOUCH_KEY);
    const v = raw ? (JSON.parse(raw) as FirstTouch) : null;
    return fresh(v) ? v : null;
  } catch {
    return null;
  }
}

export function storeFirstTouch(t: FirstTouch): void {
  try {
    window.localStorage.setItem(FIRST_TOUCH_KEY, JSON.stringify(t));
  } catch {
    /* storage unavailable */
  }
  try {
    const value = encodeURIComponent(JSON.stringify(t));
    if (value.length < 1500) document.cookie = `${FIRST_TOUCH_COOKIE}=${value}; path=/; max-age=${MAX_AGE_DAYS * 86400}; samesite=lax`;
  } catch {
    /* ignore */
  }
}

/** Run on every page load: stores the first touch once, never overwrites it. */
export function captureFirstTouch(): void {
  if (typeof window === "undefined") return;
  const existing = readFirstTouch();
  let host = "";
  try {
    host = document.referrer ? new URL(document.referrer).hostname : "";
    if (host === window.location.hostname) host = "";
  } catch {
    host = "";
  }
  const t = parseFirstTouch(window.location.search, window.location.pathname, host);
  if (!t) return;
  // First touch wins, except that scanning a printed sticker is a deliberate act worth keeping.
  if (existing && !(t.qrCode && !existing.qrCode)) {
    // A friend's invite code is kept until sign-up even when another first touch came earlier.
    if (t.refCode && !existing.refCode) storeFirstTouch({ ...existing, refCode: t.refCode });
    return;
  }
  storeFirstTouch(t);
}

export const INSTALL_ID_KEY = "montra_install_id";

/** A random id for this browser (no device data), created once; sent only with a friend's code. */
export function installId(): string | undefined {
  try {
    const known = window.localStorage.getItem(INSTALL_ID_KEY);
    if (known && /^[a-z0-9]{8,64}$/.test(known)) return known;
    const bytes = new Uint8Array(12);
    window.crypto.getRandomValues(bytes);
    const id = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    window.localStorage.setItem(INSTALL_ID_KEY, id);
    return id;
  } catch {
    return undefined;
  }
}

/** What to send to the API with a request / a sign-up (undefined when nothing is known). */
export function attributionPayload(extra: Record<string, string | undefined> = {}): (FirstTouch & Record<string, string | undefined>) | undefined {
  const t = readFirstTouch();
  const merged: FirstTouch & Record<string, string | undefined> = { ...(t ?? {}), ...extra };
  // The install id lets the server hold look-alike invites for review; it travels only with a friend's code.
  if (merged.refCode && typeof window !== "undefined") merged.deviceId = installId();
  return Object.values(merged).some(Boolean) ? merged : undefined;
}
