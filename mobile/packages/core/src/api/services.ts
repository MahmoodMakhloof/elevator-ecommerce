/**
 * OWNER: agent "PROVIDERS". Services: the directory of verified technicians and
 * companies, «اطلب فني» jobs (customer side) and the provider side (business
 * app «خدمات» mode). Backend: backend/src/providers/providers.controller.ts,
 * backend/src/service-jobs/service-jobs.controller.ts. Docs: docs/SERVICES.md.
 */

import { http, upload, type UploadFile } from './http';
import type { IsoDate, Money, PageQuery, Paged } from './types';
import type { PlaceInfo } from './market';
import type { ProType } from './auth';
import type { DealView, TrustView } from './contracts';

/** Families of admin-managed service categories (the directory groups its filters by them). */
export type ServiceCategoryGroup = 'ELEVATOR' | 'SITE_WORKS' | 'ENGINEERING' | 'LOGISTICS';
export const SERVICE_CATEGORY_GROUPS: ServiceCategoryGroup[] = ['ELEVATOR', 'SITE_WORKS', 'ENGINEERING', 'LOGISTICS'];

/** An admin-managed service (elevator work or a related trade: scaffolding, cranes…). */
export interface ServiceCategory {
  id: string;
  slug: string;
  nameAr: string;
  nameEn: string;
  translations?: Record<string, string> | null;
  icon: string | null;
  group: ServiceCategoryGroup;
  sortOrder?: number;
}
export type ProviderPhase = 'OPEN' | 'SUBSCRIPTION' | 'BOOKING';
export type ProviderTier = 'FREE' | 'SUBSCRIBED' | 'EXEMPT';
export type ServiceJobStatus = 'OPEN' | 'CLOSED' | 'EXPIRED' | 'CANCELLED';
export type ServiceOfferStatus = 'ACTIVE' | 'WITHDRAWN' | 'EXPIRED';
export type ElevatorKind = 'PASSENGER' | 'FREIGHT' | 'HOSPITAL' | 'HOME' | 'ESCALATOR' | 'OTHER';
export const MAX_JOB_IMAGES = 6;
export const MAX_PORTFOLIO = 12;
/** «أعمال سابقة»: photos per service (backend providers/provider-works.ts). */
export const MAX_WORK_PHOTOS = 8;
export const MAX_WORK_CAPTION = 300;
/** The «other» category (seeded 20261208100000): a job says which service in `otherService`. */
export const OTHER_CATEGORY_SLUG = 'other';

/** One service's «أعمال سابقة» as the public sees it (profile, offers). */
export interface WorkGroup {
  category: Pick<ServiceCategory, 'id' | 'slug' | 'nameAr' | 'nameEn' | 'icon' | 'group'>;
  caption: string | null;
  photos: Array<{ id: string; url: string }>;
}

/** Mine (GET /provider/works): every photo with its moderation state. */
export interface MyWork {
  id: string;
  category: WorkGroup['category'];
  caption: string | null;
  updatedAt: IsoDate;
  photos: Array<{ id: string; url: string; hidden: boolean; hiddenReason: string | null }>;
}

export interface MyWorks {
  max: number;
  maxCaption: number;
  offeredCategoryIds: string[];
  items: MyWork[];
}

export interface NamedRegion {
  id: string;
  nameAr: string;
  nameEn: string;
}

export interface ProviderCard {
  id: string;
  kind: ProType;
  displayName: string;
  logo: string | null;
  bio: string | null;
  countryCode: string;
  country: { code: string; nameAr: string; nameEn: string };
  coversWholeCountry: boolean;
  yearsExperience: number | null;
  portfolio: string[];
  rating: number;
  ratingCount: number;
  responseRate: number | null;
  responseMinutes: number | null;
  acceptingJobs: boolean;
  categories: ServiceCategory[];
  /** With the «other» category: which other services (free text); older APIs omit it. */
  otherServices?: string | null;
  regions: NamedRegion[];
  brands: string[];
  verified: true;
  /** Subscriber (ranked higher in paid phases). */
  featured: boolean;
  createdAt: IsoDate;
  /** Trust badges (COMPLETE-SERVICES). */
  trust?: TrustView;
}

export interface ProviderReview {
  id: string;
  rating: number;
  comment: string | null;
  createdAt: IsoDate;
  authorName: string | null;
  /** «صفقة مؤكدة»: the customer confirmed hiring this provider. */
  confirmedDeal?: boolean;
}

export interface ProviderProfile extends ProviderCard {
  /** «أعمال سابقة» grouped by the services offered (older APIs omit it). */
  works?: WorkGroup[];
  reviews: Paged<ProviderReview>;
  /** Signed-in viewer only. */
  me: {
    isOwner: boolean;
    contactedAt: IsoDate | null;
    revealId: string | null;
    rateableAt: IsoDate | null;
    myReview: { rating: number; comment: string | null; excludedReason: string | null } | null;
    /** «اتفقت مع مين؟ بكام؟» for my latest profile contact. */
    deal?: DealView | null;
  } | null;
}

export interface DirectoryQuery extends PageQuery {
  countryCode?: string;
  regionId?: string;
  categoryId?: string;
  group?: ServiceCategoryGroup;
  brand?: string;
  kind?: ProType;
  minRating?: number;
  search?: string;
}

export interface ProviderContact {
  provider: { id: string; displayName: string; logo: string | null; kind: ProType; rating: number; ratingCount: number };
  phone: string | null;
  whatsapp: string | null;
  whatsappUrl: string | null;
  revealId: string;
  rateableAt: IsoDate;
  /** Offer contacts only: the offer text unmasked. */
  note?: string | null;
  availability?: string | null;
}

// ── categories (public) ─────────────────────────────────────────────────────

const categoriesCache = new Map<string, Promise<ServiceCategory[]>>();

/** Active categories offered in a country, ordered by group (cached for the session). */
export function categories(countryCode?: string | null): Promise<ServiceCategory[]> {
  const key = (countryCode ?? '').toUpperCase();
  let p = categoriesCache.get(key);
  if (!p) {
    p = http.get<ServiceCategory[]>('/service-categories', key ? { countryCode: key } : undefined, { auth: false });
    p.catch(() => categoriesCache.delete(key));
    categoriesCache.set(key, p);
  }
  return p;
}

// ── directory (public) ──────────────────────────────────────────────────────

export function directory(q: DirectoryQuery = {}, signal?: AbortSignal): Promise<Paged<ProviderCard>> {
  return http.get('/providers', { ...q }, { signal, auth: false });
}

/** Signed in: adds `me` (contact and rating state). */
export function getProvider(id: string, signal?: AbortSignal): Promise<ProviderProfile> {
  return http.get(`/providers/${id}`, undefined, { signal });
}

export function providerReviews(id: string, q: PageQuery = {}): Promise<Paged<ProviderReview>> {
  return http.get(`/providers/${id}/reviews`, { ...q }, { auth: false });
}

export function contactProvider(id: string): Promise<ProviderContact> {
  return http.post(`/providers/${id}/contact`);
}

export function rateProvider(id: string, input: { rating: number; comment?: string }): Promise<{ rated: true; counted: boolean }> {
  return http.post(`/providers/${id}/review`, input);
}

// ── jobs (customer) ─────────────────────────────────────────────────────────

export interface ElevatorDetails {
  type?: ElevatorKind;
  floors?: number;
  loadKg?: number;
  ageYears?: number;
  machineRoom?: boolean;
}

export interface CreateJobInput {
  categoryId: string;
  title: string;
  /** Required with the «other» category (400 OTHER_SERVICE_REQUIRED). */
  otherService?: string;
  description?: string;
  elevator?: ElevatorDetails;
  brand?: string;
  images?: string[];
  voiceNoteUrl?: string;
  countryCode: string;
  regionId?: string;
  city?: string;
  preferredTime?: string;
  preferredDate?: string;
  urgent?: boolean;
  /** INSTANT dispatch: where the technician should come. */
  addressLine?: string;
  latitude?: number;
  longitude?: number;
  source?: 'APP' | 'WEB';
}

export interface JobSummary extends PlaceInfo {
  id: string;
  reference: string;
  category: ServiceCategory;
  title: string;
  images: string[] | null;
  status: ServiceJobStatus;
  urgent: boolean;
  expiresAt: IsoDate;
  createdAt: IsoDate;
  offersCount: number;
}

export interface JobOffer {
  id: string;
  visitFee: Money | null;
  estimateMin: Money | null;
  estimateMax: Money | null;
  currency: string;
  availability: string | null;
  availableFrom: IsoDate | null;
  note: string | null;
  status: ServiceOfferStatus;
  createdAt: IsoDate;
  provider: { id: string; kind: ProType; displayName: string; logo: string | null; rating: number; ratingCount: number; responseRate: number | null };
  contacted: boolean;
  contactedAt: IsoDate | null;
  revealId: string | null;
  rateableAt: IsoDate | null;
  myReview: { rating: number; comment: string | null; excludedReason: string | null } | null;
  contactMasked: boolean;
  /** Always false (year-1 model: no bookings through Montra; POST …/book answers 409 BOOKING_OFF). Never show booking UI. */
  bookingAvailable: boolean;
  /** Maintenance jobs: contract terms on the offer (all three or none). */
  monthlyPrice?: Money | null;
  visitsPerMonth?: number | null;
  months?: number | null;
  /** The offer carries contract terms, is active and the job open: show «اقبل العقد». */
  contractOffer?: boolean;
  /** The provider's «أعمال سابقة» for this job's service (null: none; older APIs omit it). */
  works?: WorkGroup | null;
}

export interface JobDetail extends PlaceInfo {
  id: string;
  reference: string;
  category: ServiceCategory;
  title: string;
  /** The «other» category: the service asked for. */
  otherService?: string | null;
  description: string | null;
  elevator: ElevatorDetails | null;
  brand: string | null;
  images: string[] | null;
  voiceNoteUrl: string | null;
  preferredTime: string | null;
  preferredDate: IsoDate | null;
  urgent: boolean;
  status: ServiceJobStatus;
  expiresAt: IsoDate;
  createdAt: IsoDate;
  hiddenAt: IsoDate | null;
  hiddenReason: string | null;
  phase: ProviderPhase;
  canClose: boolean;
  offers: JobOffer[];
  /** «اتفقت مع مين؟ بكام؟» (null until I contacted a provider). */
  deal?: DealView | null;
  /** Present for an INSTANT-dispatch job («فني فوري»); a FELL_BACK one continues as offers. */
  instant?: InstantView;
}

// ── «فني فوري» (INSTANT dispatch) ─────────────────────────────────────────────
export type InstantStage = 'DISPATCHING' | 'ACCEPTED' | 'EN_ROUTE' | 'ARRIVED' | 'REPORTED' | 'PAID' | 'SETTLED' | 'CANCELLED' | 'EXPIRED' | 'FELL_BACK' | 'DISPUTED';
export type DirectPayMethod = 'CASH' | 'TRANSFER_TO_TECH';
export interface InstantReportPart {
  name: string;
  qty: number;
  unitPrice: number;
}
export interface InstantReport {
  revision: number;
  findings: string;
  workDone: string | null;
  recommendations: string | null;
  photos: string[];
  parts: InstantReportPart[];
  partsTotal: number;
  labour: number;
  visitFee: number;
  total: number;
  currency: string;
  updatedAt: IsoDate;
}
export interface InstantPayment {
  method: string | null;
  amountReported: number;
  amountConfirmed: number | null;
  currency: string;
  confirmedBy: string | null;
  confirmedAt: IsoDate | null;
  mismatch?: boolean;
}
export type MontraPayMethod = 'WALLET' | 'BANK_TRANSFER';
/** What the customer needs to pay Montra (THROUGH_MONTRA jobs, while REPORTED). */
export interface InstantPayInfo {
  amount: number;
  currency: string | null;
  methods: { wallet: boolean; bankTransfer: boolean };
  walletBalance: number;
  bankDetails: Record<string, unknown> | null;
  charge: { status: string; referenceCode: string; amount: number; hasReceipt: boolean; rejectionReason: string | null } | null;
}
export interface InstantView {
  state: InstantStage;
  /** DIRECT_CASH: pay the technician. THROUGH_MONTRA: pay Montra, which pays him after the dispute window. */
  paymentMode?: 'DIRECT_CASH' | 'THROUGH_MONTRA';
  pay?: InstantPayInfo | null;
  version: number;
  serverTime: IsoDate;
  wave: number;
  nextWaveAt: IsoDate | null;
  etaMinutes: number | null;
  acceptedAt: IsoDate | null;
  enRouteAt: IsoDate | null;
  arrivalClaimedAt: IsoDate | null;
  arrivedAt: IsoDate | null;
  reportedAt: IsoDate | null;
  paidAt: IsoDate | null;
  autoConfirmAt: IsoDate | null;
  provider: {
    id: string;
    kind: ProType;
    displayName: string;
    logo: string | null;
    rating: number;
    ratingCount: number;
    trust?: TrustView;
    phone?: string | null;
    whatsapp?: string | null;
    whatsappUrl?: string | null;
  } | null;
  report: InstantReport | null;
  payment: InstantPayment | null;
  can: { cancel: boolean; confirmArrival: boolean; reassign: boolean; confirmPayment: boolean; pay?: boolean; review: boolean; dispute?: boolean };
  /** Until when the customer may object after paying. Never a commission. */
  disputeUntil?: IsoDate | null;
  dispute?: { by: 'CUSTOMER' | 'PROVIDER' | null; at: IsoDate | null } | null;
  resolution?: { resolution: 'CONFIRM' | 'ADJUST' | 'CANCEL' | 'REFUND'; note: string | null } | null;
  review: { revealId: string; rateableAt: IsoDate | null; mine: { rating: number; comment: string | null } | null } | null;
}
export interface InstantPending extends PlaceInfo {
  id: string;
  reference: string;
  title: string;
  urgent: boolean;
  category: ServiceCategory;
  createdAt: IsoDate;
  distanceKm: number | null;
  offerExpiresAt: IsoDate;
  secondsLeft: number;
}
export interface InstantActive extends PlaceInfo {
  id: string;
  reference: string;
  title: string;
  state: InstantStage;
  etaMinutes: number | null;
  category: ServiceCategory;
}
export interface InstantProviderJob extends PlaceInfo {
  id: string;
  reference: string;
  title: string;
  description: string | null;
  brand: string | null;
  images: string[] | null;
  urgent: boolean;
  category: ServiceCategory;
  state: InstantStage;
  mine: boolean;
  distanceKm: number | null;
  offerExpiresAt: IsoDate | null;
  secondsLeft: number;
  etaMinutes?: number | null;
  customer?: { name: string | null; phone?: string | null; whatsapp?: string | null; whatsappUrl?: string | null };
  address?: { line: string | null; latitude: number | null; longitude: number | null };
  report?: InstantReport | null;
  payment?: InstantPayment | null;
  can?: { enRoute: boolean; claimArrival: boolean; cancel: boolean; report: boolean; dispute?: boolean };
  /** What Montra takes and what the technician keeps: his eyes only. */
  money?: InstantMoney | null;
  dispute?: { by: 'CUSTOMER' | 'PROVIDER' | null; at: IsoDate | null; reason: string | null; resolution: { resolution?: string; note?: string } | null } | null;
}
export interface InstantMoney {
  currency: string;
  gross: number;
  commissionPercent: number | null;
  commissionBase: number | null;
  commission: number;
  net: number;
  /** THROUGH_MONTRA: the customer paid Montra. */
  mode?: string;
  heldByMontra?: boolean;
  paidToWallet?: boolean;
  settled: boolean;
  settleAfter: IsoDate | null;
  charge: { id: string; status: string; referenceCode: string; dueAt: IsoDate | null } | null;
}
/** Open commission invoices; `blocked` = skipped by new instant jobs until he pays. */
export interface InstantDues {
  currency: string;
  open: number;
  count: number;
  limit: number | null;
  blocked: boolean;
  link: string;
}
export interface ProviderEarnings {
  from: IsoDate;
  to: IsoDate;
  summary: Array<{ currency: string; jobs: number; gross: number; commission: number; net: number }>;
  items: Array<{
    jobId: string;
    reference: string;
    title: string;
    state: 'PAID' | 'SETTLED' | 'DISPUTED';
    paidAt: IsoDate | null;
    settleAfter: IsoDate | null;
    settledAt: IsoDate | null;
    currency: string;
    gross: number;
    commissionPercent: number | null;
    commission: number;
    net: number;
    mode?: string;
    paidToWallet?: boolean;
    charge: { id: string; status: string; referenceCode: string } | null;
  }>;
  dues: InstantDues | null;
}
export interface InstantReportInput {
  findings: string;
  workDone?: string;
  recommendations?: string;
  photos?: string[];
  parts?: InstantReportPart[];
  labour?: number;
  visitFee?: number;
}

export function instantView(jobId: string, signal?: AbortSignal): Promise<InstantView> {
  return http.get(`/service-jobs/${jobId}/instant`, undefined, { signal });
}
export function instantCancel(jobId: string, reason?: string): Promise<unknown> {
  return http.post(`/service-jobs/${jobId}/instant/cancel`, { reason });
}
export function instantConfirmArrival(jobId: string): Promise<unknown> {
  return http.post(`/service-jobs/${jobId}/instant/confirm-arrival`);
}
export function instantConfirmPayment(jobId: string, input: { amountPaid: number; method: DirectPayMethod }): Promise<unknown> {
  return http.post(`/service-jobs/${jobId}/instant/confirm-payment`, input);
}
export function instantPay(jobId: string, input: { method: MontraPayMethod; proofImageUrl?: string }): Promise<unknown> {
  return http.post(`/service-jobs/${jobId}/instant/pay`, input);
}
export function instantReassign(jobId: string): Promise<unknown> {
  return http.post(`/service-jobs/${jobId}/instant/reassign`);
}
export function instantReview(jobId: string, input: { rating: number; comment?: string }): Promise<{ counted: boolean }> {
  return http.post(`/service-jobs/${jobId}/instant/review`, input);
}
export function instantPending(signal?: AbortSignal): Promise<{ items: InstantPending[]; dues?: InstantDues | null; serverTime: IsoDate }> {
  return http.get('/provider/instant/pending', undefined, { signal });
}
export function instantActive(signal?: AbortSignal): Promise<{ items: InstantActive[]; dues?: InstantDues | null; serverTime: IsoDate }> {
  return http.get('/provider/instant/active', undefined, { signal });
}
export function instantJob(jobId: string, signal?: AbortSignal): Promise<InstantProviderJob> {
  return http.get(`/provider/instant/${jobId}`, undefined, { signal });
}
export function instantAccept(jobId: string, etaMinutes?: number): Promise<unknown> {
  return http.post(`/provider/instant/${jobId}/accept`, { etaMinutes });
}
export function instantDecline(jobId: string): Promise<unknown> {
  return http.post(`/provider/instant/${jobId}/decline`);
}
export function instantEnRoute(jobId: string): Promise<unknown> {
  return http.post(`/provider/instant/${jobId}/en-route`);
}
export function instantArrived(jobId: string): Promise<unknown> {
  return http.post(`/provider/instant/${jobId}/arrived`);
}
export function instantProviderCancel(jobId: string, reason?: string): Promise<unknown> {
  return http.post(`/provider/instant/${jobId}/cancel`, { reason });
}
export function instantDispute(jobId: string, reason: string): Promise<unknown> {
  return http.post(`/service-jobs/${jobId}/instant/dispute`, { reason });
}
export function instantProviderDispute(jobId: string, reason: string): Promise<unknown> {
  return http.post(`/provider/instant/${jobId}/dispute`, { reason });
}
export function providerEarnings(q: { from?: string; to?: string } = {}, signal?: AbortSignal): Promise<ProviderEarnings> {
  return http.get('/provider/earnings', { ...q }, { signal });
}
export function instantReport(jobId: string, input: InstantReportInput): Promise<unknown> {
  return http.put(`/provider/instant/${jobId}/report`, input);
}

export function createJob(input: CreateJobInput): Promise<JobDetail & { providersNotified: number }> {
  return http.post('/service-jobs', input);
}

export function listMyJobs(q: PageQuery = {}, signal?: AbortSignal): Promise<Paged<JobSummary>> {
  return http.get('/service-jobs', { ...q }, { signal });
}

export function getMyJob(id: string, signal?: AbortSignal): Promise<JobDetail> {
  return http.get(`/service-jobs/${id}`, undefined, { signal });
}

/** «مع من اتفقت؟»: a provider who sent an offer, or someone outside Montra; price optional. */
export interface CloseJobDeal {
  providerId?: string;
  outside?: boolean;
  price?: number;
}

/** «وجدت فنيًا»: stop offers; the optional deal answer is recorded with it (400 on a provider who did not offer). */
export function closeJob(id: string, deal?: CloseJobDeal): Promise<{ id: string; status: ServiceJobStatus; deal?: unknown }> {
  return http.post(`/service-jobs/${id}/close`, deal && (deal.providerId || deal.outside) ? { deal } : {});
}

export function cancelJob(id: string, reason?: string): Promise<{ id: string; status: ServiceJobStatus; cancelReason?: string }> {
  return http.post(`/service-jobs/${id}/cancel`, reason ? { reason } : {});
}

export interface AcceptContractInput {
  buildingAddress: string;
  /** Default 1. */
  elevatorsCount?: number;
  /** ISO date; default today. */
  startDate?: string;
}

/**
 * «اقبل العقد»: accept a maintenance-contract offer; the contract starts ACTIVE (billing off-platform)
 * and the job stops taking offers. Returns the contract (customer view). 409 CONTRACT_ALREADY_ACCEPTED.
 */
export function acceptContractOffer(offerId: string, input: AcceptContractInput): Promise<import('./contracts').Contract> {
  return http.post(`/service-jobs/offers/${offerId}/accept-contract`, input);
}

export function contactOffer(offerId: string): Promise<ProviderContact> {
  return http.post(`/service-jobs/offers/${offerId}/contact`);
}

export function rateOffer(offerId: string, input: { rating: number; comment?: string }): Promise<{ rated: true; counted: boolean }> {
  return http.post(`/service-jobs/offers/${offerId}/review`, input);
}

// ── reports ─────────────────────────────────────────────────────────────────

export type ServiceReportReason = 'SPAM' | 'MISLEADING' | 'ABUSIVE' | 'FRAUD' | 'NO_RESPONSE' | 'PROHIBITED' | 'OTHER';

export function report(input: {
  targetType: 'OFFER' | 'PROVIDER' | 'JOB' | 'CUSTOMER';
  reason: ServiceReportReason;
  note?: string;
  offerId?: string;
  providerId?: string;
  jobId?: string;
}): Promise<{ id: string; status: string }> {
  return http.post('/service-reports', input);
}

// ── provider side (business app «خدمات») ────────────────────────────────────

export interface QuotaView {
  phase: ProviderPhase;
  tier: ProviderTier;
  limited: boolean;
  used: number;
  limit: number | null;
  remaining: number | null;
  resetsAt: IsoDate | null;
}

export interface MyProvider {
  eligible: boolean;
  proType: ProType | null;
  phase: ProviderPhase;
  profile:
    | (ProviderCard & {
        jobsReceived: number;
        offersSent: number;
        subscribedUntil: IsoDate | null;
        moderation: { muted: boolean; mutedUntil: IsoDate | null; muteReason: string | null; hidden: boolean; hiddenReason: string | null };
      })
    | null;
  plan: QuotaView | null;
  /** Before the profile exists: defaults for the form. */
  suggested?: { displayName: string; countryCode: string };
}

export interface UpsertProfileInput {
  displayName: string;
  logo?: string;
  bio?: string;
  countryCode: string;
  coversWholeCountry?: boolean;
  regionIds?: string[];
  categoryIds: string[];
  brands?: string[];
  yearsExperience?: number;
  portfolio?: string[];
  acceptingJobs?: boolean;
  /** With the «other» category: which other services (≤ 200 characters). */
  otherServices?: string;
}

export type ProviderInboxTab = 'new' | 'offered' | 'closed' | 'history';

export interface Requester {
  proType: ProType | null;
  companyName: string | null;
  jobsCount: number;
}

export interface ProviderInboxItem extends PlaceInfo {
  id: string;
  reference: string;
  category: ServiceCategory;
  title: string;
  images: string[] | null;
  brand: string | null;
  urgent: boolean;
  status: ServiceJobStatus;
  expiresAt: IsoDate;
  createdAt: IsoDate;
  offersCount: number;
  requester: Requester;
  seen: boolean;
  declined: boolean;
  /** V2 (optional): distance from the provider's base to the job, km («شغل قريب منك»). */
  distanceKm?: number | null;
  myOffer: { id: string; status: ServiceOfferStatus; createdAt: IsoDate; visitFee: Money | null; estimateMin: Money | null; currency: string; hidden: boolean; contacted: boolean } | null;
}

export interface MyServiceOffer {
  id: string;
  visitFee: Money | null;
  estimateMin: Money | null;
  estimateMax: Money | null;
  currency: string;
  availability: string | null;
  availableFrom: IsoDate | null;
  note: string | null;
  /** Maintenance contract terms on my offer (all three or none). */
  monthlyPrice?: Money | null;
  visitsPerMonth?: number | null;
  months?: number | null;
  status: ServiceOfferStatus;
  hiddenAt?: IsoDate | null;
  hiddenReason?: string | null;
  contacted?: boolean;
  createdAt: IsoDate;
  updatedAt: IsoDate;
}

export interface ProviderJob extends PlaceInfo {
  id: string;
  reference: string;
  category: ServiceCategory;
  title: string;
  /** The «other» category: the service asked for (masked like the title). */
  otherService?: string | null;
  description: string | null;
  elevator: ElevatorDetails | null;
  brand: string | null;
  images: string[] | null;
  voiceNoteUrl: string | null;
  preferredTime: string | null;
  preferredDate: IsoDate | null;
  urgent: boolean;
  status: ServiceJobStatus;
  expiresAt: IsoDate;
  createdAt: IsoDate;
  offersCount: number;
  requester: Requester;
  myOffer: MyServiceOffer | null;
  canOffer: boolean;
  quota: { remaining: number | null; limit?: number; resetsAt?: IsoDate };
}

export interface SubmitServiceOfferInput {
  visitFee?: number;
  estimateMin?: number;
  estimateMax?: number;
  availability?: string;
  availableFrom?: string;
  note?: string;
  /** Maintenance jobs only: all three or none (400 CONTRACT_OFFER_INCOMPLETE | _TERMS | _NOT_MAINTENANCE). */
  monthlyPrice?: number;
  visitsPerMonth?: number;
  months?: number;
}

/** Backend service-jobs/job-close-policy.isContractCategory: maintenance offers may carry contract terms. */
export function isContractCategory(slug: string | null | undefined): boolean {
  const s = String(slug ?? '').toLowerCase();
  return s === 'maintenance' || s.startsWith('maintenance-');
}

export interface ProviderStats {
  jobsReceived: number;
  offersSent: number;
  contacted: number;
  declined: number;
  responseRate: number | null;
  contactRate: number | null;
  rating: number;
  ratingCount: number;
  responseMinutes: number | null;
}

export type SubscriptionStatus = 'PENDING' | 'RECEIPT_SUBMITTED' | 'ACTIVE' | 'REJECTED' | 'CANCELLED';

export interface ProviderSubscription {
  id: string;
  months: number;
  amount: Money;
  currency: string;
  countryCode: string;
  method: 'WALLET' | 'BANK_TRANSFER';
  status: SubscriptionStatus;
  referenceCode: string;
  proofImageUrl: string | null;
  startsAt: IsoDate | null;
  endsAt: IsoDate | null;
  reviewedAt: IsoDate | null;
  rejectionReason: string | null;
  createdAt: IsoDate;
}

export interface SubscriptionPlan {
  phase: ProviderPhase;
  available: boolean;
  monthlyPrice: number | null;
  currency: string | null;
  currencyDecimals: number;
  tier: ProviderTier;
  subscribedUntil: IsoDate | null;
  freeJobsPerMonth: number;
  methods: { wallet: boolean; bankTransfer: boolean };
  walletBalance: number;
  walletCurrency: string;
  bankDetails: Record<string, string | null> | null;
  history: ProviderSubscription[];
}

export function myProvider(signal?: AbortSignal): Promise<MyProvider> {
  return http.get('/provider/me', undefined, { signal });
}

export function saveProfile(input: UpsertProfileInput): Promise<MyProvider & { id: string }> {
  return http.put('/provider/profile', input);
}

/** «أعمال سابقة»: mine, per service (verified pros, applicants and declared technicians/companies). */
export function myWorks(signal?: AbortSignal): Promise<MyWorks> {
  return http.get('/provider/works', undefined, { signal });
}

/** Replace one service's caption and photos (≤ 8 URLs from uploadImage, in order); empty removes it. */
export function saveWork(categoryId: string, input: { caption?: string | null; photos: string[] }): Promise<MyWork | { deleted: true; categoryId: string }> {
  return http.put(`/provider/works/${categoryId}`, input);
}

export function removeWork(categoryId: string): Promise<{ deleted: true; categoryId: string }> {
  return http.delete(`/provider/works/${categoryId}`);
}

export function providerStats(signal?: AbortSignal): Promise<ProviderStats> {
  return http.get('/provider/stats', undefined, { signal });
}

export function myReviews(q: PageQuery = {}, signal?: AbortSignal): Promise<Paged<ProviderReview & { isPublic: boolean; excludedReason: string | null }>> {
  return http.get('/provider/reviews', { ...q }, { signal });
}

export function providerInbox(q: PageQuery & { tab?: ProviderInboxTab } = {}, signal?: AbortSignal): Promise<Paged<ProviderInboxItem>> {
  return http.get('/provider/jobs', { ...q }, { signal });
}

export function providerJob(id: string, signal?: AbortSignal): Promise<ProviderJob> {
  return http.get(`/provider/jobs/${id}`, undefined, { signal });
}

export function submitOffer(jobId: string, input: SubmitServiceOfferInput): Promise<MyServiceOffer> {
  return http.put(`/provider/jobs/${jobId}/offer`, input);
}

export function withdrawOffer(jobId: string): Promise<{ withdrawn: true }> {
  return http.delete(`/provider/jobs/${jobId}/offer`);
}

export function declineJob(jobId: string): Promise<{ declined: true }> {
  return http.post(`/provider/jobs/${jobId}/decline`);
}

export function subscriptionPlan(signal?: AbortSignal): Promise<SubscriptionPlan> {
  return http.get('/provider/subscription', undefined, { signal });
}

export function subscribe(input: { months: number; method: 'WALLET' | 'BANK_TRANSFER' }): Promise<{ subscription: ProviderSubscription; bankDetails?: Record<string, string | null> | null }> {
  return http.post('/provider/subscription', input);
}

/** Private receipt image (POST /upload/receipt), then attach it. */
export function uploadReceipt(file: UploadFile): Promise<{ url: string }> {
  return upload('/upload/receipt', file);
}

export function attachReceipt(subscriptionId: string, proofImageUrl: string): Promise<ProviderSubscription> {
  return http.post(`/provider/subscription/${subscriptionId}/receipt`, { proofImageUrl });
}

export function cancelSubscription(subscriptionId: string): Promise<ProviderSubscription> {
  return http.post(`/provider/subscription/${subscriptionId}/cancel`);
}
