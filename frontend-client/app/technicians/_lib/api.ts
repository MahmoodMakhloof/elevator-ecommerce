/**
 * OWNER: agent "PROVIDERS". Services API for the storefront: the technicians
 * directory, «اطلب فني» jobs (customer) and the provider dashboard (/provider).
 * Its own axios instance with the storefront's session (same headers as
 * lib/api/client.ts) so the shared client stays untouched.
 * Backend: backend/src/providers/providers.controller.ts, service-jobs/.
 */

import axios from "axios";
import { trackLead, type LeadType } from "@/lib/analytics/track";
import type { DealView, TrustView } from "./contracts";

const API_URL =
  (typeof window === "undefined" ? process.env.API_URL : null) || process.env.NEXT_PUBLIC_API_URL || "http://localhost:4422/api/v1";

const http = axios.create({
  baseURL: API_URL,
  timeout: 30_000,
  withCredentials: true,
  headers: { "Content-Type": "application/json", "X-Montra-App": "client" },
});

const data = <T,>(p: Promise<{ data: T }>) => p.then((r) => r.data);

/** Admin-managed service categories (elevator work and related trades), grouped. */
export type CategoryGroup = "ELEVATOR" | "SITE_WORKS" | "ENGINEERING" | "LOGISTICS";
export const CATEGORY_GROUPS: CategoryGroup[] = ["ELEVATOR", "SITE_WORKS", "ENGINEERING", "LOGISTICS"];
export interface ServiceCategory {
  id: string;
  slug: string;
  nameAr: string;
  nameEn: string;
  icon: string | null;
  group: CategoryGroup;
}
export type ProKind = "TECHNICIAN" | "COMPANY";
export type JobStatus = "OPEN" | "CLOSED" | "EXPIRED" | "CANCELLED";
/** A stored BOOKING phase is read as OPEN by the API (booking through Montra was removed for year 1). */
export type Phase = "OPEN" | "SUBSCRIPTION";

export interface Named {
  id: string;
  nameAr: string;
  nameEn: string;
}
export interface Place {
  countryCode: string;
  city: string | null;
  region: Named | null;
  country: { code: string; nameAr: string; nameEn: string; currency: string; currencyDecimals: number };
}
export interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

/** «أعمال سابقة» (v11): photos per service (backend providers/provider-works.ts). */
export const MAX_WORK_PHOTOS = 8;
export const MAX_WORK_CAPTION = 300;
/** The «other» category (seeded 20261208100000): a job says which service in `otherService`. */
export const OTHER_CATEGORY_SLUG = "other";
export interface WorkGroup {
  category: Pick<ServiceCategory, "id" | "slug" | "nameAr" | "nameEn" | "group"> & { icon?: string | null };
  caption: string | null;
  photos: Array<{ id: string; url: string }>;
}
export interface MyWork {
  id: string;
  category: WorkGroup["category"];
  caption: string | null;
  updatedAt: string;
  photos: Array<{ id: string; url: string; hidden: boolean; hiddenReason: string | null }>;
}
export interface MyWorks {
  max: number;
  maxCaption: number;
  offeredCategoryIds: string[];
  items: MyWork[];
}

export interface ProviderCard {
  id: string;
  kind: ProKind;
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
  /** With the «other» category: which other services (free text). */
  otherServices?: string | null;
  regions: Named[];
  brands: string[];
  featured: boolean;
  /** Trust badges (COMPLETE-SERVICES): confirmed deals, member since, response time, «صفقة مؤكدة» share, contracts. */
  trust?: TrustView;
}
export interface Review {
  id: string;
  rating: number;
  comment: string | null;
  createdAt: string;
  authorName?: string | null;
  isPublic?: boolean;
  /** «صفقة مؤكدة»: the customer confirmed hiring this provider. */
  confirmedDeal?: boolean;
}
export interface MyReview {
  rating: number;
  comment: string | null;
  excludedReason: string | null;
}
export interface ProviderProfile extends ProviderCard {
  /** «أعمال سابقة» grouped by offered service (older APIs omit it). */
  works?: WorkGroup[];
  reviews: Paged<Review>;
  me: { isOwner: boolean; contactedAt: string | null; revealId: string | null; rateableAt: string | null; myReview: MyReview | null; deal?: DealView | null } | null;
}
export interface Contact {
  provider: { id: string; displayName: string; logo: string | null };
  phone: string | null;
  whatsapp: string | null;
  whatsappUrl: string | null;
  revealId: string;
  rateableAt: string;
  note?: string | null;
  availability?: string | null;
}

export interface JobSummary extends Place {
  id: string;
  reference: string;
  category: ServiceCategory;
  title: string;
  images: string[] | null;
  status: JobStatus;
  urgent: boolean;
  expiresAt: string;
  createdAt: string;
  offersCount: number;
}
export interface JobOffer {
  id: string;
  visitFee: string | number | null;
  estimateMin: string | number | null;
  estimateMax: string | number | null;
  currency: string;
  availability: string | null;
  note: string | null;
  status: "ACTIVE" | "WITHDRAWN" | "EXPIRED";
  provider: { id: string; kind: ProKind; displayName: string; logo: string | null; rating: number; ratingCount: number; responseRate: number | null };
  contacted: boolean;
  revealId: string | null;
  rateableAt: string | null;
  myReview: MyReview | null;
  contactMasked: boolean;
  /** Always false: booking through Montra is not part of the year-1 model (kept by the API for old clients). */
  bookingAvailable: boolean;
  /** Maintenance jobs: contract terms on the offer (all three or none). */
  monthlyPrice?: string | number | null;
  visitsPerMonth?: number | null;
  months?: number | null;
  /** «اقبل العقد» is open (terms present, offer active, job open). */
  contractOffer?: boolean;
  /** The provider's «أعمال سابقة» for this job's service. */
  works?: WorkGroup | null;
}
export interface JobDetail extends Place {
  id: string;
  reference: string;
  category: ServiceCategory;
  title: string;
  /** The «other» category: the service asked for. */
  otherService?: string | null;
  description: string | null;
  brand: string | null;
  images: string[] | null;
  voiceNoteUrl: string | null;
  preferredTime: string | null;
  urgent: boolean;
  status: JobStatus;
  expiresAt: string;
  createdAt: string;
  hiddenAt: string | null;
  canClose: boolean;
  phase: Phase;
  offers: JobOffer[];
  /** «اتفقت مع مين؟ بكام؟» (null until I contacted a provider). */
  deal?: DealView | null;
  /** Present for an INSTANT-dispatch job (see InstantView); a FELL_BACK one continues as offers. */
  instant?: InstantView;
}
export interface CreateJobInput {
  categoryId: string;
  title: string;
  /** Required with the «other» category. */
  otherService?: string;
  description?: string;
  elevator?: { type?: string; floors?: number };
  brand?: string;
  images?: string[];
  voiceNoteUrl?: string;
  countryCode: string;
  regionId?: string;
  city?: string;
  preferredTime?: string;
  urgent?: boolean;
  /** INSTANT dispatch: where the technician should come (all optional). */
  addressLine?: string;
  latitude?: number;
  longitude?: number;
  source: "WEB";
}

/** «فني فوري» (INSTANT dispatch): the customer's view of one job (GET /service-jobs/:id/instant). */
export type InstantStage = "DISPATCHING" | "ACCEPTED" | "EN_ROUTE" | "ARRIVED" | "REPORTED" | "PAID" | "SETTLED" | "CANCELLED" | "EXPIRED" | "FELL_BACK" | "DISPUTED";
export type DirectPayMethod = "CASH" | "TRANSFER_TO_TECH";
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
  updatedAt: string;
}
export interface InstantPayment {
  method: string | null;
  amountReported: number;
  amountConfirmed: number | null;
  currency: string;
  confirmedBy: string | null;
  confirmedAt: string | null;
  mismatch?: boolean;
}
export type MontraPayMethod = "WALLET" | "BANK_TRANSFER";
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
  /** DIRECT_CASH: pay the technician. THROUGH_MONTRA: pay Montra, which pays the technician after the dispute window. */
  paymentMode?: "DIRECT_CASH" | "THROUGH_MONTRA";
  pay?: InstantPayInfo | null;
  version: number;
  serverTime: string;
  wave: number;
  nextWaveAt: string | null;
  etaMinutes: number | null;
  acceptedAt: string | null;
  enRouteAt: string | null;
  arrivalClaimedAt: string | null;
  arrivedAt: string | null;
  reportedAt: string | null;
  paidAt: string | null;
  autoConfirmAt: string | null;
  provider: {
    id: string;
    kind: ProKind;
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
  /** Until when the customer may object after paying (the dispute window). Never a commission. */
  disputeUntil?: string | null;
  dispute?: { by: "CUSTOMER" | "PROVIDER" | null; at: string | null } | null;
  /** What the admin decided on a dispute. */
  resolution?: { resolution: "CONFIRM" | "ADJUST" | "CANCEL" | "REFUND"; note: string | null } | null;
  review: { revealId: string; rateableAt: string | null; mine: MyReview | null } | null;
}
/** A technician's pending instant offer (masked: no customer, no address). */
export interface InstantPending extends Place {
  id: string;
  reference: string;
  title: string;
  urgent: boolean;
  category: ServiceCategory;
  createdAt: string;
  distanceKm: number | null;
  offerExpiresAt: string;
  secondsLeft: number;
}
export interface InstantActive extends Place {
  id: string;
  reference: string;
  title: string;
  state: InstantStage;
  etaMinutes: number | null;
  category: ServiceCategory;
}
export interface InstantProviderJob extends Place {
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
  offerExpiresAt: string | null;
  secondsLeft: number;
  etaMinutes?: number | null;
  customer?: { name: string | null; phone?: string | null; whatsapp?: string | null; whatsappUrl?: string | null };
  address?: { line: string | null; latitude: number | null; longitude: number | null };
  report?: InstantReport | null;
  payment?: InstantPayment | null;
  can?: { enRoute: boolean; claimArrival: boolean; cancel: boolean; report: boolean; dispute?: boolean };
  /** What Montra takes and what the technician keeps: shown to him only. */
  money?: InstantMoney | null;
  paymentMode?: string;
  montraPayment?: { status: string; hasReceipt: boolean } | null;
  dispute?: { by: "CUSTOMER" | "PROVIDER" | null; at: string | null; reason: string | null; resolution: { resolution?: string; note?: string } | null } | null;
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
  settleAfter: string | null;
  charge: { id: string; status: string; referenceCode: string; dueAt: string | null } | null;
}
/** Open commission invoices of a technician; `blocked` = he is skipped by new instant jobs until he pays. */
export interface InstantDues {
  currency: string;
  open: number;
  count: number;
  limit: number | null;
  blocked: boolean;
  link: string;
}
export interface ProviderEarnings {
  from: string;
  to: string;
  summary: Array<{ currency: string; jobs: number; gross: number; commission: number; net: number }>;
  items: Array<{
    jobId: string;
    reference: string;
    title: string;
    state: "PAID" | "SETTLED" | "DISPUTED";
    paidAt: string | null;
    settleAfter: string | null;
    settledAt: string | null;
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

export interface QuotaView {
  phase: Phase;
  tier: "FREE" | "SUBSCRIBED" | "EXEMPT";
  limited: boolean;
  used: number;
  limit: number | null;
  remaining: number | null;
  resetsAt: string | null;
}
export interface MyProvider {
  eligible: boolean;
  proType: ProKind | null;
  phase: Phase;
  profile:
    | (ProviderCard & {
        jobsReceived: number;
        offersSent: number;
        baseLatitude?: number | null;
        baseLongitude?: number | null;
        subscribedUntil: string | null;
        moderation: { muted: boolean; mutedUntil: string | null; muteReason: string | null; hidden: boolean; hiddenReason: string | null };
      })
    | null;
  plan: QuotaView | null;
  suggested?: { displayName: string; countryCode: string };
}
export interface ProfileInput {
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
  otherServices?: string;
  /** «فني فوري»: where I usually work from (nearest-first matching). */
  baseLatitude?: number;
  baseLongitude?: number;
}
export type InboxTab = "new" | "offered" | "closed" | "history";
export interface Requester {
  proType: ProKind | null;
  companyName: string | null;
  jobsCount: number;
}
export interface InboxItem extends Place {
  id: string;
  reference: string;
  category: ServiceCategory;
  title: string;
  urgent: boolean;
  status: JobStatus;
  createdAt: string;
  expiresAt: string;
  requester: Requester;
  seen: boolean;
  myOffer: { id: string; status: string; contacted: boolean; hidden: boolean } | null;
}
export interface MyOffer {
  id: string;
  monthlyPrice?: string | number | null;
  visitsPerMonth?: number | null;
  months?: number | null;
  visitFee: string | number | null;
  estimateMin: string | number | null;
  estimateMax: string | number | null;
  currency: string;
  availability: string | null;
  note: string | null;
  status: "ACTIVE" | "WITHDRAWN" | "EXPIRED";
  hiddenAt?: string | null;
  hiddenReason?: string | null;
  contacted?: boolean;
}
export interface ProviderJob extends Place {
  id: string;
  reference: string;
  category: ServiceCategory;
  title: string;
  otherService?: string | null;
  description: string | null;
  elevator: { type?: string; floors?: number } | null;
  brand: string | null;
  images: string[] | null;
  voiceNoteUrl: string | null;
  preferredTime: string | null;
  urgent: boolean;
  status: JobStatus;
  expiresAt: string;
  createdAt: string;
  requester: Requester;
  myOffer: MyOffer | null;
  canOffer: boolean;
  quota: { remaining: number | null; limit?: number; resetsAt?: string };
}
/** POST /service-jobs/:id/close — optional «مع من اتفقت؟» answer. */
export interface CloseJobBody {
  deal?: { providerId?: string; outside?: boolean; price?: number };
}
export interface CancelJobBody {
  reason?: string;
}
export interface AcceptContractBody {
  buildingAddress: string;
  elevatorsCount?: number;
  startDate?: string;
}
export interface OfferInput {
  /** Maintenance jobs only: contract terms, all three or none. */
  monthlyPrice?: number;
  visitsPerMonth?: number;
  months?: number;
  visitFee?: number;
  estimateMin?: number;
  estimateMax?: number;
  availability?: string;
  note?: string;
}
export interface ProviderStats {
  jobsReceived: number;
  offersSent: number;
  contacted: number;
  responseRate: number | null;
  rating: number;
  ratingCount: number;
}
export interface Subscription {
  id: string;
  months: number;
  amount: string | number;
  currency: string;
  method: "WALLET" | "BANK_TRANSFER";
  status: "PENDING" | "RECEIPT_SUBMITTED" | "ACTIVE" | "REJECTED" | "CANCELLED";
  referenceCode: string;
  endsAt: string | null;
  rejectionReason: string | null;
  createdAt: string;
}
export interface Plan {
  phase: Phase;
  available: boolean;
  monthlyPrice: number | null;
  currency: string | null;
  currencyDecimals: number;
  tier: "FREE" | "SUBSCRIBED" | "EXEMPT";
  subscribedUntil: string | null;
  freeJobsPerMonth: number;
  methods: { wallet: boolean; bankTransfer: boolean };
  walletBalance: number;
  walletCurrency: string;
  bankDetails: Record<string, string | null> | null;
  history: Subscription[];
}
/** A review of my profile (GET /provider/reviews): hidden/excluded ones too. */
/** A review on my own provider profile (GET /provider/reviews). Not MyReview: same-name interfaces would merge. */
export interface ProviderOwnReview {
  id: string;
  rating: number;
  comment: string | null;
  isPublic: boolean;
  excludedReason: string | null;
  createdAt: string;
  jobId: string | null;
}
export type ReportReason = "SPAM" | "MISLEADING" | "ABUSIVE" | "FRAUD" | "NO_RESPONSE" | "PROHIBITED" | "OTHER";

/** Counted once the server took it. */
const lead = async <T,>(type: LeadType, sent: Promise<T>): Promise<T> => {
  const res = await sent;
  trackLead(type);
  return res;
};

export const servicesApi = {
  categories: (countryCode?: string) => data<ServiceCategory[]>(http.get("/service-categories", { params: countryCode ? { countryCode } : {} })),
  // directory
  directory: (q: Record<string, string | number | undefined>) => data<Paged<ProviderCard>>(http.get("/providers", { params: q })),
  provider: (id: string) => data<ProviderProfile>(http.get(`/providers/${id}`)),
  contactProvider: (id: string) => lead("contact", data<Contact>(http.post(`/providers/${id}/contact`))),
  rateProvider: (id: string, body: { rating: number; comment?: string }) => data<{ counted: boolean }>(http.post(`/providers/${id}/review`, body)),
  reviews: (id: string, page = 1) => data<Paged<Review>>(http.get(`/providers/${id}/reviews`, { params: { page, limit: 20 } })),
  // jobs (customer)
  createJob: (body: CreateJobInput) => lead("technician", data<JobDetail & { providersNotified: number }>(http.post("/service-jobs", body))),
  myJobs: (page = 1) => data<Paged<JobSummary>>(http.get("/service-jobs", { params: { page, limit: 20 } })),
  myJob: (id: string) => data<JobDetail>(http.get(`/service-jobs/${id}`)),
  // INSTANT dispatch (customer)
  instant: (id: string) => data<InstantView>(http.get(`/service-jobs/${id}/instant`)),
  instantCancel: (id: string, reason?: string) => data(http.post(`/service-jobs/${id}/instant/cancel`, { reason })),
  instantConfirmArrival: (id: string) => data(http.post(`/service-jobs/${id}/instant/confirm-arrival`)),
  instantConfirmPayment: (id: string, body: { amountPaid: number; method: DirectPayMethod }) => data(http.post(`/service-jobs/${id}/instant/confirm-payment`, body)),
  instantPay: (id: string, body: { method: MontraPayMethod; proofImageUrl?: string }) => data(http.post(`/service-jobs/${id}/instant/pay`, body)),
  instantDispute: (id: string, reason: string) => data(http.post(`/service-jobs/${id}/instant/dispute`, { reason })),
  instantReassign: (id: string) => data(http.post(`/service-jobs/${id}/instant/reassign`)),
  instantReview: (id: string, body: { rating: number; comment?: string }) => data<{ counted: boolean }>(http.post(`/service-jobs/${id}/instant/review`, body)),
  // INSTANT dispatch (technician)
  instantProviderDispute: (id: string, reason: string) => data(http.post(`/provider/instant/${id}/dispute`, { reason })),
  providerEarnings: (q: { from?: string; to?: string } = {}) => data<ProviderEarnings>(http.get("/provider/earnings", { params: q })),
  instantPending: () => data<{ items: InstantPending[]; dues?: InstantDues | null; serverTime: string }>(http.get("/provider/instant/pending")),
  instantActive: () => data<{ items: InstantActive[]; dues?: InstantDues | null; serverTime: string }>(http.get("/provider/instant/active")),
  instantJob: (id: string) => data<InstantProviderJob>(http.get(`/provider/instant/${id}`)),
  instantAccept: (id: string, etaMinutes?: number) => data(http.post(`/provider/instant/${id}/accept`, { etaMinutes })),
  instantDecline: (id: string) => data(http.post(`/provider/instant/${id}/decline`)),
  instantEnRoute: (id: string) => data(http.post(`/provider/instant/${id}/en-route`)),
  instantArrived: (id: string) => data(http.post(`/provider/instant/${id}/arrived`)),
  instantProviderCancel: (id: string, reason?: string) => data(http.post(`/provider/instant/${id}/cancel`, { reason })),
  instantReport: (id: string, body: InstantReportInput) => data(http.put(`/provider/instant/${id}/report`, body)),
  closeJob: (id: string, kind: "close" | "cancel", body?: CloseJobBody | CancelJobBody) =>
    data<{ status: JobStatus }>(http.post(`/service-jobs/${id}/${kind}`, body ?? {})),
  /** «اقبل العقد»: the contract starts ACTIVE from the offer's terms (off-platform billing). */
  acceptContract: (offerId: string, body: AcceptContractBody) => data<{ id: string }>(http.post(`/service-jobs/offers/${offerId}/accept-contract`, body)),
  contactOffer: (offerId: string) => data<Contact>(http.post(`/service-jobs/offers/${offerId}/contact`)),
  rateOffer: (offerId: string, body: { rating: number; comment?: string }) => data<{ counted: boolean }>(http.post(`/service-jobs/offers/${offerId}/review`, body)),
  report: (body: { targetType: "OFFER" | "PROVIDER" | "JOB"; reason: ReportReason; note?: string; offerId?: string; providerId?: string; jobId?: string }) =>
    data<{ id: string }>(http.post("/service-reports", body)),
  // provider
  me: () => data<MyProvider>(http.get("/provider/me")),
  saveProfile: (body: ProfileInput) => data<MyProvider>(http.put("/provider/profile", body)),
  // «أعمال سابقة» (v11)
  myWorks: () => data<MyWorks>(http.get("/provider/works")),
  saveWork: (categoryId: string, body: { caption?: string | null; photos: string[] }) =>
    data<MyWork | { deleted: true; categoryId: string }>(http.put(`/provider/works/${categoryId}`, body)),
  stats: () => data<ProviderStats>(http.get("/provider/stats")),
  myReviews: (page = 1) => data<Paged<ProviderOwnReview>>(http.get("/provider/reviews", { params: { page, limit: 20 } })),
  inbox: (tab: InboxTab, page = 1) => data<Paged<InboxItem>>(http.get("/provider/jobs", { params: { tab, page, limit: 20 } })),
  job: (id: string) => data<ProviderJob>(http.get(`/provider/jobs/${id}`)),
  submitOffer: (id: string, body: OfferInput) => data<MyOffer>(http.put(`/provider/jobs/${id}/offer`, body)),
  withdrawOffer: (id: string) => data(http.delete(`/provider/jobs/${id}/offer`)),
  declineJob: (id: string) => data(http.post(`/provider/jobs/${id}/decline`)),
  plan: () => data<Plan>(http.get("/provider/subscription")),
  subscribe: (body: { months: number; method: "WALLET" | "BANK_TRANSFER" }) => data<{ subscription: Subscription }>(http.post("/provider/subscription", body)),
  attachReceipt: (id: string, proofImageUrl: string) => data<Subscription>(http.post(`/provider/subscription/${id}/receipt`, { proofImageUrl })),
  cancelSubscription: (id: string) => data<Subscription>(http.post(`/provider/subscription/${id}/cancel`)),
};

/** The API's code, if any (e.g. NO_PROVIDER_PROFILE, PROVIDER_QUOTA_EXCEEDED). */
export function apiCode(err: unknown): string | null {
  if (axios.isAxiosError(err)) {
    const c = (err.response?.data as { code?: unknown } | undefined)?.code;
    return typeof c === "string" ? c : null;
  }
  return null;
}
export function apiStatus(err: unknown): number | null {
  return axios.isAxiosError(err) ? err.response?.status ?? null : null;
}
