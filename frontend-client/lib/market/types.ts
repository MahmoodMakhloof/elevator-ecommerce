/** Open market (السوق المفتوح) — shapes returned by /market, /geo, /verification. */

export interface Country {
  code: string;
  nameAr: string;
  nameEn: string;
  dialCode: string;
  currency: string;
  currencyDecimals: number;
  isEnabled: boolean;
  proDocs: Record<ProType, string[]>;
}

export interface Region {
  id: string;
  nameAr: string;
  nameEn: string;
}

export type ProType = "TECHNICIAN" | "COMPANY";
export type PartRequestStatus = "DRAFT" | "OPEN" | "CLOSED" | "EXPIRED" | "CANCELLED";
export type PartOfferStatus = "ACTIVE" | "WITHDRAWN" | "EXPIRED";

export interface PartRequestSpecs {
  horsepower?: number;
  speed?: string;
  agentOnly?: boolean;
  withInstallation?: boolean;
}

export interface PlaceInfo {
  countryCode: string;
  city: string | null;
  region: Region | null;
  country: { code: string; nameAr: string; nameEn: string; currency: string; currencyDecimals: number };
}

/** Quote lines (طلب عرض سعر بعدة بنود): backend open-market/market-lines.ts. */
export type LineKind = "PART" | "SERVICE";

export interface RequestLineInput {
  kind?: LineKind;
  name: string;
  quantity?: number;
  unit?: string;
  brand?: string;
  partNumber?: string;
  notes?: string;
  images?: string[];
  categoryId?: string;
}

export interface RequestLine {
  no: number;
  kind: LineKind;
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

export interface LineCoverage {
  priced: number;
  of: number;
  full: boolean;
}

/** A private file on a request/offer (POST /market/files). */
export interface MarketFileRef {
  url: string;
  name: string;
  size: number;
  mime: string;
}

export const MAX_REQUEST_LINES = 30;
export const MAX_REQUEST_FILES = 5;
export const MARKET_FILE_MAX_MB = 10;
export const MARKET_FILE_ACCEPT = ".xlsx,.xls,.csv,.pdf,.docx,.doc,.jpg,.jpeg,.png,.webp";

export interface CreatePartRequestInput {
  /** Optional with `lines` (the first line's name). */
  title?: string;
  lines?: RequestLineInput[];
  attachments?: string[];
  description?: string;
  images?: string[];
  voiceNoteUrl?: string;
  categoryId?: string;
  brand?: string;
  specs?: PartRequestSpecs;
  quantity?: number;
  countryCode: string;
  regionId?: string;
  city?: string;
  source?: "WEB" | "APP";
  /** «أقبل قطعًا مستعملة»: matching used-market sellers are told too. */
  acceptUsed?: boolean;
  /**
   * v11: the catalog item this request is for. The server then takes the
   * title, description, category and catalog photos from the catalog (locked);
   * `images` are the customer's extra photos.
   */
  storeItemId?: string;
  /** v11: the customer's own note on a catalog-linked request. */
  customerNote?: string;
  /** First touch + Meta event ids; filled by apiClient from lib/attribution when omitted. */
  attribution?: Record<string, string | undefined>;
}

/** v11 batch fields on a customer's request (GET /market/requests, /:id). */
export interface BatchFields {
  batchId?: string | null;
  /** How many requests the batch holds (1 for a single request). */
  batchSize?: number | null;
  storeItemId?: string | null;
  customerNote?: string | null;
}

/** One item of POST /market/requests/batch (1..20 items). */
export interface BatchRequestItemInput {
  storeItemId?: string;
  title?: string;
  description?: string;
  customerNote?: string;
  images?: string[];
  /** 1..999 */
  quantity: number;
  condition?: "NEW" | "ANY";
  categoryId?: string;
}

export interface CreateBatchRequestInput {
  countryCode: string;
  regionId?: string;
  city?: string;
  voiceNoteUrl?: string;
  source?: "APP" | "WEB";
  items: BatchRequestItemInput[];
}

export interface CreateBatchRequestResult {
  batchId: string;
  /** The first request's reference. */
  reference: string;
  requests: Array<{ id: string; reference: string; title: string }>;
}

/** GET /market/requests/batches/:batchId — the customer's grouped view. */
export interface RequestBatch {
  batchId: string;
  reference?: string | null;
  createdAt?: string | null;
  requests: Array<
    BatchFields & {
      id: string;
      reference: string;
      title: string;
      status: PartRequestStatus;
      offersCount: number;
      quantity?: number | null;
      images?: string[] | null;
      bestPrice?: string | number | null;
      createdAt?: string;
      country?: { currency: string; currencyDecimals: number } | null;
    }
  >;
}

export interface PartRequestSummary extends PlaceInfo, BatchFields {
  id: string;
  reference: string;
  title: string;
  lineCount?: number;
  images: string[] | null;
  status: PartRequestStatus;
  offersCount: number;
  bestPrice: string | number | null;
  expiresAt: string;
  extendedAt?: string | null;
  repostOfId?: string | null;
  createdAt: string;
}

export interface OfferOption {
  label: string;
  price: number;
}

export interface PartOffer {
  id: string;
  options: OfferOption[];
  minPrice: string | number;
  currency: string;
  isAgent: boolean | null;
  origin: string | null;
  warrantyMonths: number | null;
  deliveryDays: number | null;
  note: string | null;
  validUntil: string;
  status: PartOfferStatus;
  createdAt: string;
  contacted: boolean;
  /** «مونترا» offer (concierge): no trader to contact or rate; the contact is Montra's. */
  montra?: boolean;
  contactedAt?: string | null;
  /** The customer may rate from this time on (a gap after the reveal). */
  rateableAt?: string | null;
  /** Prices changed after the offer was sent: when, and the lowest price before. */
  priceUpdatedAt?: string | null;
  previousMinPrice?: number | null;
  /** Phones/links in the note were hidden until "contact". */
  contactMasked?: boolean;
  lineItems?: OfferLine[] | null;
  /** = minPrice: the sum of priced lines, or lower with the trader's discount. */
  total?: number;
  linesSum?: number | null;
  discount?: number;
  coverage?: LineCoverage;
  attachment?: MarketFileRef | null;
  myReview: { rating: number; comment: string | null; excludedReason?: string | null } | null;
  trader: {
    id: string;
    companyName: string;
    logo: string | null;
    rating: number;
    ratingCount?: number;
    isVerified: boolean;
    /** «تاجر مؤسس» (optional: tolerate older APIs). */
    isFoundingTrader?: boolean;
    countryCode: string;
    city: string | null;
    /** Customers who confirmed buying from this trader («صفقات مؤكدة»). */
    confirmedDeals?: number;
  };
  /** Subscribed trader (profit switch SUBSCRIPTION ranks them first). */
  subscriber?: boolean;
  /** «مميز»: the trader is featured in this request's category (only while the feature is on). */
  featured?: boolean;
  /** I confirmed buying from this trader: my rating carries «صفقة مؤكدة». */
  confirmedDeal?: boolean;
  /** «السعر قريب من متوسط السوق» per priced line (≥ 5 data points). */
  marketHints?: Array<{ line: number; near: true; median: number; count: number }>;
  /**
   * v2 (backend adds in parallel, optional until it ships):
   * proPrice — the trader marked this offer «سعر PRO» (docs/API_V2.md §1);
   * distanceKm — whole km between the request and trader region centres, 0 = same region (§2).
   */
  proPrice?: boolean | null;
  pro?: boolean | null;
  isPro?: boolean | null;
  distanceKm?: number | null;
  /**
   * v2: the trader's contact once I revealed it (GET /market/requests/:id),
   * null before. Present → the contact sheet opens without a new reveal.
   */
  contact?: OfferContact | null;
}

export interface OfferContact {
  phone: string | null;
  whatsapp: string | null;
  whatsappUrl: string | null;
  address: string | null;
  openingHours?: TraderOpeningHours | null;
  /** null: unknown, the open/closed line is hidden. */
  openingStatus?: TraderOpeningStatus | null;
}

export type DealOutcome = "BOUGHT" | "NOT_YET" | "BOUGHT_ELSEWHERE" | "GAVE_UP";

export interface MarketDeal {
  outcome: DealOutcome;
  traderId: string | null;
  amount: number | null;
  currency: string | null;
  /** BOUGHT_ELSEWHERE: who they bought from (free text). */
  sellerName?: string | null;
  answeredAt: string;
}

export interface RequestAlternatives {
  storeAvailable: boolean;
  store: Array<{
    line: number;
    lineName: string;
    item: { id: string; slug: string | null; name: string; nameAr: string | null; image: string | null; price: number; currency: string; inStock: boolean };
    score: number;
  }>;
  used: Array<{
    id: string;
    reference: string;
    title: string;
    image: string | null;
    price: number | null;
    priceMode: "FIXED" | "NEGOTIABLE";
    currency: string;
    currencyDecimals: number;
  }>;
  acceptUsed: boolean;
  usedWantedId: string | null;
  rescueAt: string | null;
}

/** «اتبعت لـ N تاجر، شافه M، وجالك K عرض» (GET /market/requests/:id → reach). */
export interface RequestReach {
  sentTo: number;
  seenBy: number;
  offers: number;
}

/** An offer on a MANAGED request: the trader is «تاجر #N» (no name, logo, phone); the customer talks to them in the chat. */
export interface ManagedOffer {
  id: string;
  managed: true;
  status: PartOfferStatus;
  anonymousNo: number;
  anonymousLabel: string;
  /** A boolean only: whether Montra verified the trader. */
  verified: boolean;
  options: OfferOption[];
  minPrice: string | number;
  currency: string | null;
  origin: string | null;
  warrantyMonths: number | null;
  deliveryDays: number | null;
  note: string | null;
  validUntil: string;
  priceUpdatedAt?: string | null;
  previousMinPrice?: number | null;
  createdAt: string;
  total?: number;
  chatOpen: boolean;
  thread: { id: string; unread: number; lastMessageAt: string | null } | null;
}

export interface PartRequestDetail extends PlaceInfo, BatchFields {
  /** MANAGED requests: offers are anonymous and the chat replaces «تواصل». */
  managed?: boolean;
  chatOpen?: boolean;
  unreadTotal?: number;
  id: string;
  reference: string;
  title: string;
  description: string | null;
  images: string[] | null;
  voiceNoteUrl: string | null;
  brand: string | null;
  specs: PartRequestSpecs | null;
  quantity: number;
  status: PartRequestStatus;
  offersCount: number;
  /** How far the request got (counts only): traders it was sent to, how many looked at it, active offers. */
  reach?: RequestReach;
  expiresAt: string;
  createdAt: string;
  category: { id: string; name: string; nameAr: string | null } | null;
  lines?: RequestLine[];
  lineCount?: number;
  attachments?: MarketFileRef[];
  offers: PartOffer[];
  editedAt?: string | null;
  extendedAt?: string | null;
  canEdit?: boolean;
  canExtend?: boolean;
  canRepost?: boolean;
  /** A draft sent in from a linked system (ERP): only its owner publishes it. */
  canPublish?: boolean;
  /** «هل اشتريت؟»: my answer, whether to show the card, and the «ممّن؟» choices. */
  deal?: MarketDeal | null;
  dealCard?: boolean;
  /** The answers the card may offer: all four after a reveal, else BOUGHT_ELSEWHERE / GAVE_UP / NOT_YET. */
  dealOutcomes?: DealOutcome[];
  revealedTraders?: Array<{ id: string; companyName: string }>;
  acceptUsed?: boolean;
  rescueAt?: string | null;
  /** v2: the deal-ask delay, and when it will be asked (first reveal + delay). */
  dealAskDelayMs?: number | null;
  /** null once the deal question has a final answer (nothing left to ask). */
  dealAskAt?: string | null;
}

export interface UpdatePartRequestInput {
  title?: string;
  description?: string;
  brand?: string;
  quantity?: number;
  city?: string;
  lines?: RequestLineInput[];
  attachments?: string[];
}

/** Trader opening hours as stored (docs/API_V2.md §4): 0 = Sunday … 6 = Saturday. */
export interface TraderOpeningHours {
  days: Array<{ day: number; open: string; close: string }>;
  note?: string | null;
}

/** Computed at reveal time in the trader's time zone. */
export interface TraderOpeningStatus {
  openNow: boolean;
  /** "21:00" when open. */
  closesAt: string | null;
  /** When closed: the next opening. */
  opensAt: { day: number; time: string } | null;
}

export interface TraderContact {
  /** A Montra offer: phone/WhatsApp are Montra's, and there is nobody to rate. */
  montra?: boolean;
  trader: {
    id: string;
    companyName: string;
    logo: string | null;
    rating: number;
    ratingCount?: number;
    isVerified: boolean;
    isFoundingTrader?: boolean;
    address: string | null;
    /** v2 (optional: tolerate older APIs). */
    openingHours?: TraderOpeningHours | null;
    openingStatus?: TraderOpeningStatus | null;
  };
  phone: string | null;
  whatsapp: string | null;
  whatsappUrl: string | null;
  /** The offer text without masking, now that the customer chose to contact. */
  note?: string | null;
  options?: OfferOption[];
  origin?: string | null;
  lineItems?: OfferLine[] | null;
  attachment?: MarketFileRef | null;
  /** v2: how long after the reveal «هل اشتريت؟» is asked. */
  dealAskDelayMs?: number | null;
}

export interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

export interface MyVerification {
  proType: ProType | null;
  companyName: string | null;
  verifiedAt: string | null;
  latest: {
    id: string;
    type: ProType;
    companyName: string | null;
    countryCode: string;
    status: "PENDING" | "APPROVED" | "REJECTED";
    rejectionReason: string | null;
    createdAt: string;
  } | null;
  requiredDocuments: Record<ProType, string[]> | null;
}
