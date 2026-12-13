/** USED-MARKET — shapes of backend/src/used-market (same file in frontend-client and frontend-trader). */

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
export type UsedDealOutcome = 'BOUGHT' | 'NOT_YET' | 'BOUGHT_ELSEWHERE' | 'GAVE_UP';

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
  memberSince: string;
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
  publishedAt: string | null;
  expiresAt: string;
  createdAt: string;
  favoritesCount: number;
  seller: Seller | null;
  documentsCount: number;
  /** Only for the seller, admins and buyers after a reveal. */
  documents: UsedFile[];
  isMine: boolean;
  isFavorite: boolean;
  reveal: { id: string; createdAt: string; rateableAt: string; reviewed: boolean } | null;
  // Seller only:
  viewsCount?: number;
  revealsCount?: number;
  rejectionReason?: string | null;
  hiddenAt?: string | null;
  hiddenReason?: string | null;
  canRenew?: boolean;
  /** Seller («مباع» + buyer confirmation): buyers who said they bought it. */
  confirmedBuyers?: number;
}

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
  /** Paid featuring: price in EGP and days per purchase (0 / absent = not priced). */
  featuredPrice?: number;
  featuredDays?: number;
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
  revealedAt: string;
  rateableAt: string;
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
  createdAt: string;
  rateableAt: string;
  wantedReplyId: string | null;
  listing: { id: string; reference: string; title: string; images: string[]; status: ListingStatus; price: number | null; priceMode: PriceMode; currency: string; currencyDecimals: number } | null;
  seller: Seller | null;
  review: { rating: number; comment: string | null } | null;
  /** «اشتريت الإعلان ده؟» (deal confirmation): my answer and whether to show the card. */
  deal?: { outcome: UsedDealOutcome; amount: number | null; currency: string | null } | null;
  dealCard?: boolean;
}

export interface SellerPage {
  seller: Seller;
  listings: Listing[];
  listingsTotal: number;
  reviews: Array<{ id: string; rating: number; comment: string | null; createdAt: string; author: string | null }>;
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
  expiresAt: string;
  createdAt: string;
  isMine: boolean;
  repliesCount?: number;
  replied?: boolean;
  notifiedCount?: number;
  hiddenReason?: string | null;
  replies?: WantedReply[];
}

export interface WantedReply {
  id: string;
  createdAt: string;
  note: string | null;
  seller: Seller | null;
  listing: { id: string; reference: string; title: string; image: string | null; status: ListingStatus; price: number | null; priceMode: PriceMode; currency: string; currencyDecimals: number; condition: UsedCondition | null } | null;
  isMine: boolean;
  reveal: { id: string; createdAt: string; rateableAt: string; reviewed: boolean } | null;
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

/** «تم البيع» details (all optional): price, and the buyer (a reveal on this listing) or «خارج مونترا». */
export interface SoldDetails {
  soldPrice?: number;
  buyerRevealId?: string;
  soldOutside?: boolean;
}

/** GET /used/me/listings/:id/buyers — someone who revealed my number (first name only). */
export interface ListingBuyer {
  revealId: string;
  name: string | null;
  contactedAt: string;
}
