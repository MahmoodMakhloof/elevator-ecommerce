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
export type PartRequestStatus = "OPEN" | "CLOSED" | "EXPIRED" | "CANCELLED";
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

export interface CreatePartRequestInput {
  title: string;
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
}

export interface PartRequestSummary extends PlaceInfo {
  id: string;
  reference: string;
  title: string;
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
  contactedAt?: string | null;
  /** The customer may rate from this time on (a gap after the reveal). */
  rateableAt?: string | null;
  /** Prices changed after the offer was sent: when, and the lowest price before. */
  priceUpdatedAt?: string | null;
  previousMinPrice?: number | null;
  /** Phones/links in the note were hidden until "contact". */
  contactMasked?: boolean;
  myReview: { rating: number; comment: string | null; excludedReason?: string | null } | null;
  trader: {
    id: string;
    companyName: string;
    logo: string | null;
    rating: number;
    ratingCount?: number;
    isVerified: boolean;
    countryCode: string;
    city: string | null;
  };
}

export interface PartRequestDetail extends PlaceInfo {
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
  expiresAt: string;
  createdAt: string;
  category: { id: string; name: string; nameAr: string | null } | null;
  offers: PartOffer[];
  editedAt?: string | null;
  extendedAt?: string | null;
  canEdit?: boolean;
  canExtend?: boolean;
  canRepost?: boolean;
}

export interface UpdatePartRequestInput {
  title?: string;
  description?: string;
  brand?: string;
  quantity?: number;
  city?: string;
}

export interface TraderContact {
  trader: { id: string; companyName: string; logo: string | null; rating: number; ratingCount?: number; isVerified: boolean; address: string | null };
  phone: string | null;
  whatsapp: string | null;
  whatsappUrl: string | null;
  /** The offer text without masking, now that the customer chose to contact. */
  note?: string | null;
  options?: OfferOption[];
  origin?: string | null;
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
