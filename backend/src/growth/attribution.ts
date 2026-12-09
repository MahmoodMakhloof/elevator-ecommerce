/**
 * Where a request or a signup came from (growth item 5). Pure rules, no Nest/Prisma.
 *
 *  - sanitizeAttribution: the one gate every client-supplied value passes. Bounded
 *    strings, no PII (an email or a phone number in a UTM field is dropped), the
 *    landing path without its query string, click ids in their own format, and
 *    nothing older than the attribution window.
 *  - channelOf: QR > REFERRAL > ADS > SEO > WHATSAPP > PHONE > OTHER > DIRECT.
 *  - parseWhatsAppTag: «#QR-ABCD2345», «#REF-AB12CD», «#C-spring_sale» in a wa.me prefill.
 */

export const ATTRIBUTION_CHANNELS = ['QR', 'REFERRAL', 'ADS', 'SEO', 'WHATSAPP', 'PHONE', 'DIRECT', 'OTHER'] as const;
export type AttributionChannel = (typeof ATTRIBUTION_CHANNELS)[number];
/** PHONE = an admin logged the customer's call (concierge). */
export type AttributionSurface = 'WEB' | 'APP' | 'WHATSAPP' | 'PHONE';

export interface RawAttribution {
  utmSource?: unknown;
  utmMedium?: unknown;
  utmCampaign?: unknown;
  utmContent?: unknown;
  utmTerm?: unknown;
  qrCode?: unknown;
  refCode?: unknown;
  landingPath?: unknown;
  fbclid?: unknown;
  gclid?: unknown;
  capturedAt?: unknown;
}

export interface CleanAttribution {
  channel: AttributionChannel;
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  utmContent: string | null;
  utmTerm: string | null;
  qrCode: string | null;
  refCode: string | null;
  landingPath: string | null;
  fbclid: string | null;
  gclid: string | null;
  capturedAt: Date | null;
}

const DAY_MS = 86_400_000;
const CODE = /^[A-Za-z0-9_-]{3,32}$/;
const QR = /^[A-Za-z0-9]{4,16}$/;
const CLICK_ID = /^[A-Za-z0-9_.-]{5,200}$/;
/** Longest attribution window we accept even if a setting says more. */
export const MAX_WINDOW_DAYS = 365;

const LIMITS = { utmSource: 80, utmMedium: 80, utmCampaign: 120, utmContent: 120, utmTerm: 120 } as const;

/** An e-mail address, or a run of 7+ digits (a phone number), hides personal data. */
export function looksLikePii(value: string): boolean {
  if (/[^\s@]+@[^\s@]+/.test(value)) return true;
  const digits = value.replace(/[\s().-]/g, '');
  return /\+?\d{7,}/.test(digits);
}

function cleanText(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  // eslint-disable-next-line no-control-regex
  const v = value.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
  if (!v || looksLikePii(v)) return null;
  return v;
}

function cleanPath(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  let v = value.trim();
  if (v.startsWith('http')) {
    try {
      v = new URL(v).pathname;
    } catch {
      return null;
    }
  }
  if (!v.startsWith('/') || v.startsWith('//')) return null;
  v = v.split(/[?#]/)[0].slice(0, 300);
  // A path segment that carries an e-mail or a phone number is not kept.
  return v && !looksLikePii(v) ? v : null;
}

function cleanCapturedAt(value: unknown, windowDays: number, now: Date): { at: Date | null; stale: boolean } {
  if (typeof value !== 'string' && !(value instanceof Date)) return { at: null, stale: false };
  const t = new Date(value).getTime();
  if (!Number.isFinite(t)) return { at: null, stale: false };
  // A clock a few minutes ahead is fine; further ahead is garbage.
  if (t > now.getTime() + 5 * 60_000) return { at: null, stale: false };
  const limit = Math.min(Math.max(1, windowDays), MAX_WINDOW_DAYS) * DAY_MS;
  if (now.getTime() - t > limit) return { at: null, stale: true };
  return { at: new Date(t), stale: false };
}

const PAID_MEDIUMS = new Set(['cpc', 'ppc', 'paid', 'paidsocial', 'paid_social', 'paid-social', 'cpm', 'ads', 'ad', 'display', 'social_paid', 'sponsored']);
const SEARCH_SOURCES = new Set(['google', 'bing', 'yahoo', 'duckduckgo', 'yandex', 'baidu']);

export function channelOf(
  a: Pick<CleanAttribution, 'qrCode' | 'refCode' | 'fbclid' | 'gclid' | 'utmSource' | 'utmMedium' | 'utmCampaign' | 'utmContent' | 'utmTerm'>,
  surface: AttributionSurface = 'WEB',
): AttributionChannel {
  if (a.qrCode) return 'QR';
  if (a.refCode) return 'REFERRAL';
  const medium = (a.utmMedium ?? '').toLowerCase();
  const source = (a.utmSource ?? '').toLowerCase();
  if (a.fbclid || a.gclid || PAID_MEDIUMS.has(medium)) return 'ADS';
  if (medium === 'organic' || (SEARCH_SOURCES.has(source) && !medium)) return 'SEO';
  if (surface === 'WHATSAPP' || source === 'whatsapp') return 'WHATSAPP';
  if (surface === 'PHONE') return 'PHONE';
  if (a.utmSource || a.utmMedium || a.utmCampaign || a.utmContent || a.utmTerm) return 'OTHER';
  return 'DIRECT';
}

/**
 * The value stored with a request or an account. `null` = nothing worth storing
 * (no input, or only stale input). A first-touch older than `windowDays` is dropped
 * entirely: a click from three months ago did not cause today's request.
 */
export function sanitizeAttribution(
  raw: unknown,
  opts: { surface?: AttributionSurface; windowDays?: number; now?: Date } = {},
): CleanAttribution | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as RawAttribution;
  const now = opts.now ?? new Date();
  const when = cleanCapturedAt(r.capturedAt, opts.windowDays ?? 30, now);
  if (when.stale) return null;

  const qr = typeof r.qrCode === 'string' && QR.test(r.qrCode.trim()) ? r.qrCode.trim().toUpperCase() : null;
  const ref = typeof r.refCode === 'string' && CODE.test(r.refCode.trim()) ? r.refCode.trim().toUpperCase() : null;
  const fbclid = typeof r.fbclid === 'string' && CLICK_ID.test(r.fbclid.trim()) ? r.fbclid.trim() : null;
  const gclid = typeof r.gclid === 'string' && CLICK_ID.test(r.gclid.trim()) ? r.gclid.trim() : null;
  const base = {
    utmSource: cleanText(r.utmSource, LIMITS.utmSource),
    utmMedium: cleanText(r.utmMedium, LIMITS.utmMedium),
    utmCampaign: cleanText(r.utmCampaign, LIMITS.utmCampaign),
    utmContent: cleanText(r.utmContent, LIMITS.utmContent),
    utmTerm: cleanText(r.utmTerm, LIMITS.utmTerm),
    qrCode: qr,
    refCode: ref,
    fbclid,
    gclid,
  };
  const meaningful = Object.values(base).some((v) => v !== null);
  const landingPath = cleanPath(r.landingPath);
  // A bare landing path with no campaign data says nothing about the source.
  if (!meaningful) return null;
  return { ...base, landingPath, capturedAt: when.at, channel: channelOf(base, opts.surface ?? 'WEB') };
}

/**
 * Tags a wa.me link carries in its prefilled text so the bot can attribute the chat.
 * «#QR-ABCD2345» (sticker), «#REF-AB12CD» (a friend's code), «#C-spring_sale» (campaign).
 * The first of each kind wins; QR beats REF beats campaign in channelOf.
 */
export function parseWhatsAppTag(text: unknown): RawAttribution | null {
  if (typeof text !== 'string' || !text) return null;
  const out: RawAttribution = {};
  const qr = /#QR-([A-Za-z0-9]{4,16})\b/.exec(text);
  const ref = /#REF-([A-Za-z0-9_-]{3,32})\b/.exec(text);
  const cmp = /#C-([A-Za-z0-9_-]{2,60})\b/.exec(text);
  if (qr) out.qrCode = qr[1];
  if (ref) out.refCode = ref[1];
  if (cmp) {
    out.utmSource = 'whatsapp';
    out.utmMedium = 'chat';
    out.utmCampaign = cmp[1];
  }
  return Object.keys(out).length ? out : null;
}

/** Newest tag in a chat's inbound messages (oldest first) — first-touch: the earliest tagged one. */
export function firstWhatsAppTag(messages: Array<{ body: string }>): RawAttribution | null {
  for (const m of messages) {
    const tag = parseWhatsAppTag(m.body);
    if (tag) return tag;
  }
  return null;
}
