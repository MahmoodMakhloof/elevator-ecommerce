/** Tenders (مناقصات) — API shapes (backend/src/tenders, docs/TENDERS.md). Same file as frontend-client/lib/tenders/types.ts. */

/** A service category slug (GET /service-categories) or the tender-only SUPPLY / OTHER (lib/tenders/services.tsx). */
export type TenderService = string;

export type TenderStatus = "DRAFT" | "PENDING_PAYMENT" | "OPEN" | "CLOSED" | "AWARDED" | "CANCELLED" | "EXPIRED_NO_BIDS";
export type PayMethod = "WALLET" | "BANK_TRANSFER";

export interface TenderFile {
  id?: string;
  url: string;
  name: string;
  size: number;
  mime: string;
}

export interface TenderItemInput {
  itemId?: string;
  name: string;
  specs?: string;
  quantity: number;
  unit?: string;
}

export interface CreateTenderInput {
  title: string;
  description?: string;
  services: TenderService[];
  countryCode: string;
  regionId?: string;
  deadline: string;
  siteVisitNote?: string;
  attachments?: TenderFile[];
  items?: TenderItemInput[];
  sourceProjectId?: string;
}

export interface TenderPayment {
  id: string;
  purpose: "CREATION" | "ENTRY";
  method: "WALLET" | "BANK_TRANSFER" | "FREE";
  amount: number;
  currency: string;
  status: "PENDING" | "RECEIPT_SUBMITTED" | "CONFIRMED" | "REJECTED" | "CANCELLED" | "REFUNDED" | "REFUND_DUE";
  referenceCode: string;
  hasReceipt: boolean;
  rejectionReason: string | null;
  createdAt: string;
  refundedAt: string | null;
}

export interface BankDetails {
  bankName: string;
  accountName: string;
  accountNumber: string;
  iban: string;
  instapay: string;
  instapayLink: string;
  notes: string;
}

export interface NamedRegion {
  id: string;
  nameAr: string;
  nameEn: string;
}

/** Owner-provided scale and the customer's seriousness (COMPLETE-SERVICES; see docs/TENDERS.md). */
export type BuildingType = "RESIDENTIAL" | "COMMERCIAL" | "ADMINISTRATIVE" | "HOSPITAL" | "HOTEL" | "MALL" | "INDUSTRIAL" | "GOVERNMENT" | "OTHER";
export type ValueBand = "UNDER_100K" | "100K_500K" | "500K_2M" | "2M_10M" | "OVER_10M";
export interface TenderScale {
  buildingType: BuildingType | null;
  floors: number | null;
  elevatorsCount: number | null;
  valueBand: ValueBand | null;
}
export interface CustomerRecord {
  published: number;
  awarded: number;
  cancelled: number;
  notAwarded: number;
  awardRate: number | null;
  reliability: { count: number; average: number | null };
  memberSince: string | null;
}
export type TenderProgress = "ON_TRACK" | "DELAYED" | "STOPPED";

export interface TenderTeaser {
  id: string;
  reference: string;
  title: string;
  services: TenderService[];
  countryCode: string;
  regionId: string | null;
  region?: NamedRegion | null;
  deadline: string;
  createdAt: string;
  status: TenderStatus;
  linesCount: number;
  filesCount: number;
  entryFee: number;
  currency: string;
  currencyDecimals: number;
  scale?: TenderScale;
  companiesJoined?: number;
  customer?: CustomerRecord | null;
}

export interface MyTenderRow extends TenderTeaser {
  participantsCount: number;
  bidsCount: number;
  awardedAt: string | null;
  hidden: boolean;
}

export interface BidderCard {
  kind: "COMPANY" | "TRADER";
  name: string;
  logo: string | null;
  rating: number;
  ratingCount: number;
  verified: boolean;
  providerId?: string;
  traderId?: string;
  slug?: string;
  yearsExperience?: number | null;
}

export interface BidView {
  id: string;
  status: "SUBMITTED" | "WITHDRAWN";
  totalAmount: number;
  breakdown: Array<{ service: TenderService; amount: number; note?: string }>;
  lines: Array<{ tenderItemId: string; unitPrice: number }>;
  executionDays: number | null;
  warranty: string | null;
  paymentTerms: string | null;
  notes: string | null;
  submittedAt: string;
  updatedAt: string;
  files: TenderFile[];
}

export interface OwnerBid extends BidView {
  isWinner: boolean;
  bidder: BidderCard | null;
}

export interface Contact {
  name: string;
  phone: string | null;
  whatsapp: string | null;
  whatsappUrl: string | null;
}

export interface TenderItemView {
  id: string;
  itemId?: string | null;
  name: string;
  specs: string | null;
  quantity: number;
  unit: string | null;
}

export interface OwnerTender {
  id: string;
  reference: string;
  status: TenderStatus;
  title: string;
  description: string | null;
  services: TenderService[];
  countryCode: string;
  region: NamedRegion | null;
  currency: string;
  currencyDecimals: number;
  deadline: string;
  siteVisitNote: string | null;
  creationFee: number;
  entryFee: number;
  createdAt: string;
  publishedAt: string | null;
  closedAt: string | null;
  closedEarly: boolean;
  awardedAt: string | null;
  cancelledAt: string | null;
  cancelledBy: string | null;
  cancelReason: string | null;
  expiredAt: string | null;
  hidden: boolean;
  hideReason: string | null;
  items: TenderItemView[];
  files: TenderFile[];
  participantsCount: number;
  bidsCount: number;
  bidsRevealed: boolean;
  bids: OwnerBid[] | null;
  awardedBidId: string | null;
  winnerContact: Contact | null;
  payments: TenderPayment[];
  review: { rating: number; comment: string | null; createdAt: string; counted: boolean } | null;
  canEdit: boolean;
  canPay: boolean;
  canCloseEarly: boolean;
  canCancel: boolean;
  canAward: boolean;
  canRate: boolean;
  rateableAt: string | null;
  cancelPolicy: { refundCreation: boolean; refundEntries: "ALL" | "NONE" | "WITHOUT_BID" } | null;
}

export interface Fees {
  enabled: boolean;
  countryCode: string;
  currency: string | null;
  currencyDecimals: number;
  creationFee: number | null;
  entryFee: number | null;
  minDurationHours: number;
  maxDurationDays: number;
}

export interface PayResult {
  published?: boolean;
  joined?: boolean;
  payment: TenderPayment | null;
  bankDetails: BankDetails | null;
}

export interface Eligibility {
  company: boolean;
  trader: boolean;
  supplyOnly: boolean;
  /** A cabin factory: sees only cabin design requests for quotes (free to join). */
  factory?: boolean;
  eligible: boolean;
  countryCode: string | null;
}

export type BidderTender =
  | {
      joined: false;
      teaser: TenderTeaser;
      eligible: boolean;
      canJoin: boolean;
      pendingPayment: TenderPayment | null;
    }
  | {
      joined: true;
      teaser: TenderTeaser;
      participantStatus: "JOINED" | "REFUNDED";
      tender: TenderTeaser & {
        description: string | null;
        siteVisitNote: string | null;
        items: TenderItemView[];
        files: TenderFile[];
        closedAt: string | null;
        awardedAt: string | null;
        cancelledAt: string | null;
      };
      myBid: BidView | null;
      canBid: boolean;
      outcome: "WON" | "LOST" | "CANCELLED" | "EXPIRED" | null;
      customerContact: Contact | null;
      followUp?: { askedAt: string | null; mine: TenderProgress | null; mineAt: string | null; customer: TenderProgress | null; customerAt: string | null } | null;
      myCustomerReview?: { rating: number; comment: string | null; createdAt: string } | null;
      canRateCustomer?: boolean;
    };

export interface BidInput {
  totalAmount: number;
  breakdown?: Array<{ service: TenderService; amount: number; note?: string }>;
  lines?: Array<{ tenderItemId: string; unitPrice: number }>;
  executionDays?: number;
  warranty?: string;
  paymentTerms?: string;
  notes?: string;
  attachments?: TenderFile[];
}

export interface BrowseRow extends TenderTeaser {
  myStatus: "PENDING_PAYMENT" | "JOINED" | "REFUNDED" | null;
}

export interface ParticipationRow extends TenderTeaser {
  myStatus: "PENDING_PAYMENT" | "JOINED" | "REFUNDED";
  myBid: { status: "SUBMITTED" | "WITHDRAWN"; updatedAt: string } | null;
  won: boolean;
}
