/** Open market shapes and helpers for the trader portal. */

export type ProType = "TECHNICIAN" | "COMPANY" | null;

export interface Requester {
  proType: ProType;
  companyName: string | null;
  requestsCount: number;
}

export interface Place {
  countryCode: string;
  city: string | null;
  region: { id: string; nameAr: string; nameEn: string } | null;
  country: { code: string; nameAr: string; nameEn: string; currency: string; currencyDecimals: number };
}

/** Quote lines (backend open-market/market-lines.ts). */
export interface RequestLine {
  no: number;
  kind: "PART" | "SERVICE";
  name: string;
  quantity: number;
  unit: string | null;
  brand: string | null;
  partNumber: string | null;
  notes: string | null;
  images: string[];
  categoryId: string | null;
}

export interface OfferLine {
  line: number;
  unitPrice: number;
  quantity: number;
  subtotal: number;
  alternative: boolean;
  note: string | null;
  leadTimeDays: number | null;
}

export interface MarketFileRef {
  url: string;
  name: string;
  size: number;
  mime: string;
}

export const MARKET_FILE_ACCEPT = ".xlsx,.xls,.csv,.pdf,.docx,.doc,.jpg,.jpeg,.png,.webp";

export interface MyOffer {
  id: string;
  options?: Array<{ label: string; price: number }>;
  minPrice: string | number;
  currency: string;
  status: "ACTIVE" | "WITHDRAWN" | "EXPIRED";
  isAgent?: boolean | null;
  origin?: string | null;
  warrantyMonths?: number | null;
  deliveryDays?: number | null;
  note?: string | null;
  validUntil?: string;
  createdAt?: string;
  priceUpdatedAt?: string | null;
  previousMinPrice?: number | null;
  /** The customer opened this offer's contact (inbox tabs). */
  contacted?: boolean;
  lineItems?: OfferLine[] | null;
  total?: number;
  linesSum?: number | null;
  discount?: number;
  coverage?: { priced: number; of: number; full: boolean };
  attachment?: MarketFileRef | null;
  /** History: the customer confirmed buying from me (CONFIRMED) or bought elsewhere / gave up (LOST). */
  deal?: { status: "CONFIRMED"; amount: number | null; currency: string | null } | { status: "LOST" } | null;
  dealConfirmed?: boolean;
  /** My own «هل تمت الصفقة؟» answer (POST /trader/market/offers/:offerId/deal), list and detail; null until answered. */
  dealReport?: { outcome: "SOLD" | "NOT_SOLD"; amount: number | null; currency: string | null; reportedAt: string } | null;
  /** v2 (optional until the backend ships it): a «سعر PRO» offer for a verified technician/company. */
  proPrice?: boolean | null;
}

/**
 * v11 quote cart: a request the customer sent with others (one batchId).
 * `batchSiblings` lists only the siblings THIS trader also received.
 */
export interface BatchSibling {
  id: string;
  reference: string;
  title: string;
  quantity: number;
}

export interface BatchInfo {
  batchId?: string | null;
  /** How many requests the customer's batch holds (1 = a single request). */
  batchSize?: number | null;
  batchSiblings?: BatchSibling[] | null;
}

export type InboxTab = "new" | "offered" | "closed" | "history";

export interface MarketStats {
  requestsReceived: number;
  requestsReceived30d: number;
  offersSent: number;
  offersSent30d: number;
  declined: number;
  contacted: number;
  responseRate: number | null;
  contactRate: number | null;
  rating: number;
  ratingCount: number;
  /** Customers who confirmed buying from me. */
  confirmedDeals?: number;
  /** With ?period=: the monthly performance report. */
  month?: TraderMonthReport | null;
}

/**
 * GET /trader/market/stats?period=current|previous → `month` (growth item 6).
 * Definitions: backend/src/open-market/trader-report.ts.
 */
export interface TraderMonthReport {
  month: string;
  period: "current" | "previous";
  from: string;
  to: string;
  timezone: string;
  /** Requests that reached me in the month. */
  received: number;
  /** Of those, opened (or answered). */
  seen: number;
  /** Of those, answered with an offer. */
  replied: number;
  declined: number;
  /** Of those, the customer revealed my contact. */
  chosen: number;
  /** Median minutes from the request reaching me to my offer. */
  responseMinutes: number | null;
  replyRate: number | null;
  rank: { rank: number; of: number } | null;
  rankCategory: { id: string; name: string; nameAr: string | null } | null;
  shopRequests: number;
  missedCount: number;
  missed: Array<{ requestId: string; reference: string; title: string; dispatchedAt: string; status: string }>;
  monthlyReportOptOut: boolean;
}

/** GET /trader/market/plan — the profit switch (market.phase) as the trader sees it. */
export interface TraderMarketPlan {
  phase: "OPEN" | "QUOTA" | "SUBSCRIPTION";
  /** «تاجر مؤسس»: priority dispatch, free period, badge for customers. */
  isFoundingTrader?: boolean;
  usage: {
    show: boolean;
    tier: "FREE" | "SUBSCRIBED" | "EXEMPT";
    limited: boolean;
    used: number;
    limit: number | null;
    remaining: number | null;
    resetsAt: string | null;
    subscribedUntil: string | null;
  };
  freeOffersPerMonth: number;
  available: boolean;
  monthlyPrice: number | null;
  currency: string | null;
  currencyDecimals: number;
  methods: { wallet: boolean; bankTransfer: boolean };
  /** Owner only: absent for a team member (the owner's personal wallet). */
  walletBalance?: number;
  walletCurrency?: string;
  bankDetails?: Record<string, string | null> | null;
  /** Owner only: absent for a team member (the owner's payment history). */
  history?: Array<{
    id: string;
    months: number;
    amount: number;
    currency: string;
    method: "WALLET" | "BANK_TRANSFER";
    status: "PENDING" | "RECEIPT_SUBMITTED" | "ACTIVE" | "REJECTED" | "CANCELLED";
    referenceCode: string;
    endsAt: string | null;
    rejectionReason: string | null;
    createdAt: string;
  }>;
}

/** GET /trader/market/featured («ظهور مميز»). `enabled: false`: the feature is off — hide every entry to it. */
export type TraderFeaturedPlan =
  | { enabled: false }
  | {
      enabled: true;
      currency: string | null;
      currencyDecimals: number;
      categories: Array<{ id: string; name: string; nameAr: string | null; monthlyPrice: number | null; available: boolean; featuredUntil: string | null }>;
      /** Owner only (absent for a team member). */
      methods?: { wallet: boolean; bankTransfer: boolean };
      walletBalance?: number;
      walletCurrency?: string;
      bankDetails?: Record<string, string | null> | null;
      history?: Array<{
        id: string;
        categoryId: string;
        months: number;
        amount: number;
        currency: string;
        method: "ADMIN" | "WALLET" | "BANK_TRANSFER";
        status: "PENDING" | "RECEIPT_SUBMITTED" | "ACTIVE" | "REJECTED" | "CANCELLED";
        referenceCode: string;
        startsAt: string | null;
        endsAt: string | null;
        rejectionReason: string | null;
        createdAt: string;
        live: boolean;
      }>;
    };

export interface InboxItem extends Place, BatchInfo {
  id: string;
  reference: string;
  title: string;
  lineCount?: number;
  images: string[] | null;
  brand: string | null;
  quantity: number;
  offersCount: number;
  expiresAt: string;
  createdAt: string;
  seen: boolean;
  status?: "OPEN" | "CLOSED" | "EXPIRED" | "CANCELLED";
  declined?: boolean;
  requester: Requester;
  myOffer: MyOffer | null;
}

export interface MarketRequest extends Place, BatchInfo {
  /** MANAGED market: the customer is anonymous and you talk to them in the chat (no phone, no «تواصل»). */
  managed?: boolean;
  chatOpen?: boolean;
  thread?: { id: string; unread: number; lastMessageAt: string | null } | null;
  id: string;
  reference: string;
  title: string;
  description: string | null;
  images: string[] | null;
  voiceNoteUrl: string | null;
  brand: string | null;
  specs: { horsepower?: number; speed?: string; agentOnly?: boolean; withInstallation?: boolean } | null;
  quantity: number;
  status: "OPEN" | "CLOSED" | "EXPIRED" | "CANCELLED";
  offersCount: number;
  expiresAt: string;
  createdAt: string;
  category: { id: string; name: string; nameAr: string | null } | null;
  /** Lines with contact details masked. */
  lines?: RequestLine[];
  lineCount?: number;
  /** The customer's files (names masked). */
  attachments?: MarketFileRef[];
  requester: Requester;
  myOffer: MyOffer | null;
  /** v2 (optional): the backend accepts the per-offer PRO flag for this request. */
  proPriceAllowed?: boolean;
  /** v11: the catalog item the request is for (identity locked), and a small card of it. */
  storeItemId?: string | null;
  catalogItem?: { id: string; name: string; image: string | null } | null;
  /** v11: the customer's own note on a catalog-linked request. */
  customerNote?: string | null;
}

export function localName(row: { nameAr?: string | null; nameEn?: string | null; name?: string | null } | null | undefined, locale: string): string {
  if (!row) return "";
  return (locale === "ar" ? row.nameAr || row.nameEn || row.name : row.nameEn || row.name || row.nameAr) || "";
}

export function placeLabel(p: Place, locale: string): string {
  const parts = [p.city, localName(p.region, locale), localName(p.country, locale)].filter(Boolean);
  return parts.filter((v, i) => parts.indexOf(v) === i).join(locale === "ar" ? "، " : ", ");
}

/** Any currency with its own minor units (KWD 3, IQD 0). */
export function formatMoney(amount: number | string | null | undefined, currency: string, decimals: number, locale: string): string {
  const n = typeof amount === "string" ? Number(amount) : amount ?? 0;
  try {
    return new Intl.NumberFormat(locale === "ar" ? "ar-EG-u-nu-latn" : "en-US", {
      style: "currency",
      currency,
      minimumFractionDigits: 0,
      maximumFractionDigits: decimals,
    })
      .format(Number.isFinite(n) ? (n as number) : 0)
      // The Arabic EGP symbol ends with a stray full stop («ج.م.»); the portal writes «ج.م».
      .replace("ج.م.", "ج.م");
  } catch {
    return `${n} ${currency}`;
  }
}

