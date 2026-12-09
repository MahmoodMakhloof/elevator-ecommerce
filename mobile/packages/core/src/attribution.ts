/**
 * First-touch attribution for the app (growth item 5): the same idea as the website's
 * lib/attribution/capture.ts. The first deep link that carries campaign data
 * (utm_*, fbclid, gclid, ref, qr) is remembered; it is sent with «post a request»
 * and with the OTP sign-up, and the server re-checks it. No personal data: UTM
 * values that look like a phone number or e-mail are dropped.
 *
 * The apps feed it from the URL that opened them (apps/*\/app/_layout.tsx).
 */
import { StorageKeys, getItem, getJson, setItem, setJson } from './storage';

export interface AppFirstTouch {
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmContent?: string;
  utmTerm?: string;
  qrCode?: string;
  refCode?: string;
  fbclid?: string;
  gclid?: string;
  /** ISO time of the first touch. */
  capturedAt?: string;
}

const MAX_AGE_DAYS = 90;
const looksLikePii = (v: string) => /[^\s@]+@[^\s@]+/.test(v) || /\+?\d{7,}/.test(v.replace(/[\s().-]/g, ''));

function clean(v: string | null | undefined, max: number): string | undefined {
  if (!v) return undefined;
  const t = v.replace(/\s+/g, ' ').trim().slice(0, max);
  return t && !looksLikePii(t) ? t : undefined;
}

function queryOf(url: string): URLSearchParams {
  const i = url.indexOf('?');
  if (i < 0) return new URLSearchParams();
  return new URLSearchParams(url.slice(i + 1).split('#')[0]);
}

/** Pure: what a deep link tells us (null when nothing). */
export function parseAppFirstTouch(url: string, now = new Date()): AppFirstTouch | null {
  const p = queryOf(url);
  const qr = p.get('qr') ?? '';
  // «هات زميلك» links are https://<site>/invite/<CODE> (or ?ref=CODE).
  const invite = /\/invite\/([A-Za-z0-9]{4,12})(?:[/?#]|$)/.exec(url);
  const ref = invite?.[1] ?? p.get('ref') ?? '';
  const fb = p.get('fbclid') ?? '';
  const g = p.get('gclid') ?? '';
  const t: AppFirstTouch = {
    utmSource: clean(p.get('utm_source'), 80),
    utmMedium: clean(p.get('utm_medium'), 80),
    utmCampaign: clean(p.get('utm_campaign'), 120),
    utmContent: clean(p.get('utm_content'), 120),
    utmTerm: clean(p.get('utm_term'), 120),
    qrCode: /^[A-Za-z0-9]{4,16}$/.test(qr) ? qr.toUpperCase() : undefined,
    refCode: /^[A-Za-z0-9_-]{3,32}$/.test(ref) ? ref.toUpperCase() : undefined,
    fbclid: /^[A-Za-z0-9_.-]{5,200}$/.test(fb) ? fb : undefined,
    gclid: /^[A-Za-z0-9_.-]{5,200}$/.test(g) ? g : undefined,
  };
  return Object.values(t).some(Boolean) ? { ...t, capturedAt: now.toISOString() } : null;
}

let cache: AppFirstTouch | null | undefined;

async function load(): Promise<AppFirstTouch | null> {
  if (cache !== undefined) return cache;
  const stored = await getJson<AppFirstTouch>(StorageKeys.firstTouch);
  const ms = stored?.capturedAt ? Date.now() - new Date(stored.capturedAt).getTime() : Infinity;
  cache = stored && Number.isFinite(ms) && ms <= MAX_AGE_DAYS * 86_400_000 ? stored : null;
  return cache;
}

/** Call with every URL that opens the app. First touch wins, except that a QR scan is kept over a weaker one. */
export async function captureAppAttribution(url: string | null | undefined): Promise<void> {
  if (!url) return;
  const t = parseAppFirstTouch(url);
  if (!t) return;
  const existing = await load();
  if (existing && !(t.qrCode && !existing.qrCode)) {
    // A friend's invite is kept until sign-up even when another first touch came earlier.
    if (t.refCode && !existing.refCode) {
      cache = { ...existing, refCode: t.refCode };
      await setJson(StorageKeys.firstTouch, cache);
    }
    return;
  }
  cache = t;
  await setJson(StorageKeys.firstTouch, t);
}

/** A random id for this install (no device data), created once. */
async function installId(): Promise<string | undefined> {
  try {
    const known = await getItem(StorageKeys.installId);
    if (known) return known;
    const id = Array.from({ length: 24 }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 36)]).join('');
    await setItem(StorageKeys.installId, id);
    return id;
  } catch {
    return undefined;
  }
}

/** What the API calls send (undefined when nothing is known). */
export async function appAttributionPayload(): Promise<(AppFirstTouch & { landingPath?: string; deviceId?: string }) | undefined> {
  const t = await load();
  if (!t) return undefined;
  // The install id travels only with a friend's code: it lets the server hold look-alike invites for review.
  return t.refCode ? { ...t, deviceId: await installId() } : t;
}
