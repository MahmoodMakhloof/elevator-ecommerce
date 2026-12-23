/**
 * THE central catalogue of usage events (docs/ANALYTICS.md).
 *
 * Every event the platform records is declared here, with the props it may
 * carry. The ingestion endpoint and the server helper both validate against
 * it: an unknown name is rejected, an undeclared or malformed prop is dropped.
 * Adding an event = one entry here (+ the copy in each client SDK's typed name
 * list, which a spec keeps in sync).
 *
 * Privacy (enforced by the prop types below, not by convention):
 *  - no phone numbers, e-mails, names, addresses or free text, ever;
 *  - ids are opaque (UUID / reference starting with a letter), numbers are
 *    bounded integers, strings are closed enums or sanitized route patterns;
 *  - money amounts are NOT tracked here (deal amounts live in market_deals /
 *    service_deals); events only say whether an amount was given.
 *
 * Pure module: no Nest / Prisma imports.
 */

export const ANALYTICS_SURFACES = ['CUSTOMER_APP', 'BUSINESS_APP', 'WEB_CLIENT', 'WEB_TRADER', 'WEB_ADMIN', 'SERVER'] as const;
export type AnalyticsSurface = (typeof ANALYTICS_SURFACES)[number];
export const CLIENT_SURFACES = ANALYTICS_SURFACES.filter((s) => s !== 'SERVER') as Exclude<AnalyticsSurface, 'SERVER'>[];

/** Who may emit an event: browsers/apps (`client`), domain code (`server`). */
export type EventSource = 'client' | 'server';

export type PropSpec =
  /** Opaque id: a UUID, or a reference like ORD-1203 / PR-7K2Q (starts with a letter). */
  | { type: 'id' }
  /** Integer in [0, max]. */
  | { type: 'int'; max: number }
  | { type: 'bool' }
  | { type: 'enum'; values: readonly string[] }
  /** Screen / route pattern; ids are replaced by `:id` (see sanitizeRoute). */
  | { type: 'route' }
  /** ISO-3166 alpha-2 country code. */
  | { type: 'country' };

export interface EventSpec {
  /** Arabic one-liner, shown in docs and the admin dashboard. */
  label: string;
  sources: readonly EventSource[];
  props: Readonly<Record<string, PropSpec>>;
}

/** Markets of the funnel / deal events. */
export const MARKETS = ['OPEN', 'USED', 'SERVICES', 'TENDERS', 'STORE'] as const;
export type Market = (typeof MARKETS)[number];

const id = { type: 'id' } as const;
const bool = { type: 'bool' } as const;
const int = (max: number) => ({ type: 'int', max }) as const;
const oneOf = (...values: string[]) => ({ type: 'enum', values }) as const;
const market = oneOf(...MARKETS);
const CLIENT = ['client'] as const;
const SERVER = ['server'] as const;

export const EVENT_CATALOGUE = {
  // ------------------------------------------------------------ app / web (client)
  app_opened: { label: 'فتح التطبيق أو الموقع', sources: CLIENT, props: { coldStart: bool } },
  screen_view: { label: 'عرض شاشة / صفحة', sources: CLIENT, props: { screen: { type: 'route' } } },
  search_performed: { label: 'بحث (بدون نص البحث)', sources: CLIENT, props: { area: oneOf('STORE', 'USED', 'PROVIDERS', 'TENDERS', 'MARKET'), results: int(10_000) } },
  signin_started: { label: 'بدء تسجيل الدخول', sources: CLIENT, props: {} },
  // Funnel steps seen only by the client (what the customer looked at before acting).
  'market.request_form_opened': { label: 'فتح نموذج «اطلب قطعة»', sources: CLIENT, props: {} },
  'market.offer_viewed': { label: 'عرض تفاصيل عرض سعر', sources: CLIENT, props: { requestId: id, offerId: id } },
  'market.request_viewed': { label: 'التاجر يفتح طلبًا', sources: CLIENT, props: { requestId: id } },
  'store.product_viewed': { label: 'عرض منتج في المتجر', sources: CLIENT, props: { itemId: id } },
  'store.cart_added': { label: 'إضافة إلى السلة', sources: CLIENT, props: { itemId: id, quantity: int(10_000) } },
  'store.checkout_started': { label: 'بدء الدفع', sources: CLIENT, props: { itemCount: int(1_000) } },
  'services.job_form_opened': { label: 'فتح نموذج «اطلب فني»', sources: CLIENT, props: {} },
  'services.provider_viewed': { label: 'عرض ملف مقدم خدمة', sources: CLIENT, props: { providerId: id } },
  'tenders.form_opened': { label: 'فتح نموذج المناقصة', sources: CLIENT, props: {} },
  'tenders.viewed': { label: 'عرض مناقصة', sources: CLIENT, props: { tenderId: id } },
  'used.listing_viewed': { label: 'عرض إعلان مستعمل', sources: CLIENT, props: { listingId: id } },
  'used.listing_form_opened': { label: 'فتح نموذج إعلان مستعمل', sources: CLIENT, props: {} },
  'store.used_alternative_clicked': { label: 'نقر على بديل مستعمل من صفحة منتج', sources: CLIENT, props: { itemId: id, listingId: id } },
  'used.new_equivalent_clicked': { label: 'نقر على «متوفر جديد في المتجر» من إعلان مستعمل', sources: CLIENT, props: { listingId: id, itemId: id } },
  'deal.prompt_shown': { label: 'ظهور سؤال «اشتريت؟»', sources: CLIENT, props: { market } },
  // «محتاج إيه؟» (docs/WHAT_DO_YOU_NEED.md): the two questions and where they route.
  'needs.opened': { label: 'فتح «محتاج إيه؟»', sources: CLIENT, props: {} },
  'needs.answered': { label: 'إجابة سؤال في «محتاج إيه؟»', sources: CLIENT, props: { step: oneOf('KIND', 'SCOPE'), answer: oneOf('PARTS', 'WORK', 'CABIN', 'SINGLE', 'PROJECT') } },
  'needs.routed': { label: 'توجيه من «محتاج إيه؟» لخدمة', sources: CLIENT, props: { destination: oneOf('PARTS', 'TECHNICIAN', 'TENDER', 'CABIN') } },

  // ------------------------------------------------------------ domain (server)
  'auth.signed_up': { label: 'حساب جديد', sources: SERVER, props: { role: oneOf('CUSTOMER', 'TRADER', 'CABIN_MANUFACTURER', 'PROVIDER', 'OTHER'), method: oneOf('PHONE', 'EMAIL', 'OTHER') } },
  'market.request_posted': { label: 'نشر طلب قطعة', sources: SERVER, props: { requestId: id, lineCount: int(100), hasPhotos: bool, hasVoice: bool, source: oneOf('APP', 'WEB', 'WHATSAPP', 'PHONE', 'OTHER'), repost: bool, storeItemId: id, batchId: id, batchSize: int(20) } },
  'market.offer_sent': { label: 'إرسال عرض سعر', sources: SERVER, props: { requestId: id, offerId: id, optionCount: int(20) } },
  'market.contact_revealed': { label: 'كشف رقم التاجر', sources: SERVER, props: { requestId: id, offerId: id } },
  'deal.answered': { label: 'إجابة «اشتريت؟ من مين؟»', sources: SERVER, props: { market, outcome: oneOf('BOUGHT', 'NOT_YET', 'BOUGHT_ELSEWHERE', 'GAVE_UP', 'HIRED', 'HIRED_ELSEWHERE', 'NO_DEAL'), hasAmount: bool, refId: id } },
  'store.order_placed': { label: 'طلب من المتجر', sources: SERVER, props: { orderId: id, itemCount: int(1_000), paymentMethod: oneOf('BANK_TRANSFER', 'WALLET', 'CASH_ON_DELIVERY', 'CARD', 'OTHER') } },
  'store.order_paid': { label: 'تأكيد دفع طلب المتجر', sources: SERVER, props: { orderId: id } },
  'services.job_posted': { label: 'نشر طلب فني', sources: SERVER, props: { jobId: id } },
  'services.offer_sent': { label: 'مقدم خدمة يرسل عرضًا', sources: SERVER, props: { jobId: id, offerId: id } },
  'services.contact_revealed': { label: 'كشف رقم مقدم الخدمة', sources: SERVER, props: { jobId: id, offerId: id } },
  'services.instant_accepted': { label: 'فني يقبل طلبًا فوريًا', sources: SERVER, props: { jobId: id } },
  'services.instant_paid': { label: 'تأكيد دفع طلب فوري', sources: SERVER, props: { jobId: id, by: oneOf('CUSTOMER', 'AUTO', 'ADMIN') } },
  'services.provider_hired': { label: 'تم التعاقد مع مقدم خدمة', sources: SERVER, props: { jobId: id, refId: id } },
  'tenders.published': { label: 'نشر مناقصة', sources: SERVER, props: { tenderId: id } },
  'tenders.bid_submitted': { label: 'تقديم عرض في مناقصة', sources: SERVER, props: { tenderId: id } },
  'tenders.awarded': { label: 'ترسية مناقصة', sources: SERVER, props: { tenderId: id } },
  'used.listing_posted': { label: 'نشر إعلان مستعمل', sources: SERVER, props: { listingId: id } },
  'used.contact_revealed': { label: 'كشف رقم بائع مستعمل', sources: SERVER, props: { listingId: id } },
  'used.listing_sold': { label: 'إعلان مستعمل «مباع»', sources: SERVER, props: { listingId: id } },
  'provider.verified': { label: 'توثيق حساب مهني', sources: SERVER, props: { kind: oneOf('TECHNICIAN', 'COMPANY', 'TRADER', 'PROVIDER', 'OTHER') } },
} as const satisfies Record<string, EventSpec>;

export type AnalyticsEventName = keyof typeof EVENT_CATALOGUE;
export type ClientEventName = {
  [K in AnalyticsEventName]: (typeof EVENT_CATALOGUE)[K]['sources'] extends readonly (infer S)[] ? ('client' extends S ? K : never) : never;
}[AnalyticsEventName];
export type ServerEventName = {
  [K in AnalyticsEventName]: (typeof EVENT_CATALOGUE)[K]['sources'] extends readonly (infer S)[] ? ('server' extends S ? K : never) : never;
}[AnalyticsEventName];

export const ANALYTICS_EVENT_NAMES = Object.keys(EVENT_CATALOGUE) as AnalyticsEventName[];
export const CLIENT_EVENT_NAMES = ANALYTICS_EVENT_NAMES.filter((n) => (EVENT_CATALOGUE[n].sources as readonly string[]).includes('client')) as ClientEventName[];
export const SERVER_EVENT_NAMES = ANALYTICS_EVENT_NAMES.filter((n) => (EVENT_CATALOGUE[n].sources as readonly string[]).includes('server')) as ServerEventName[];

// ------------------------------------------------------------------ validation

/** Serialized props larger than this reject the whole event. */
export const MAX_PROPS_BYTES = 1024;
export const MAX_BATCH = 50;
/** Client events older than this (offline queue) are rejected. */
export const MAX_EVENT_AGE_MS = 7 * 24 * 3600_000;
/** Clock skew tolerated for client timestamps in the future. */
export const MAX_FUTURE_SKEW_MS = 5 * 60_000;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** A reference: starts with a letter, so a bare phone number can never pass. */
const REF = /^[A-Za-z][A-Za-z0-9_-]{0,63}$/;
const COUNTRY = /^[A-Z]{2}$/;
const ANON = /^[A-Za-z0-9_-]{8,64}$/;

export function isValidId(v: unknown): v is string {
  // A UUID may hold long digit runs; a reference may not (it could be a phone with a letter in front).
  return typeof v === 'string' && (UUID.test(v) || (REF.test(v) && !/\d{7,}/.test(v)));
}

export function normalizeCountry(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const c = v.trim().toUpperCase();
  return COUNTRY.test(c) ? c : null;
}

export function normalizeAnonymousId(v: unknown): string | null {
  return typeof v === 'string' && ANON.test(v) ? v : null;
}

/**
 * A route / screen name with every id-like segment replaced by `:id` and the
 * query / hash dropped: `/request/3f2a…/offer/9c…?x=1` → `/request/:id/offer/:id`.
 * Returns null when what is left still looks like personal data.
 */
export function sanitizeRoute(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  let s = v.trim().split(/[?#]/)[0].slice(0, 200);
  if (!s) return null;
  if (!s.startsWith('/')) s = `/${s}`;
  s = s
    .split('/')
    .map((seg) => {
      if (!seg) return seg;
      if (UUID.test(seg) || seg.length >= 24 || /\d{3,}/.test(seg) || /^[A-Za-z]{1,4}-(?=[A-Za-z0-9]*\d)[A-Za-z0-9]{3,}$/.test(seg)) return ':id';
      return seg;
    })
    .join('/')
    .toLowerCase();
  if (s.length > 120) s = s.slice(0, 120);
  // Expo Router groups `(tabs)` and dynamic segments `[id]` are allowed.
  return /^\/[a-z0-9/_\-()[\].:]*$/.test(s) ? s : null;
}

export function validProp(spec: PropSpec, v: unknown): unknown | undefined {
  switch (spec.type) {
    case 'id':
      return isValidId(v) ? v : undefined;
    case 'int': {
      const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
      return typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= spec.max ? n : undefined;
    }
    case 'bool':
      return typeof v === 'boolean' ? v : undefined;
    case 'enum':
      return typeof v === 'string' && spec.values.includes(v) ? v : undefined;
    case 'route':
      return sanitizeRoute(v) ?? undefined;
    case 'country':
      return normalizeCountry(v) ?? undefined;
  }
}

export type EventRejection = 'UNKNOWN_EVENT' | 'SOURCE_NOT_ALLOWED' | 'PROPS_TOO_LARGE' | 'BAD_TIMESTAMP';

export interface CleanEvent {
  name: AnalyticsEventName;
  occurredAt: Date;
  props: Record<string, unknown> | null;
  /** Prop keys that were undeclared or malformed and therefore dropped. */
  dropped: string[];
}

/**
 * Validates one raw event against the catalogue. Unknown names and events the
 * source may not emit are rejected; props are whitelisted per event (unknown
 * or malformed keys are dropped, never stored).
 */
export function cleanEvent(
  raw: { name?: unknown; occurredAt?: unknown; props?: unknown },
  source: EventSource,
  now = new Date(),
): CleanEvent | { rejected: EventRejection } {
  const name = typeof raw?.name === 'string' ? raw.name : '';
  if (!Object.prototype.hasOwnProperty.call(EVENT_CATALOGUE, name)) return { rejected: 'UNKNOWN_EVENT' };
  const spec: EventSpec = EVENT_CATALOGUE[name as AnalyticsEventName];
  if (!spec.sources.includes(source)) return { rejected: 'SOURCE_NOT_ALLOWED' };

  let occurredAt = now;
  if (raw.occurredAt !== undefined && raw.occurredAt !== null) {
    const t = typeof raw.occurredAt === 'number' ? raw.occurredAt : Date.parse(String(raw.occurredAt));
    if (!Number.isFinite(t)) return { rejected: 'BAD_TIMESTAMP' };
    if (t < now.getTime() - MAX_EVENT_AGE_MS) return { rejected: 'BAD_TIMESTAMP' };
    occurredAt = t > now.getTime() + MAX_FUTURE_SKEW_MS ? now : new Date(t);
  }

  const input = raw.props && typeof raw.props === 'object' && !Array.isArray(raw.props) ? (raw.props as Record<string, unknown>) : {};
  const out: Record<string, unknown> = {};
  const dropped: string[] = [];
  for (const [k, v] of Object.entries(input)) {
    if (v === undefined || v === null) continue;
    const p = Object.prototype.hasOwnProperty.call(spec.props, k) ? spec.props[k] : undefined;
    const ok = p ? validProp(p, v) : undefined;
    if (ok === undefined) dropped.push(k.slice(0, 40));
    else out[k] = ok;
  }
  const props = Object.keys(out).length ? out : null;
  if (props && JSON.stringify(props).length > MAX_PROPS_BYTES) return { rejected: 'PROPS_TOO_LARGE' };
  return { name: name as AnalyticsEventName, occurredAt, props, dropped };
}

export function isRejection(e: CleanEvent | { rejected: EventRejection }): e is { rejected: EventRejection } {
  return (e as { rejected?: unknown }).rejected !== undefined;
}
