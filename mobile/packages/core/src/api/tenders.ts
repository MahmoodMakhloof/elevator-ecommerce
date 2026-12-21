/**
 * OWNER: agent "TENDERS".
 * Tenders (مناقصات) — backend/src/tenders (tenders.controller.ts, dto/tenders.dto.ts), docs/TENDERS.md.
 * Exported from @montra/core as `tendersApi`.
 *
 * Bids are sealed: before close the owner gets counts only; a bidder sees only
 * their own bid. Files are private: open them through `fileLink` (5-minute link).
 */
import { http, upload, type UploadFile } from './http';
import type { IsoDate } from './types';
import { uploadDocument, type PickedDocument } from '../media/documents';

/**
 * «Services wanted»: admin-managed service category slugs (servicesApi.categories(countryCode))
 * plus the tender-only SUPPLY (parts supply: traders may bid) and OTHER. Old tenders may hold
 * INSTALLATION/MAINTENANCE/REPAIR/MODERNIZATION: the backend maps them to slugs on read.
 */
export type TenderService = string;
export const TENDER_ONLY_SERVICES = ['SUPPLY', 'OTHER'] as const;
const LEGACY_SERVICES: Record<string, string> = { INSTALLATION: 'installation', MAINTENANCE: 'maintenance', REPAIR: 'repair', MODERNIZATION: 'modernization' };

/** Canonical value (SUPPLY/OTHER upper-case, legacy → slug, slug lower-case); null when malformed. */
export function canonicalService(v: string): TenderService | null {
  const raw = String(v ?? '').trim();
  if (!/^[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*$/.test(raw)) return null;
  const up = raw.toUpperCase();
  if ((TENDER_ONLY_SERVICES as readonly string[]).includes(up)) return up;
  return LEGACY_SERVICES[up] ?? raw.toLowerCase();
}
export type TenderStatus = 'DRAFT' | 'PENDING_PAYMENT' | 'OPEN' | 'CLOSED' | 'AWARDED' | 'CANCELLED' | 'EXPIRED_NO_BIDS';
export type TenderPayMethod = 'WALLET' | 'BANK_TRANSFER';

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

/** Owner-provided scale (optional), shown in the teaser before companies pay (COMPLETE-SERVICES). */
export type TenderBuildingType = 'RESIDENTIAL' | 'COMMERCIAL' | 'ADMINISTRATIVE' | 'HOSPITAL' | 'HOTEL' | 'MALL' | 'INDUSTRIAL' | 'GOVERNMENT' | 'OTHER';
export const TENDER_BUILDING_TYPES: TenderBuildingType[] = ['RESIDENTIAL', 'COMMERCIAL', 'ADMINISTRATIVE', 'HOSPITAL', 'HOTEL', 'MALL', 'INDUSTRIAL', 'GOVERNMENT', 'OTHER'];
export type TenderValueBand = 'UNDER_100K' | '100K_500K' | '500K_2M' | '2M_10M' | 'OVER_10M';
export const TENDER_VALUE_BANDS: TenderValueBand[] = ['UNDER_100K', '100K_500K', '500K_2M', '2M_10M', 'OVER_10M'];
export interface TenderScale {
  buildingType: TenderBuildingType | null;
  floors: number | null;
  elevatorsCount: number | null;
  valueBand: TenderValueBand | null;
}
/** The customer's seriousness as companies see it: history, award rate «نسبة الترسية», reliability. */
export interface TenderCustomerRecord {
  published: number;
  awarded: number;
  cancelled: number;
  notAwarded: number;
  awardRate: number | null;
  reliability: { count: number; average: number | null };
  memberSince: IsoDate | null;
}
export type TenderProgress = 'ON_TRACK' | 'DELAYED' | 'STOPPED';
export const TENDER_PROGRESS: TenderProgress[] = ['ON_TRACK', 'DELAYED', 'STOPPED'];

export interface CreateTenderInput {
  buildingType?: TenderBuildingType | null;
  floors?: number | null;
  elevatorsCount?: number | null;
  valueBand?: TenderValueBand | null;
  title: string;
  description?: string;
  services: TenderService[];
  countryCode: string;
  regionId?: string;
  deadline: IsoDate;
  siteVisitNote?: string;
  attachments?: TenderFile[];
  items?: TenderItemInput[];
  sourceProjectId?: string;
}

export interface TenderPayment {
  id: string;
  purpose: 'CREATION' | 'ENTRY';
  method: 'WALLET' | 'BANK_TRANSFER' | 'FREE';
  amount: number;
  currency: string;
  status: 'PENDING' | 'RECEIPT_SUBMITTED' | 'CONFIRMED' | 'REJECTED' | 'CANCELLED' | 'REFUNDED' | 'REFUND_DUE';
  referenceCode: string;
  hasReceipt: boolean;
  rejectionReason: string | null;
  createdAt: IsoDate;
  refundedAt: IsoDate | null;
}

export interface TenderBankDetails {
  bankName: string;
  accountName: string;
  accountNumber: string;
  iban: string;
  instapay: string;
  instapayLink: string;
  notes: string;
}

export interface TenderRegion {
  id: string;
  nameAr: string;
  nameEn: string;
}

export interface TenderTeaser {
  id: string;
  reference: string;
  title: string;
  services: TenderService[];
  countryCode: string;
  regionId: string | null;
  region?: TenderRegion | null;
  deadline: IsoDate;
  createdAt: IsoDate;
  status: TenderStatus;
  linesCount: number;
  filesCount: number;
  entryFee: number;
  currency: string;
  currencyDecimals: number;
  scale?: TenderScale;
  /** Bidder views only. */
  companiesJoined?: number;
  customer?: TenderCustomerRecord | null;
}

export interface MyTenderRow extends TenderTeaser {
  participantsCount: number;
  bidsCount: number;
  awardedAt: IsoDate | null;
  hidden: boolean;
}

export interface TenderBidderCard {
  kind: 'COMPANY' | 'TRADER';
  name: string;
  logo: string | null;
  rating: number;
  ratingCount: number;
  verified: boolean;
}

export interface TenderBid {
  id: string;
  status: 'SUBMITTED' | 'WITHDRAWN';
  totalAmount: number;
  breakdown: Array<{ service: TenderService; amount: number; note?: string }>;
  lines: Array<{ tenderItemId: string; unitPrice: number }>;
  executionDays: number | null;
  warranty: string | null;
  paymentTerms: string | null;
  notes: string | null;
  submittedAt: IsoDate;
  updatedAt: IsoDate;
  files: TenderFile[];
}

export interface OwnerTenderBid extends TenderBid {
  isWinner: boolean;
  bidder: TenderBidderCard | null;
}

export interface TenderContact {
  name: string;
  phone: string | null;
  whatsapp: string | null;
  whatsappUrl: string | null;
}

export interface TenderItem {
  id: string;
  name: string;
  specs: string | null;
  quantity: number;
  unit: string | null;
}

/**
 * A sealed envelope (owner view, while the tender is OPEN): who submitted and
 * when. Never a price, a line, a term, a note or a file.
 */
export interface TenderSealedEnvelope {
  companyName: string;
  verified: boolean;
  submittedAt: string;
}

export interface OwnerTender {
  id: string;
  reference: string;
  status: TenderStatus;
  title: string;
  description: string | null;
  services: TenderService[];
  countryCode: string;
  region: TenderRegion | null;
  currency: string;
  currencyDecimals: number;
  deadline: IsoDate;
  siteVisitNote: string | null;
  creationFee: number;
  entryFee: number;
  createdAt: IsoDate;
  publishedAt: IsoDate | null;
  closedAt: IsoDate | null;
  awardedAt: IsoDate | null;
  cancelReason: string | null;
  hidden: boolean;
  hideReason: string | null;
  items: TenderItem[];
  files: TenderFile[];
  participantsCount: number;
  bidsCount: number;
  bidsRevealed: boolean;
  bids: OwnerTenderBid[] | null;
  /** OPEN only: one envelope per submitted bid, earliest first (null once revealed; absent on older APIs). */
  sealedBids?: TenderSealedEnvelope[] | null;
  winnerContact: TenderContact | null;
  payments: TenderPayment[];
  review: { rating: number; comment: string | null } | null;
  /** DRAFT, or PENDING_PAYMENT with no receipt under review: PATCH /tenders/:id. */
  canEdit: boolean;
  canPay: boolean;
  canCloseEarly: boolean;
  canCancel: boolean;
  canAward: boolean;
  canRate: boolean;
  rateableAt: IsoDate | null;
  scale?: TenderScale;
  followUp?: { askedAt: IsoDate | null; mine: TenderProgress | null; mineAt: IsoDate | null; company: TenderProgress | null; companyAt: IsoDate | null } | null;
  companyReview?: { rating: number; comment: string | null; createdAt: IsoDate } | null;
  cancelPolicy: { refundCreation: boolean; refundEntries: 'ALL' | 'NONE' | 'WITHOUT_BID' } | null;
}

export interface TenderFees {
  enabled: boolean;
  countryCode: string;
  currency: string | null;
  currencyDecimals: number;
  creationFee: number | null;
  entryFee: number | null;
  minDurationHours: number;
  maxDurationDays: number;
}

export interface TenderPayResult {
  published?: boolean;
  joined?: boolean;
  payment: TenderPayment | null;
  bankDetails: TenderBankDetails | null;
}

export interface TenderEligibility {
  company: boolean;
  trader: boolean;
  supplyOnly: boolean;
  /** A cabin factory: sees only cabin design requests for quotes (free to join). */
  factory?: boolean;
  eligible: boolean;
  countryCode: string | null;
}

export type BidderTender =
  | { joined: false; teaser: TenderTeaser; eligible: boolean; canJoin: boolean; pendingPayment: TenderPayment | null }
  | {
      joined: true;
      teaser: TenderTeaser;
      participantStatus: 'JOINED' | 'REFUNDED';
      tender: TenderTeaser & { description: string | null; siteVisitNote: string | null; items: TenderItem[]; files: TenderFile[] };
      myBid: TenderBid | null;
      canBid: boolean;
      outcome: 'WON' | 'LOST' | 'CANCELLED' | 'EXPIRED' | null;
      customerContact: TenderContact | null;
      followUp?: { askedAt: IsoDate | null; mine: TenderProgress | null; mineAt: IsoDate | null; customer: TenderProgress | null; customerAt: IsoDate | null } | null;
      myCustomerReview?: { rating: number; comment: string | null; createdAt: IsoDate } | null;
      canRateCustomer?: boolean;
    };

export interface BidInput {
  totalAmount: number;
  breakdown?: Array<{ service: TenderService; amount: number }>;
  executionDays?: number;
  warranty?: string;
  paymentTerms?: string;
  notes?: string;
  attachments?: TenderFile[];
}

export interface BrowseRow extends TenderTeaser {
  myStatus: 'PENDING_PAYMENT' | 'JOINED' | 'REFUNDED' | null;
}

export interface ParticipationRow extends TenderTeaser {
  myStatus: 'PENDING_PAYMENT' | 'JOINED' | 'REFUNDED';
  myBid: { status: 'SUBMITTED' | 'WITHDRAWN'; updatedAt: IsoDate } | null;
  won: boolean;
}

interface PagedRows<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

const enc = encodeURIComponent;

// customer
/**
 * The DTOs whitelist only these fields (forbidNonWhitelisted): an uploaded
 * file's `id`, or an item row's server fields, would make the request a 400.
 */
const fileBody = (f: TenderFile) => ({ url: f.url, name: f.name, size: f.size, mime: f.mime });
const itemBody = (i: TenderItemInput) => ({
  ...(i.itemId ? { itemId: i.itemId } : {}),
  name: i.name,
  ...(i.specs ? { specs: i.specs } : {}),
  quantity: i.quantity,
  ...(i.unit ? { unit: i.unit } : {}),
});
function tenderBody<T extends { attachments?: TenderFile[]; items?: TenderItemInput[] }>(input: T): T {
  return {
    ...input,
    ...(input.attachments ? { attachments: input.attachments.map(fileBody) } : {}),
    ...(input.items ? { items: input.items.map(itemBody) } : {}),
  };
}

export const create = (input: CreateTenderInput) => http.post<OwnerTender>('/tenders', tenderBody(input));
/** Edit a DRAFT / unpaid tender (country only while DRAFT). */
export const update = (id: string, input: Partial<Omit<CreateTenderInput, 'sourceProjectId'>>) => http.patch<OwnerTender>(`/tenders/${enc(id)}`, tenderBody(input));
export const mine = (page = 1) => http.get<PagedRows<MyTenderRow>>('/tenders/mine', { page });
export const fees = (countryCode: string) => http.get<TenderFees>('/tenders/fees', { countryCode });
export const get = (id: string) => http.get<OwnerTender>(`/tenders/${enc(id)}`);
export const pay = (id: string, method: TenderPayMethod) => http.post<TenderPayResult & { tender: OwnerTender }>(`/tenders/${enc(id)}/pay`, { method });
export const closeEarly = (id: string) => http.post<OwnerTender>(`/tenders/${enc(id)}/close`);
export const cancel = (id: string, reason?: string) => http.post<OwnerTender>(`/tenders/${enc(id)}/cancel`, { reason });
export const award = (id: string, bidId: string) => http.post<OwnerTender>(`/tenders/${enc(id)}/award`, { bidId });
export const review = (id: string, rating: number, comment?: string) => http.post<{ rated: boolean; counted: boolean }>(`/tenders/${enc(id)}/review`, { rating, comment });
export const submitReceipt = (paymentId: string, proofImageUrl: string) =>
  http.post<TenderPayment>(`/tenders/payments/${enc(paymentId)}/receipt`, { proofImageUrl });

// bidders
export const eligibility = () => http.get<TenderEligibility>('/bidder/tenders/eligibility');
export const browse = (q: { countryCode?: string; service?: TenderService; page?: number } = {}) =>
  http.get<PagedRows<BrowseRow> & { countryCode: string | null }>('/bidder/tenders', q);
export const participations = () => http.get<{ items: ParticipationRow[] }>('/bidder/tenders/mine');
export const bidderGet = (id: string) => http.get<BidderTender>(`/bidder/tenders/${enc(id)}`);
export const join = (id: string, method: TenderPayMethod) => http.post<TenderPayResult & { detail: BidderTender }>(`/bidder/tenders/${enc(id)}/join`, { method });
export const bid = (id: string, input: BidInput) => http.put<BidderTender>(`/bidder/tenders/${enc(id)}/bid`, { ...input, ...(input.attachments ? { attachments: input.attachments.map(fileBody) } : {}) });
export const withdraw = (id: string) => http.post<BidderTender>(`/bidder/tenders/${enc(id)}/bid/withdraw`);
/** «المشروع ماشي؟» after the award: owner / winner; the winner rates the customer (reliability). */
export const progress = (id: string, status: TenderProgress) => http.post<OwnerTender>(`/tenders/${enc(id)}/progress`, { status });
export const bidderProgress = (id: string, status: TenderProgress) => http.post<BidderTender>(`/bidder/tenders/${enc(id)}/progress`, { status });
export const rateCustomer = (id: string, rating: number, comment?: string) => http.post<BidderTender>(`/bidder/tenders/${enc(id)}/rate-customer`, { rating, comment });

// files
/** Uploads a picked document (any supported format, 15 MB) as a tender/bid file. */
export const uploadFile = (doc: PickedDocument) => uploadDocument<TenderFile>('/tender-files', doc);
/** A 5-minute signed download link (open it with Linking / WebBrowser). */
export const fileLink = (url: string) =>
  http.post<{ url: string; name: string; mime: string }>(`/tender-files/${enc(url.split('?')[0].split('/').pop() ?? '')}/link`);

/** Private receipt image (POST /upload/receipt) for a bank-transfer fee; then `submitReceipt`. */
export const uploadReceipt = (file: UploadFile) => upload<{ url: string }>('/upload/receipt', file);
