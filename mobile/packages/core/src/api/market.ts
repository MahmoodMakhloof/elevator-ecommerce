/**
 * Open market (السوق المفتوح): customers post part requests, traders answer
 * with offers. Backend: backend/src/open-market/open-market.controller.ts
 * (+ dto/open-market.dto.ts). Customer routes live under /market, trader
 * routes under /trader/market.
 */

import { appAttributionPayload } from '../attribution';
import { http, upload, type UploadFile } from './http';
import { uploadDocument, type PickedDocument } from '../media/documents';
import type { ProType } from './auth';
import type { IsoDate, Money, PageQuery, Paged } from './types';

export type PartRequestStatus = 'OPEN' | 'CLOSED' | 'EXPIRED' | 'CANCELLED';
export type PartOfferStatus = 'ACTIVE' | 'WITHDRAWN' | 'EXPIRED';

/** Where a request came from (read side): the customer's own channels plus the concierge's WHATSAPP / PHONE. */
export type PartRequestSource = 'APP' | 'WEB' | 'WHATSAPP' | 'PHONE';

export interface PartRequestSpecs {
  horsepower?: number;
  speed?: string;
  /** Only authorised-agent (وكيل) goods. */
  agentOnly?: boolean;
  withInstallation?: boolean;
}

export interface PlaceRegion {
  id: string;
  nameAr: string;
  nameEn: string;
}

/** Where a request is delivered, with the currency offers are priced in. */
export interface PlaceInfo {
  countryCode: string;
  city: string | null;
  region: PlaceRegion | null;
  country: { code: string; nameAr: string; nameEn: string; currency: string; currencyDecimals: number };
}

export interface CategoryRef {
  id: string;
  name: string;
  nameAr: string | null;
}

// ------------------------------------------------------------ quote lines

/**
 * A quote request holds 1..30 lines (parts or services). Requests from before
 * lines existed come back as one line built from title/quantity/brand.
 * Backend: backend/src/open-market/market-lines.ts.
 */
export type LineKind = 'PART' | 'SERVICE';

export interface RequestLineInput {
  kind?: LineKind;
  name: string;
  quantity?: number;
  unit?: string;
  brand?: string;
  partNumber?: string;
  notes?: string;
  /** URLs from uploadImage(); at most MAX_LINE_IMAGES. */
  images?: string[];
  categoryId?: string;
}

export interface RequestLine {
  /** 1-based; offers refer to lines by it. */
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

/** A trader's price for one line. */
export interface OfferLine {
  line: number;
  unitPrice: number;
  quantity: number;
  subtotal: number;
  alternative: boolean;
  note: string | null;
  leadTimeDays: number | null;
}

export interface OfferLineInput {
  line: number;
  unitPrice: number;
  alternative?: boolean;
  note?: string;
  leadTimeDays?: number;
}

/** "covers N of M lines". */
export interface LineCoverage {
  priced: number;
  of: number;
  full: boolean;
}

/** A private file (Excel/PDF/Word/CSV/image) attached to a request or an offer. */
export interface MarketFileRef {
  url: string;
  name: string;
  size: number;
  mime: string;
}

export const MAX_REQUEST_LINES = 30;
export const MAX_LINE_IMAGES = 3;
export const MAX_REQUEST_FILES = 5;
export const MAX_OFFER_FILES = 1;
/** Server limit per file (backend market-files.ts MARKET_FILE_MAX_BYTES). */
export const MARKET_FILE_MAX_MB = 10;
/** Accepted extensions (backend MARKET_FILE_TYPES); the server checks the bytes again. */
export const MARKET_FILE_EXTENSIONS = ['pdf', 'xlsx', 'xls', 'csv', 'docx', 'doc', 'jpg', 'jpeg', 'png', 'webp'];
/** MIME filter for the system picker (Android/iOS may still offer other files: we re-check the extension). */
export const MARKET_FILE_PICKER_TYPES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
  'text/csv',
  'text/comma-separated-values',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/msword',
  'image/jpeg',
  'image/png',
  'image/webp',
];

/** True when the picked file's extension is one the market accepts. */
export function isMarketFileName(name: string): boolean {
  const ext = /\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase() ?? '';
  return MARKET_FILE_EXTENSIONS.includes(ext);
}

/** POST /market/files (customers and traders): a private file for a request (≤ 5) or an offer (≤ 1). */
export function uploadMarketFile(doc: PickedDocument): Promise<MarketFileRef> {
  return uploadDocument<MarketFileRef>('/market/files', doc);
}

/** The generated file name at the end of a market file URL. */
export function marketFileName(url: string): string {
  return url.slice(url.lastIndexOf('/') + 1);
}

/**
 * A 5-minute plain link to open a private market file in the browser
 * (WebBrowser.openBrowserAsync): `path` is relative to config.apiUrl.
 */
export function marketFileLink(url: string): Promise<{ path: string; expiresAt: IsoDate; name: string; mime: string }> {
  return http.post(`/market/files/${encodeURIComponent(marketFileName(url))}/link`);
}

// ---------------------------------------------------------------- customer

export interface CreatePartRequestInput {
  /** Optional with `lines`, and (API v2) with images or a voice note: the server stores a neutral title. */
  title?: string;
  /** 1..MAX_REQUEST_LINES parts/services; omit for a single-part request. */
  lines?: RequestLineInput[];
  /** URLs from POST /market/files (web upload). */
  attachments?: string[];
  description?: string;
  /** URLs from uploadImage(); at most MAX_REQUEST_IMAGES. */
  images?: string[];
  /** URL from uploadVoiceNote(). */
  voiceNoteUrl?: string;
  categoryId?: string;
  brand?: string;
  specs?: PartRequestSpecs;
  quantity?: number;
  /** Delivery country, chosen by the customer (not taken from the phone). */
  countryCode: string;
  regionId?: string;
  city?: string;
  /** Customer apps send APP / WEB only; WHATSAPP and PHONE are set by admins (concierge) on the server. */
  source?: 'APP' | 'WEB';
  /** «أقبل قطع مستعملة»: sellers of matching used listings are told too. */
  acceptUsed?: boolean;
  /**
   * v11: the store catalog item this request is for. The server then takes the
   * title, description snapshot, category and catalog photos FROM THE CATALOG
   * (client values for those are ignored); `images` are the customer's extra photos.
   */
  storeItemId?: string;
  /** v11: the customer's own note on a catalog-linked request (size, model, spec). */
  customerNote?: string;
}

/** v11 (POST /market/requests/batch): one line of a batch quote request. */
export interface BatchItemInput {
  /** Catalog-linked line: title, description, category and catalog photos come from the catalog. */
  storeItemId?: string;
  /** Free line: a title and/or images are required (as a single request). */
  title?: string;
  description?: string;
  customerNote?: string;
  /** Uploaded request photos (the customer's extra photos on a catalog-linked line). */
  images?: string[];
  /** 1..MAX_BATCH_QUANTITY. */
  quantity: number;
  /** NEW = new only; ANY = new or used. */
  condition?: 'NEW' | 'ANY';
  categoryId?: string;
}

export interface CreateBatchInput {
  countryCode: string;
  regionId?: string;
  city?: string;
  voiceNoteUrl?: string;
  /** 1..MAX_BATCH_ITEMS. */
  items: BatchItemInput[];
}

export interface BatchCreated {
  batchId: string;
  /** Reference of the first request. */
  reference: string;
  requests: Array<{ id: string; reference: string; title: string }>;
}

/** GET /market/requests/batches/:batchId — the customer's grouped view. */
export interface BatchRequestRow {
  id: string;
  reference: string;
  title: string;
  status: PartRequestStatus;
  offersCount: number;
  quantity?: number;
  images?: string[] | null;
  storeItemId?: string | null;
  customerNote?: string | null;
  bestPrice?: Money | null;
  expiresAt?: IsoDate;
  createdAt?: IsoDate;
}

export interface BatchView {
  batchId: string;
  requests: BatchRequestRow[];
  createdAt?: IsoDate;
  /** Delivery place (as on a request), when the server sends it. */
  country?: PlaceInfo['country'];
  city?: string | null;
}

/** Mirrors the backend batch caps (v11). */
export const MAX_BATCH_ITEMS = 20;
export const MAX_BATCH_QUANTITY = 999;

/** Mirrors backend open-market.util MAX_IMAGES / MAX_OPTIONS. */
export const MAX_REQUEST_IMAGES = 6;
export const MAX_OFFER_OPTIONS = 5;

export interface PartRequestSummary extends PlaceInfo {
  id: string;
  reference: string;
  title: string;
  /** Number of lines (1 for single-part requests). */
  lineCount?: number;
  images: string[] | null;
  status: PartRequestStatus;
  offersCount: number;
  bestPrice: Money | null;
  expiresAt: IsoDate;
  extendedAt?: IsoDate | null;
  repostOfId?: string | null;
  createdAt: IsoDate;
  /** v11: requests sent together share a batch (null for a single request). */
  batchId?: string | null;
  /** v11: how many requests the batch holds. */
  batchSize?: number | null;
  storeItemId?: string | null;
  customerNote?: string | null;
}

export interface OfferOption {
  label: string;
  price: number;
}

export interface OfferTrader {
  id: string;
  companyName: string;
  logo: string | null;
  rating: number;
  /** Ratings counted in `rating` (show "(N)" next to the stars). */
  ratingCount?: number;
  isVerified: boolean;
  /** «تاجر مؤسس» (optional: tolerate older APIs). */
  isFoundingTrader?: boolean;
  countryCode: string;
  city: string | null;
  /** Customers who confirmed buying from this trader («صفقات مؤكدة»). */
  confirmedDeals?: number;
}

/** «السعر ده قريب من متوسط السوق» for one priced line (≥ 5 data points). */
export interface MarketHint {
  line: number;
  near: true;
  median: number;
  count: number;
}

export interface PartOffer {
  id: string;
  options: OfferOption[];
  minPrice: Money;
  currency: string;
  isAgent: boolean | null;
  origin: string | null;
  warrantyMonths: number | null;
  deliveryDays: number | null;
  note: string | null;
  validUntil: IsoDate;
  status: PartOfferStatus;
  createdAt: IsoDate;
  /** The customer already revealed this trader's contact. */
  contacted: boolean;
  /** A «مونترا» offer (concierge): the contact is Montra's, there is no trader to rate or report. */
  montra?: boolean;
  contactedAt?: IsoDate | null;
  /** Rating opens at this time (a gap after the reveal). */
  rateableAt?: IsoDate | null;
  /** The prices changed after the offer was sent: when, and the lowest price before. */
  priceUpdatedAt?: IsoDate | null;
  previousMinPrice?: number | null;
  /** Phones/links typed in the note are hidden until "contact". */
  contactMasked?: boolean;
  /** Per-line prices (multi-line requests); null for an options offer. Notes masked until contact. */
  lineItems?: OfferLine[] | null;
  /** The offer total (= minPrice): sum of priced lines, or lower with a bundle discount. */
  total?: number;
  linesSum?: number | null;
  discount?: number;
  coverage?: LineCoverage;
  /** Optional file from the trader (name masked until contact). */
  attachment?: MarketFileRef | null;
  myReview: { rating: number; comment: string | null; excludedReason?: string | null } | null;
  trader: OfferTrader;
  /** Subscribed trader (profit switch SUBSCRIPTION ranks them first). */
  subscriber?: boolean;
  /** «مميز»: the trader is featured in this request's category (only while the feature is on). */
  featured?: boolean;
  /** I confirmed buying from this trader: my rating carries «صفقة مؤكدة». */
  confirmedDeal?: boolean;
  marketHints?: MarketHint[];
  /**
   * V2 (API_V2 §1): the trader marked this offer as a PRO price for a verified
   * technician/company → «سعر PRO» tag. Hidden when absent/false.
   */
  proPrice?: boolean;
  /** V2 (API_V2 §2): whole km between the request's and the trader's region centres; null = hide. */
  distanceKm?: number | null;
  /**
   * V2: the trader's contact, already revealed by this customer (null / absent otherwise or on an
   * older API). When present, screens show it directly and do not POST …/contact again.
   */
  contact?: OfferContact | null;
}

/** GET /market/requests/:id offers[].contact (after a reveal). */
export interface OfferContact {
  phone: string | null;
  whatsapp: string | null;
  whatsappUrl: string | null;
  address: string | null;
  openingHours?: TraderOpeningHours | null;
  /** Null when the trader set no hours: hide the open/closed line. */
  openingStatus?: TraderOpeningStatus | null;
}

export type DealOutcome = 'BOUGHT' | 'NOT_YET' | 'BOUGHT_ELSEWHERE' | 'GAVE_UP';

export interface MarketDeal {
  outcome: DealOutcome;
  traderId: string | null;
  offerId?: string | null;
  amount: number | null;
  currency: string | null;
  /** BOUGHT_ELSEWHERE: who they bought from (free text, optional). */
  sellerName?: string | null;
  answeredAt: IsoDate;
}

/** Answers allowed when no trader contact was revealed on the request (backend market-deals.NO_REVEAL_OUTCOMES). */
export const NO_REVEAL_DEAL_OUTCOMES: readonly DealOutcome[] = ['BOUGHT_ELSEWHERE', 'GAVE_UP', 'NOT_YET'];

/** Counts only: traders it was sent to, how many opened it, active offers (GET /market/requests/:id → reach). */
export interface RequestReach {
  sentTo: number;
  seenBy: number;
  offers: number;
}

/** An offer on a MANAGED request: «تاجر #N», no name, logo or phone; the customer talks to them in the chat. */
export interface ManagedOffer {
  id: string;
  managed: true;
  status: PartOfferStatus;
  anonymousNo: number;
  anonymousLabel: string;
  /** A boolean only: whether Montra verified the trader. */
  verified: boolean;
  minPrice: Money;
  currency: string | null;
  origin: string | null;
  warrantyMonths: number | null;
  deliveryDays: number | null;
  note: string | null;
  validUntil: string;
  chatOpen: boolean;
  thread: { id: string; unread: number; lastMessageAt: string | null } | null;
}

export interface PartRequestDetail extends PlaceInfo {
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
  reach?: RequestReach;
  expiresAt: IsoDate;
  createdAt: IsoDate;
  category: CategoryRef | null;
  lines?: RequestLine[];
  lineCount?: number;
  attachments?: MarketFileRef[];
  /** Active first, cheapest total first. */
  offers: PartOffer[];
  editedAt?: IsoDate | null;
  extendedAt?: IsoDate | null;
  /** Open and no offer yet. */
  canEdit?: boolean;
  /** Once: open, or expired in the last 7 days. */
  canExtend?: boolean;
  /** Expired, closed or cancelled. */
  canRepost?: boolean;
  /** «اشتريت؟ من مين؟ بكام تقريبًا؟»: my answer, and whether to show the card. */
  deal?: MarketDeal | null;
  dealCard?: boolean;
  /** The answers the deal card offers: all four after a reveal, else BOUGHT_ELSEWHERE / GAVE_UP / NOT_YET. */
  dealOutcomes?: DealOutcome[];
  /** Traders whose contact I revealed (the «من مين؟» choices). */
  revealedTraders?: Array<{ id: string; companyName: string }>;
  acceptUsed?: boolean;
  /** Set when the no-response rescue ran (show the alternatives prominently). */
  rescueAt?: IsoDate | null;
  /** V2 (API_V2 §4): first contact reveal + delay; the app opens the deal sheet once it has passed. */
  dealAskAt?: IsoDate | null;
  /** V2: delay between the first contact and «هل اشتريت؟» (build the sentence from it). */
  dealAskDelayMs?: number | null;
  /** v11 batch + catalog link (see PartRequestSummary). */
  batchId?: string | null;
  batchSize?: number | null;
  storeItemId?: string | null;
  customerNote?: string | null;
}

export interface StoreMatch {
  line: number;
  lineName: string;
  item: { id: string; slug: string | null; name: string; nameAr: string | null; image: string | null; price: number; currency: string; inStock: boolean };
  score: number;
}

export interface UsedMatch {
  id: string;
  reference: string;
  title: string;
  brand: string | null;
  model: string | null;
  image: string | null;
  price: number | null;
  priceMode: 'FIXED' | 'NEGOTIABLE';
  currency: string;
  currencyDecimals: number;
  condition: string | null;
  city: string | null;
  score: number;
}

export interface RequestAlternatives {
  storeAvailable: boolean;
  store: StoreMatch[];
  used: UsedMatch[];
  acceptUsed: boolean;
  usedWantedId: string | null;
  rescueAt: IsoDate | null;
}

/** Details editable before the first offer (category/country: repost instead). */
export interface UpdatePartRequestInput {
  title?: string;
  description?: string;
  images?: string[];
  voiceNoteUrl?: string;
  brand?: string;
  specs?: PartRequestSpecs;
  quantity?: number;
  city?: string;
  lines?: RequestLineInput[];
  attachments?: string[];
}

export interface TraderOpeningHours {
  days: Array<{ day: number; open: string; close: string }>;
  note?: string | null;
}

export interface TraderOpeningStatus {
  openNow: boolean;
  /** «HH:MM» when open. */
  closesAt: string | null;
  /** When closed: next opening. */
  opensAt: { day: number; time: string } | null;
}

export interface TraderContact {
  /** A Montra offer: phone/WhatsApp are Montra's, nobody to rate. */
  montra?: boolean;
  trader: {
    id: string;
    companyName: string;
    logo: string | null;
    rating: number;
    isVerified: boolean;
    countryCode?: string;
    address: string | null;
    /** V2 (API_V2 §4): weekly hours as set by the trader (0 = Sunday … 6 = Saturday). */
    openingHours?: TraderOpeningHours | null;
    /** V2: computed in the trader's time zone at the reveal; null without hours. */
    openingStatus?: TraderOpeningStatus | null;
  };
  /** V2: delay before «هل اشتريت؟» (ms). */
  dealAskDelayMs?: number | null;
  /** E.164 — the customer may call across borders. */
  phone: string | null;
  whatsapp: string | null;
  /** Ready-made wa.me link; open with Linking.openURL. */
  whatsappUrl: string | null;
  /** The offer text unmasked, now that the customer chose to contact. */
  note?: string | null;
  options?: OfferOption[];
  origin?: string | null;
  lineItems?: OfferLine[] | null;
  attachment?: MarketFileRef | null;
}

export async function createRequest(input: CreatePartRequestInput): Promise<PartRequestDetail & { tradersNotified: number }> {
  const attribution = await appAttributionPayload();
  return http.post('/market/requests', { source: 'APP', ...(attribution ? { attribution } : {}), ...input });
}

export function listMyRequests(q: PageQuery = {}): Promise<Paged<PartRequestSummary>> {
  return http.get('/market/requests', { page: q.page, limit: q.limit });
}

/** v11: several parts in one go («طلب عرض سعر» from the cart); the daily limit counts it once. */
export function createBatch(input: CreateBatchInput): Promise<BatchCreated> {
  return http.post('/market/requests/batch', { source: 'APP', ...input });
}

/** v11: the customer's grouped view of one batch. */
export function getMyBatch(batchId: string, signal?: AbortSignal): Promise<BatchView> {
  return http.get(`/market/requests/batches/${encodeURIComponent(batchId)}`, undefined, { signal });
}

export function getMyRequest(id: string): Promise<PartRequestDetail> {
  return http.get(`/market/requests/${id}`);
}

/** Edit details (only before the first offer). */
export function updateRequest(id: string, input: UpdatePartRequestInput): Promise<PartRequestDetail> {
  return http.patch(`/market/requests/${id}`, input);
}

/** One more period, once (open, or expired in the last 7 days). */
export function extendRequest(id: string): Promise<{ id: string; status: 'OPEN'; expiresAt: IsoDate }> {
  return http.post(`/market/requests/${id}/extend`);
}

/** Posts an ended request again as a new one. */
export function repostRequest(id: string): Promise<PartRequestDetail & { tradersNotified: number }> {
  return http.post(`/market/requests/${id}/repost`);
}

/** "I found what I need": stop accepting offers. */
export function closeRequest(id: string): Promise<{ id: string; status: PartRequestStatus }> {
  return http.post(`/market/requests/${id}/close`);
}

export function cancelRequest(id: string): Promise<{ id: string; status: PartRequestStatus }> {
  return http.post(`/market/requests/${id}/cancel`);
}

/** Reveals the trader's phone/WhatsApp and records the contact (enables rating). */
export function revealContact(offerId: string): Promise<TraderContact> {
  return http.post(`/market/offers/${offerId}/contact`);
}

/** 403 RATING_TOO_SOON before `rateableAt`; `counted` is false for very new accounts. */
/** POST /market/requests/:id/deal — BOUGHT needs one of `revealedTraders` (auto when only one). */
export function answerDeal(
  requestId: string,
  input: { outcome: DealOutcome; traderId?: string; amount?: number; sellerName?: string },
): Promise<MarketDeal> {
  return http.post(`/market/requests/${requestId}/deal`, input);
}

/** Store items (price + «اشتري الآن») and used listings matching my request. */
export function requestAlternatives(requestId: string): Promise<RequestAlternatives> {
  return http.get(`/market/requests/${requestId}/alternatives`);
}

export function rateOffer(offerId: string, input: { rating: number; comment?: string }): Promise<{ rated: true; counted?: boolean }> {
  return http.post(`/market/offers/${offerId}/review`, input);
}

// ------------------------------------------------------------------ trader

export interface Requester {
  proType: ProType | null;
  companyName: string | null;
  requestsCount: number;
}

export interface MyOffer {
  id: string;
  options?: OfferOption[];
  minPrice: Money;
  currency: string;
  status: PartOfferStatus;
  isAgent?: boolean | null;
  origin?: string | null;
  warrantyMonths?: number | null;
  deliveryDays?: number | null;
  note?: string | null;
  validUntil?: IsoDate;
  createdAt?: IsoDate;
  priceUpdatedAt?: IsoDate | null;
  previousMinPrice?: number | null;
  /** The customer opened this offer's contact (inbox). */
  contacted?: boolean;
  lineItems?: OfferLine[] | null;
  total?: number;
  linesSum?: number | null;
  discount?: number;
  coverage?: LineCoverage;
  attachment?: MarketFileRef | null;
  /** History: the customer confirmed buying from me (CONFIRMED) or from someone else / gave up (LOST). */
  deal?: { status: 'CONFIRMED'; amount: number | null; currency: string | null } | { status: 'LOST' } | null;
  dealConfirmed?: boolean;
  /** My own «هل تمت الصفقة؟» answer (POST /trader/market/offers/:offerId/deal), list and detail; null until answered. */
  dealReport?: { outcome: 'SOLD' | 'NOT_SOLD'; amount: number | null; currency: string | null; reportedAt: IsoDate } | null;
  /** v2 (optional until the backend ships it): this offer is a «سعر PRO» for a verified technician/company. */
  proPrice?: boolean | null;
}

export interface InboxItem extends PlaceInfo {
  id: string;
  reference: string;
  title: string;
  lineCount?: number;
  images: string[] | null;
  brand: string | null;
  quantity: number;
  offersCount: number;
  expiresAt: IsoDate;
  createdAt: IsoDate;
  seen: boolean;
  /** EXPIRED also when still OPEN past its expiry. */
  status?: PartRequestStatus;
  declined?: boolean;
  requester: Requester;
  myOffer: MyOffer | null;
  /** v11: part of a batch («ضمن طلب من N قطع»). */
  batchId?: string | null;
  batchSize?: number | null;
  /** v11: only the sibling requests THIS trader also received. */
  batchSiblings?: BatchSibling[];
}

/** v11: a sibling request of the same batch that this trader also received. */
export interface BatchSibling {
  id: string;
  reference: string;
  title: string;
  quantity: number;
}

/** v11: the catalog item a request came from (the trader's catalog card). */
export interface CatalogItemRef {
  id: string;
  name: string;
  image: string | null;
}

export interface TraderMarketRequest extends PlaceInfo {
  /** MANAGED market: the customer is anonymous and you talk in the chat. */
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
  specs: PartRequestSpecs | null;
  quantity: number;
  status: PartRequestStatus;
  offersCount: number;
  expiresAt: IsoDate;
  createdAt: IsoDate;
  category: CategoryRef | null;
  /** Lines with contact details masked. */
  lines?: RequestLine[];
  lineCount?: number;
  /** The customer's files (names masked). */
  attachments?: MarketFileRef[];
  requester: Requester;
  myOffer: MyOffer | null;
  /** v2 (optional): the backend accepts a per-offer PRO flag for this request (verified requester). */
  proPriceAllowed?: boolean;
  /** v11 batch: see InboxItem. */
  batchId?: string | null;
  batchSize?: number | null;
  batchSiblings?: BatchSibling[];
  /** v11 catalog link: the customer asked for this catalog item (identity locked). */
  storeItemId?: string | null;
  catalogItem?: CatalogItemRef | null;
  /** v11: the customer's own note on a catalog-linked request. */
  customerNote?: string | null;
}

export interface SubmitOfferInput {
  /**
   * @deprecated Legacy several-prices-per-part. New UIs price by `lines` (a
   * single-line request is one line); the backend still accepts it for old app versions.
   */
  options?: Array<{ label?: string; price: number }>;
  /** Per-line prices for any subset of the lines (multi-line requests need these). */
  lines?: OfferLineInput[];
  /** Defaults to the sum of the priced lines; may be lower (discount), never higher. */
  total?: number;
  /** At most one URL from POST /market/files. */
  attachments?: string[];
  isAgent?: boolean;
  origin?: string;
  warrantyMonths?: number;
  deliveryDays?: number;
  note?: string;
  /** Defaults to 24 hours server-side; at most 7 days. */
  validUntil?: IsoDate;
  /** v2: mark the offer as a «سعر PRO»; send only when the request has `proPriceAllowed`. */
  proPrice?: boolean;
}

export interface TraderCategory extends CategoryRef {
  parentId: string | null;
}

export interface ServedCountries {
  /** The trader's own country (always served). */
  home: string | null;
  exportsTo: string[];
}

/** new/offered: open requests; closed: ended; history: every request I offered on. */
export type InboxTab = 'new' | 'offered' | 'closed' | 'history';

export interface TraderMarketStats {
  requestsReceived: number;
  requestsReceived30d: number;
  offersSent: number;
  offersSent30d: number;
  declined: number;
  contacted: number;
  /** % of received requests answered with an offer. */
  responseRate: number | null;
  /** % of my offers whose contact was revealed. */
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
  /** YYYY-MM in my country's time zone. */
  month: string;
  period: 'current' | 'previous';
  from: string;
  to: string;
  timezone: string;
  received: number;
  seen: number;
  replied: number;
  declined: number;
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

export type MarketPhase = 'OPEN' | 'QUOTA' | 'SUBSCRIPTION';

/** GET /trader/market/plan — the profit switch as the trader sees it. */
export interface TraderMarketPlan {
  phase: MarketPhase;
  /** «تاجر مؤسس» (optional: tolerate older APIs). */
  isFoundingTrader?: boolean;
  usage: {
    phase: MarketPhase;
    /** Show the meter («استخدمت ٧ من ٢٠ عرض هذا الشهر») only when true (phase ≠ OPEN). */
    show: boolean;
    tier: 'FREE' | 'SUBSCRIBED' | 'EXEMPT';
    limited: boolean;
    used: number;
    limit: number | null;
    remaining: number | null;
    resetsAt: IsoDate | null;
    subscribedUntil: IsoDate | null;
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
    method: 'WALLET' | 'BANK_TRANSFER';
    status: 'PENDING' | 'RECEIPT_SUBMITTED' | 'ACTIVE' | 'REJECTED' | 'CANCELLED';
    referenceCode: string;
    proofImageUrl: string | null;
    startsAt: IsoDate | null;
    endsAt: IsoDate | null;
    rejectionReason: string | null;
    createdAt: IsoDate;
  }>;
}

export function traderPlan(): Promise<TraderMarketPlan> {
  return http.get('/trader/market/plan');
}

export function subscribeMarket(input: { months: number; method: 'WALLET' | 'BANK_TRANSFER' }): Promise<{ subscription: NonNullable<TraderMarketPlan['history']>[number]; bankDetails?: Record<string, string | null> | null }> {
  return http.post('/trader/market/subscription', input);
}

/** POST /upload/receipt (private): the bank-transfer receipt photo. */
export function uploadReceipt(file: UploadFile): Promise<{ url: string }> {
  return upload('/upload/receipt', file);
}

/** Attach the bank-transfer receipt (upload it with uploadReceipt first). */
export function submitMarketReceipt(subscriptionId: string, proofImageUrl: string): Promise<NonNullable<TraderMarketPlan['history']>[number]> {
  return http.post(`/trader/market/subscription/${subscriptionId}/receipt`, { proofImageUrl });
}

export function cancelMarketSubscription(subscriptionId: string): Promise<NonNullable<TraderMarketPlan['history']>[number]> {
  return http.post(`/trader/market/subscription/${subscriptionId}/cancel`);
}

/** GET /trader/market/featured («ظهور مميز», growth item 8). `enabled: false`: the feature is off — hide every entry to it. */
export type TraderFeaturedPlan =
  | { enabled: false }
  | {
      enabled: true;
      currency: string | null;
      currencyDecimals: number;
      categories: Array<{ id: string; name: string; nameAr: string | null; monthlyPrice: number | null; available: boolean; featuredUntil: IsoDate | null }>;
      /** Owner only (absent for a team member). */
      methods?: { wallet: boolean; bankTransfer: boolean };
      walletBalance?: number;
      walletCurrency?: string;
      bankDetails?: Record<string, string | null> | null;
      history?: TraderFeaturedPlacement[];
    };

export interface TraderFeaturedPlacement {
  id: string;
  categoryId: string;
  months: number;
  amount: number;
  currency: string;
  method: 'ADMIN' | 'WALLET' | 'BANK_TRANSFER';
  status: 'PENDING' | 'RECEIPT_SUBMITTED' | 'ACTIVE' | 'REJECTED' | 'CANCELLED';
  referenceCode: string;
  startsAt: IsoDate | null;
  endsAt: IsoDate | null;
  rejectionReason: string | null;
  createdAt: IsoDate;
  live: boolean;
}

export function traderFeatured(): Promise<TraderFeaturedPlan> {
  return http.get('/trader/market/featured');
}

export function buyFeatured(input: { categoryId: string; months: number; method: 'WALLET' | 'BANK_TRANSFER' }): Promise<{ placement: TraderFeaturedPlacement; bankDetails?: Record<string, string | null> | null }> {
  return http.post('/trader/market/featured', input);
}

export function submitFeaturedReceipt(id: string, proofImageUrl: string): Promise<TraderFeaturedPlacement> {
  return http.post(`/trader/market/featured/${id}/receipt`, { proofImageUrl });
}

export function cancelFeatured(id: string): Promise<TraderFeaturedPlacement> {
  return http.post(`/trader/market/featured/${id}/cancel`);
}

export function traderStats(): Promise<TraderMarketStats> {
  return http.get('/trader/market/stats');
}

/** The monthly performance report (growth item 6): this month or last month. */
export async function traderMonthReport(period: 'current' | 'previous'): Promise<TraderMonthReport | null> {
  const data = await http.get<TraderMarketStats>('/trader/market/stats', { period });
  return data?.month ?? null;
}

/** Receive the monthly summary message (WhatsApp / email / in-app) or not. */
export function setMonthlyReport(enabled: boolean): Promise<{ monthlyReportOptOut: boolean }> {
  return http.put('/trader/market/monthly-report', { enabled });
}

/** v2 (optional until the backend ships it): per-tab totals for the tab labels. */
export type TraderInboxPage = Paged<InboxItem> & { counts?: Partial<Record<InboxTab, number>> };

export function traderInbox(q: PageQuery & { tab?: InboxTab } = {}): Promise<TraderInboxPage> {
  return http.get('/trader/market/requests', { tab: q.tab, page: q.page, limit: q.limit });
}

/** Also marks the request as seen. */
export function traderGetRequest(id: string): Promise<TraderMarketRequest> {
  return http.get(`/trader/market/requests/${id}`);
}

/**
 * App link `/r/<token>` (the signed reply link the market sends): which of MY requests the token
 * points at. 404 LINK_INVALID when it is not mine / malformed, 410 LINK_EXPIRED when it ran out.
 */
export function traderResolveReplyLink(token: string): Promise<{ requestId: string }> {
  return http.get(`/trader/market/reply-link/${encodeURIComponent(token)}`);
}

/** Creates or updates my offer. */
export function submitOffer(requestId: string, input: SubmitOfferInput): Promise<MyOffer> {
  return http.put(`/trader/market/requests/${requestId}/offer`, input);
}

export function withdrawOffer(requestId: string): Promise<{ withdrawn: true }> {
  return http.delete(`/trader/market/requests/${requestId}/offer`);
}

export type DeclineReason = 'OUT_OF_STOCK' | 'NOT_MY_CATEGORY' | 'PRICE_UNKNOWN' | 'OTHER';
export const DECLINE_REASONS: readonly DeclineReason[] = ['OUT_OF_STOCK', 'NOT_MY_CATEGORY', 'PRICE_UNKNOWN', 'OTHER'];

/** "Not available": hides it and stops reminders. Reason + note optional (supply analytics). */
export function declineRequest(
  requestId: string,
  input: { reason?: DeclineReason; note?: string } = {},
): Promise<{ declined: true; reason?: DeclineReason | null }> {
  return http.post(`/trader/market/requests/${requestId}/decline`, input);
}

export type TraderDealOutcome = 'SOLD' | 'NOT_SOLD';

export interface TraderDealReport {
  offerId: string;
  outcome: TraderDealOutcome;
  amount: number | null;
  currency: string | null;
}

/**
 * «هل تمت الصفقة؟» from the trader: allowed 48 h after a customer revealed this offer's contact
 * (400 DEAL_REPORT_TOO_SOON before, with `retryAt`). Re-answering overwrites.
 */
export function reportTraderDeal(offerId: string, input: { outcome: TraderDealOutcome; amount?: number }): Promise<TraderDealReport> {
  return http.post(`/trader/market/offers/${offerId}/deal`, input);
}

export function getTraderCategories(): Promise<TraderCategory[]> {
  return http.get('/trader/market/categories');
}

export function setTraderCategories(categoryIds: string[]): Promise<TraderCategory[]> {
  return http.put('/trader/market/categories', { categoryIds });
}

export function getServedCountries(): Promise<ServedCountries> {
  return http.get('/trader/market/countries');
}

export function setServedCountries(countryCodes: string[]): Promise<ServedCountries> {
  return http.put('/trader/market/countries', { countryCodes });
}

// ------------------------------------------------------------ categories

/** A catalog category: `name` is the default (English) name, `nameAr` the Arabic one (no `nameEn`). */
export interface MarketCategory {
  id: string;
  name: string;
  nameAr: string | null;
  image?: string | null;
  parentId: string | null;
  children?: MarketCategory[];
}

let categoriesCache: Promise<MarketCategory[]> | null = null;

/**
 * Active parent categories with their active children (public).
 * backend/src/categories/categories.controller.ts GET /categories.
 * Cached for the app session (categories change rarely and forms open often);
 * a failed load is not cached, so the next call retries.
 */
export function categories(): Promise<MarketCategory[]> {
  if (!categoriesCache) {
    const pending = http
      .get<MarketCategory[]>('/categories', undefined, { auth: false })
      .then((list) => (Array.isArray(list) ? list : []));
    categoriesCache = pending;
    pending.catch(() => {
      if (categoriesCache === pending) categoriesCache = null;
    });
  }
  return categoriesCache;
}
