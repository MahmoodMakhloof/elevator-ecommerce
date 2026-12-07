/**
 * OWNER: agent "USED-MARKET".
 * سوق المستعمل — backend/src/used-market (used-market.controller.ts, dto/used-market.dto.ts), docs/USED_MARKET.md.
 * Exported from @montra/core as `usedApi`.
 *
 * Classifieds like OLX: any signed-in account sells and buys; Montra is not a party. Contact details in listing text are masked
 * until «تواصل» (`contact`), which records the reveal; rating opens 24 h later.
 * Private documents (inspection certificates) are uploaded through
 * POST /market/files and opened with `marketApi.marketFileLink`.
 */
import { http } from './http';
import type { IsoDate } from './types';
import { uploadDocument, type PickedDocument } from '../media/documents';

/** An admin-managed category (GET /used/categories). safetyCritical: listings wait for admin review. */
export interface UsedCategory {
  id: string;
  slug: string;
  nameAr: string;
  nameEn: string;
  icon: string | null;
  safetyCritical: boolean;
}

export const USED_CONDITIONS = ['WORKING_TESTED', 'NEEDS_SERVICE', 'FOR_PARTS', 'NEW_SURPLUS'] as const;
export type UsedCondition = (typeof USED_CONDITIONS)[number];

/** NEGOTIABLE = «قابل للتفاوض»; a price is always required. */
export const PRICE_MODES = ['FIXED', 'NEGOTIABLE'] as const;
export type PriceMode = (typeof PRICE_MODES)[number];

export type ListingStatus = 'PENDING_REVIEW' | 'ACTIVE' | 'RESERVED' | 'SOLD' | 'EXPIRED' | 'REJECTED';
export type SellerKind = 'TRADER' | 'FACTORY' | 'COMPANY' | 'TECHNICIAN' | 'INDIVIDUAL';
/** ALREADY_SOLD = «اتباع خلاص» (listing reports only). */
export type ReportReason = 'SPAM' | 'MISLEADING' | 'ABUSIVE' | 'FRAUD' | 'NO_RESPONSE' | 'PROHIBITED' | 'OTHER' | 'ALREADY_SOLD';

export const MAX_IMAGES = 10;
export const MAX_DOCUMENTS = 3;

export interface UsedFile {
  url: string;
  name: string;
  size: number;
  mime: string;
}

export interface Seller {
  userId: string;
  name: string;
  kind: SellerKind;
  verified: boolean;
  logo: string | null;
  rating: number;
  ratingCount: number;
  muted: boolean;
  memberSince: IsoDate;
}

export interface Named {
  id: string;
  nameAr: string;
  nameEn: string;
}

export interface Listing {
  id: string;
  reference: string;
  title: string;
  description: string | null;
  brand: string | null;
  model: string | null;
  contactMasked: boolean;
  safetyCritical: boolean;
  categoryId: string;
  category: UsedCategory | null;
  year: number | null;
  condition: UsedCondition | null;
  quantity: number;
  priceMode: PriceMode;
  price: number | null;
  currency: string;
  currencyDecimals: number;
  countryCode: string;
  country: { code: string; nameAr: string; nameEn: string } | null;
  regionId: string | null;
  region: Named | null;
  city: string | null;
  images: string[];
  status: ListingStatus;
  featured: boolean;
  publishedAt: IsoDate | null;
  expiresAt: IsoDate;
  createdAt: IsoDate;
  favoritesCount: number;
  seller: Seller | null;
  documentsCount: number;
  /** Only for the seller, admins and buyers after a reveal. */
  documents: UsedFile[];
  isMine: boolean;
  isFavorite: boolean;
  reveal: { id: string; createdAt: IsoDate; rateableAt: IsoDate; reviewed: boolean } | null;
  // Seller only:
  viewsCount?: number;
  revealsCount?: number;
  rejectionReason?: string | null;
  hiddenAt?: IsoDate | null;
  hiddenReason?: string | null;
  canRenew?: boolean;
  /** Seller («مباع» + buyer confirmation): buyers who said they bought it. */
  confirmedBuyers?: number;
}

export type UsedDealOutcome = 'BOUGHT' | 'NOT_YET' | 'BOUGHT_ELSEWHERE' | 'GAVE_UP';

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

export interface Meta {
  categories: UsedCategory[];
  conditions: UsedCondition[];
  priceModes: PriceMode[];
  enabled: boolean;
  listingDays: number;
  safetyPolicy: 'APPROVAL' | 'BLOCK';
  maxActive: number;
  postsPerDay: number;
  featuredEnabled: boolean;
}

export interface BrowseQuery {
  q?: string;
  categoryId?: string;
  brand?: string;
  condition?: UsedCondition;
  minPrice?: number;
  maxPrice?: number;
  countryCode?: string;
  regionId?: string;
  sellerId?: string;
  sort?: 'newest' | 'priceAsc' | 'priceDesc';
  page?: number;
  limit?: number;
}

/** Required: photos, category, title, description, price (+ negotiable), country. The rest is optional. */
export interface ListingInput {
  title: string;
  categoryId: string;
  description: string;
  price: number;
  priceMode?: PriceMode;
  brand?: string | null;
  model?: string | null;
  year?: number | null;
  condition?: UsedCondition | null;
  quantity?: number;
  countryCode: string;
  regionId?: string | null;
  city?: string | null;
  /** POST /upload/image URLs (1–10). */
  images: string[];
  /** POST /market/files URLs (≤ 3, private). */
  documents?: string[];
}

export interface Eligibility {
  enabled: boolean;
  seller: Seller | null;
  verified: boolean;
  liveCount: number;
  cap: number;
  postedToday: number;
  dailyCap: number;
  canList: boolean;
  blockedBy: 'USED_DISABLED' | 'SELLER_MUTED' | 'USED_LISTING_CAP' | 'USED_DAILY_CAP' | null;
  muted: boolean;
  safetyPolicy: 'APPROVAL' | 'BLOCK';
  listingDays: number;
}

export interface Contact {
  revealId: string;
  revealedAt: IsoDate;
  rateableAt: IsoDate;
  seller: Seller;
  phone: string | null;
  whatsapp: string | null;
  whatsappUrl: string | null;
  title?: string;
  description?: string | null;
  note?: string | null;
  documents?: UsedFile[];
}

export interface ContactRow {
  id: string;
  createdAt: IsoDate;
  rateableAt: IsoDate;
  wantedReplyId: string | null;
  listing: { id: string; reference: string; title: string; images: string[]; status: ListingStatus; price: number | null; priceMode: PriceMode; currency: string; currencyDecimals: number } | null;
  seller: Seller | null;
  review: { rating: number; comment: string | null } | null;
  /** «اشتريت الإعلان ده؟»: my answer and whether to show the card. */
  deal?: { outcome: UsedDealOutcome; amount: number | null; currency: string | null } | null;
  dealCard?: boolean;
}

export interface SellerPage {
  seller: Seller;
  listings: Listing[];
  listingsTotal: number;
  reviews: Array<{ id: string; rating: number; comment: string | null; createdAt: IsoDate; author: string | null }>;
}

// ── wanted ────────────────────────────────────────────────────────────────

export type WantedStatus = 'OPEN' | 'CLOSED' | 'EXPIRED';

export interface Wanted {
  id: string;
  reference: string;
  title: string;
  description: string | null;
  categoryId: string | null;
  category: UsedCategory | null;
  brand: string | null;
  maxBudget: number | null;
  currency: string;
  countryCode: string;
  regionId: string | null;
  status: WantedStatus;
  expiresAt: IsoDate;
  createdAt: IsoDate;
  isMine: boolean;
  repliesCount?: number;
  replied?: boolean;
  notifiedCount?: number;
  hiddenReason?: string | null;
  replies?: WantedReply[];
}

export interface WantedReply {
  id: string;
  createdAt: IsoDate;
  note: string | null;
  seller: Seller | null;
  listing: { id: string; reference: string; title: string; image: string | null; status: ListingStatus; price: number | null; priceMode: PriceMode; currency: string; currencyDecimals: number; condition: UsedCondition | null } | null;
  isMine: boolean;
  reveal: { id: string; createdAt: IsoDate; rateableAt: IsoDate; reviewed: boolean } | null;
}

export interface WantedInput {
  title: string;
  description?: string;
  categoryId?: string;
  brand?: string;
  maxBudget?: number | null;
  countryCode: string;
  regionId?: string;
}

// ── calls ─────────────────────────────────────────────────────────────────

export const meta = (signal?: AbortSignal) => http.get<Meta>('/used/meta', undefined, { signal });
export const categories = (signal?: AbortSignal) => http.get<UsedCategory[]>('/used/categories', undefined, { signal, auth: false });
export const browse = (q: BrowseQuery = {}, signal?: AbortSignal) => http.get<Page<Listing>>('/used/listings', { ...q }, { signal });
export const listing = (id: string, signal?: AbortSignal) => http.get<Listing>(`/used/listings/${id}`, undefined, { signal });
/** Store <-> used link: a used listing standing in for an unavailable store product (no seller data). */
export interface UsedAlternative {
  id: string;
  reference: string;
  title: string;
  brand: string | null;
  model: string | null;
  image: string | null;
  price: number | null;
  priceMode: PriceMode;
  currency: string;
  currencyDecimals: number;
  condition: UsedCondition | null;
  safetyCritical: boolean;
  city: string | null;
}
/** The in-stock new store product matching a used listing (customer price). */
export interface NewEquivalent {
  id: string;
  slug: string | null;
  name: string;
  nameAr: string | null;
  brand: string | null;
  image: string | null;
  price: number;
  currency: string;
  inStock: true;
}
/** GET /used/alternatives: items are empty while the product is available. */
export const alternatives = (itemId: string, countryCode?: string | null, signal?: AbortSignal) =>
  http.get<{ itemId: string; unavailable: boolean; items: UsedAlternative[] }>('/used/alternatives', { itemId, ...(countryCode ? { countryCode } : {}) }, { signal, auth: false });
export const newEquivalent = (listingId: string, signal?: AbortSignal) =>
  http.get<{ listingId: string; item: NewEquivalent | null }>(`/used/listings/${listingId}/new-equivalent`, undefined, { signal, auth: false });
export const sellerPage = (userId: string, signal?: AbortSignal) => http.get<SellerPage>(`/used/sellers/${userId}`, undefined, { signal });

export const eligibility = (signal?: AbortSignal) => http.get<Eligibility>('/used/me/eligibility', undefined, { signal });
export const mine = (q: { status?: ListingStatus; page?: number; limit?: number } = {}, signal?: AbortSignal) =>
  http.get<Page<Listing> & { counts: Partial<Record<ListingStatus, number>> }>('/used/me/listings', { ...q }, { signal });
export const favorites = (q: { page?: number; limit?: number } = {}, signal?: AbortSignal) => http.get<Page<Listing>>('/used/me/favorites', { ...q }, { signal });
export const contacts = (q: { page?: number; limit?: number } = {}, signal?: AbortSignal) => http.get<Page<ContactRow>>('/used/me/contacts', { ...q }, { signal });

export const create = (input: ListingInput) => http.post<Listing>('/used/listings', input);
export const update = (id: string, input: Partial<ListingInput>) => http.patch<Listing>(`/used/listings/${id}`, input);
/** «تم البيع» details (all optional): sold price, and the buyer (a contact who revealed my number) or «خارج مونترا». */
export interface SoldDetails {
  soldPrice?: number;
  buyerRevealId?: string;
  soldOutside?: boolean;
}
export const setStatus = (id: string, status: 'ACTIVE' | 'RESERVED' | 'SOLD', sold: SoldDetails = {}) =>
  http.post<Listing>(`/used/listings/${id}/status`, { status, ...(status === 'SOLD' ? sold : {}) });
/** A person who revealed my number on this listing (first name only). */
export interface ListingBuyer {
  revealId: string;
  name: string | null;
  contactedAt: string;
}
/** GET /used/me/listings/:id/buyers — pick the buyer when marking it «مباع» (newest first, ≤ 50). */
export const listingBuyers = (id: string, signal?: AbortSignal) => http.get<{ items: ListingBuyer[] }>(`/used/me/listings/${id}/buyers`, undefined, { signal });
export const renew = (id: string) => http.post<Listing>(`/used/listings/${id}/renew`);
export const remove = (id: string) => http.delete<{ ok: true }>(`/used/listings/${id}`);
export const favorite = (id: string) => http.post<{ favorite: boolean }>(`/used/listings/${id}/favorite`);
export const unfavorite = (id: string) => http.delete<{ favorite: boolean }>(`/used/listings/${id}/favorite`);
export const contact = (id: string) => http.post<Contact>(`/used/listings/${id}/contact`);
export const review = (revealId: string, rating: number, comment?: string) => http.post<{ ok: true; counted: boolean }>(`/used/reveals/${revealId}/review`, { rating, comment });
/** «اشتريت الإعلان ده؟» — the buyer's answer after a reveal (amount optional, listing currency). */
export const answerDeal = (revealId: string, input: { outcome: UsedDealOutcome; amount?: number }) =>
  http.post<{ outcome: UsedDealOutcome }>(`/used/reveals/${revealId}/deal`, input);
export const report = (input: { targetType: 'LISTING' | 'SELLER' | 'WANTED'; reason: ReportReason; note?: string; listingId?: string; sellerUserId?: string; wantedId?: string }) =>
  http.post<{ id: string; status: string }>('/used/reports', input);

/** A private document (inspection certificate…) through the open-market private files (POST /market/files). */
export const uploadFile = (doc: PickedDocument) => uploadDocument<UsedFile>('/market/files', doc);

export const wantedBrowse = (q: { countryCode?: string; categoryId?: string; matching?: boolean; page?: number; limit?: number } = {}, signal?: AbortSignal) =>
  http.get<Page<Wanted>>('/used/wanted', { ...q, matching: q.matching ? '1' : undefined }, { signal });
export const wantedMine = (q: { page?: number; limit?: number } = {}, signal?: AbortSignal) => http.get<Page<Wanted>>('/used/wanted/mine', { ...q }, { signal });
export const wanted = (id: string, signal?: AbortSignal) => http.get<Wanted>(`/used/wanted/${id}`, undefined, { signal });
export const wantedCreate = (input: WantedInput) => http.post<Wanted>('/used/wanted', input);
export const wantedClose = (id: string) => http.post<{ ok: true }>(`/used/wanted/${id}/close`);
export const wantedReply = (id: string, input: { listingId?: string; note?: string }) => http.post<{ id: string }>(`/used/wanted/${id}/replies`, input);
export const wantedContact = (replyId: string) => http.post<Contact>(`/used/wanted/replies/${replyId}/contact`);
