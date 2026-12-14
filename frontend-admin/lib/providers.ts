/**
 * OWNER: agent "PROVIDERS". Admin API for services (backend/src/providers):
 * providers moderation, jobs/offers, reviews, reports, subscriptions
 * (receipts), phase settings and KPIs. Its own axios instance with the admin
 * session headers (same as lib/api/client.ts) so the shared client stays untouched.
 */
import axios from "axios";

const API_URL = (typeof window === "undefined" ? process.env.API_URL : null) || process.env.NEXT_PUBLIC_API_URL || "http://localhost:4422/api/v1";

const http = axios.create({
  baseURL: API_URL,
  timeout: 60_000,
  withCredentials: true,
  headers: { "Content-Type": "application/json", "X-Montra-App": "admin" },
});
const d = <T = any>(p: Promise<{ data: T }>) => p.then((r) => r.data);
type Q = Record<string, string | number | boolean | undefined>;

/** BOOKING was removed (year-1 model: no bookings or fees through Montra); a stored BOOKING reads as OPEN. */
export type Phase = "OPEN" | "SUBSCRIPTION";
export type DispatchMode = "OFFERS" | "INSTANT";
export interface InstantSettings {
  dispatchMode: DispatchMode;
  acceptWindowSeconds: number;
  waveSize: number;
  maxWaves: number;
  fallbackToOffers: boolean;
  radiusKm: number;
  maxActivePerProvider: number;
  shareContactsAfterAccept: boolean;
  visitFeePolicy: "CUSTOMER" | "WAIVED_IF_REPAIRED";
  autoConfirmPaymentHours: number;
  noShowMinutes: number;
  /** Profit switch (default off): Montra commission on instant jobs created from now on. */
  jobCommissionEnabled: boolean;
  jobCommissionPercent: number;
  jobCommissionBase: "LABOUR_AND_VISIT" | "TOTAL";
  /** Profit switch (default DIRECT_CASH): THROUGH_MONTRA = the customer pays Montra, which pays the technician after the dispute window. EGP jobs only. */
  jobPayment: "DIRECT_CASH" | "THROUGH_MONTRA";
  disputeWindowHours: number;
  /** Open commission dues per country above which a technician is skipped by instant waves ({} = no limit). */
  providerDuesLimit: Record<string, number>;
}
export type InstantState = "DISPATCHING" | "ACCEPTED" | "EN_ROUTE" | "ARRIVED" | "REPORTED" | "PAID" | "SETTLED" | "DISPUTED" | "CANCELLED" | "EXPIRED" | "FELL_BACK";
export const INSTANT_STATE_AR: Record<InstantState, string> = {
  DISPATCHING: "بحث عن فني",
  ACCEPTED: "تم القبول",
  EN_ROUTE: "في الطريق",
  ARRIVED: "وصل",
  REPORTED: "بانتظار الدفع",
  PAID: "مدفوع",
  SETTLED: "مُسوّى",
  DISPUTED: "نزاع",
  CANCELLED: "ملغي",
  EXPIRED: "منتهي",
  FELL_BACK: "تحوّل لعروض",
};
export interface InstantRow {
  id: string;
  state: InstantState;
  wave: number;
  nextWaveAt: string | null;
  version: number;
  createdAt: string;
  acceptedAt: string | null;
  updatedAt: string;
  paidAt?: string | null;
  /** THROUGH_MONTRA jobs: the customer's payment to Montra. */
  paymentMode?: "DIRECT_CASH" | "THROUGH_MONTRA";
  montraPayment?: { id: string; status: string; referenceCode: string } | null;
  settleAfter?: string | null;
  disputedAt?: string | null;
  disputedBy?: "CUSTOMER" | "PROVIDER" | null;
  disputeReason?: string | null;
  disputeFrom?: string | null;
  job: {
    id: string;
    reference: string;
    title: string;
    category: { nameAr: string };
    city: string | null;
    user: { id: string; name: string | null };
    report?: { total: number | string } | null;
    payment: { mismatch: boolean; amountConfirmed: number | null; currency: string } | null;
  };
  provider: { id: string; displayName: string } | null;
}
export interface InstantSettlement {
  id: string;
  jobId: string;
  providerId: string;
  mode: string;
  currency: string;
  gross: number | null;
  commissionBase: number | null;
  commissionPercent: number | null;
  commissionAmount: number | null;
  netToProvider: number | null;
  platformChargeId: string | null;
  walletTxId?: string | null;
  settledAt: string;
  job: { reference: string; title: string; countryCode: string };
  provider: { id: string; displayName: string } | null;
}
export interface InstantSettlementsResult {
  from: string;
  to: string;
  items: InstantSettlement[];
  total: number;
  page: number;
  limit: number;
  kpis: {
    settled: number;
    billed: number;
    awaitingSettlement: number;
    openDisputes: number;
    byCurrency: Array<{ currency: string; jobs: number; gross: number | null; commission: number | null; net: number | null }>;
    openDues: Array<{ currency: string; count: number; total: number | null }>;
  };
}
export type DisputeResolution = "CONFIRM" | "ADJUST" | "CANCEL" | "REFUND";
export const DISPUTE_RESOLUTION_AR: Record<DisputeResolution, string> = {
  CONFIRM: "تثبيت المبلغ",
  ADJUST: "تعديل المبلغ",
  CANCEL: "إلغاء الطلب",
  REFUND: "رد المبلغ للعميل",
};
export interface ProviderSettings {
  phase: Phase;
  freeJobsPerMonth: number;
  subscriptionPrices: Record<string, number>;
  jobTtlDays: number;
  /** Profit switch (default off): maintenance contracts billed in-app. */
  contractBilling: boolean;
  contractCommissionPercent: number;
  /** «فني فوري» (INSTANT dispatch). OFFERS by default: nothing changes until the dispatch mode is flipped. */
  instant: InstantSettings;
  /** Newest stored row, ISO; send back as `expectedVersion` on save (lost-update guard). */
  version?: string | null;
}

export type CategoryGroup = "ELEVATOR" | "SITE_WORKS" | "ENGINEERING" | "LOGISTICS";
export interface AdminServiceCategory {
  id: string;
  slug: string;
  nameAr: string;
  nameEn: string;
  translations: Record<string, string> | null;
  icon: string | null;
  group: CategoryGroup;
  sortOrder: number;
  isActive: boolean;
  /** ISO2 codes; null = every country. */
  countries: string[] | null;
  providersCount: number;
  jobsCount: number;
}
export type CategoryInput = Partial<Omit<AdminServiceCategory, "id" | "providersCount" | "jobsCount">>;

export interface AdminWork {
  id: string;
  category: { id: string; slug: string; nameAr: string; nameEn: string };
  caption: string | null;
  updatedAt: string;
  photos: Array<{ id: string; url: string; hidden: boolean; hiddenReason: string | null }>;
}

export const providersAdmin = {
  categories: () => d<AdminServiceCategory[]>(http.get("/admin/services/categories")),
  createCategory: (body: CategoryInput) => d<AdminServiceCategory>(http.post("/admin/services/categories", body)),
  updateCategory: (id: string, body: CategoryInput) => d<AdminServiceCategory>(http.patch(`/admin/services/categories/${id}`, body)),
  deleteCategory: (id: string) => d(http.delete(`/admin/services/categories/${id}`)),
  providers: (q: Q) => d(http.get("/admin/services/providers", { params: q })),
  provider: (id: string) => d(http.get(`/admin/services/providers/${id}`)),
  mute: (id: string, reason: string, until?: string) => d(http.post(`/admin/services/providers/${id}/mute`, { reason, ...(until ? { until } : {}) })),
  unmute: (id: string) => d(http.post(`/admin/services/providers/${id}/unmute`)),
  hide: (id: string, reason: string) => d(http.post(`/admin/services/providers/${id}/hide`, { reason })),
  unhide: (id: string) => d(http.post(`/admin/services/providers/${id}/unhide`)),
  /** «أعمال سابقة» (v11): a user's proof photos per service, hidden ones included. */
  works: (userId: string) => d<AdminWork[]>(http.get("/admin/services/works", { params: { userId } })),
  hideWorkPhoto: (photoId: string, reason?: string) => d(http.post(`/admin/services/works/photos/${photoId}/hide`, reason ? { reason } : {})),
  unhideWorkPhoto: (photoId: string) => d(http.post(`/admin/services/works/photos/${photoId}/unhide`)),
  setTier: (id: string, tier: string, subscribedUntil?: string) => d(http.patch(`/admin/services/providers/${id}/tier`, { tier, ...(subscribedUntil ? { subscribedUntil } : {}) })),
  jobs: (q: Q) => d(http.get("/admin/services/jobs", { params: q })),
  job: (id: string) => d(http.get(`/admin/services/jobs/${id}`)),
  hideJob: (id: string, reason: string) => d(http.post(`/admin/services/jobs/${id}/hide`, { reason })),
  unhideJob: (id: string) => d(http.post(`/admin/services/jobs/${id}/unhide`)),
  closeJob: (id: string) => d(http.post(`/admin/services/jobs/${id}/close`)),
  hideOffer: (id: string, reason: string) => d(http.post(`/admin/services/offers/${id}/hide`, { reason })),
  unhideOffer: (id: string) => d(http.post(`/admin/services/offers/${id}/unhide`)),
  reviews: (q: Q) => d(http.get("/admin/services/reviews", { params: q })),
  reviewVisibility: (id: string, isPublic: boolean) => d(http.patch(`/admin/services/reviews/${id}/visibility`, { isPublic })),
  reports: (q: Q) => d(http.get("/admin/services/reports", { params: q })),
  resolveReport: (id: string, body: { action: string; note?: string; muteUntil?: string; reviewId?: string }) => d(http.post(`/admin/services/reports/${id}/resolve`, body)),
  settings: () => d<ProviderSettings>(http.get("/admin/services/settings")),
  // «فني فوري» board
  instantJobs: (q: Q) => d<{ awaitingReceipts?: number; items: InstantRow[]; total: number; page: number; limit: number; counts: Record<string, number> }>(http.get("/admin/services/instant/jobs", { params: q })),
  instantJob: (id: string) => d<any>(http.get(`/admin/services/instant/jobs/${id}`)),
  instantCancel: (id: string, reason?: string) => d(http.post(`/admin/services/instant/jobs/${id}/cancel`, { reason })),
  instantReassign: (id: string) => d(http.post(`/admin/services/instant/jobs/${id}/reassign`)),
  instantSettlements: (q: Q) => d<InstantSettlementsResult>(http.get("/admin/services/instant/settlements", { params: q })),
  instantResolveDispute: (id: string, body: { resolution: DisputeResolution; amount?: number; note: string }) => d(http.post(`/admin/services/instant/jobs/${id}/resolve-dispute`, body)),
  instantPayments: (q: Q) => d<{ items: Array<{ id: string; amount: number; currency: string; status: string; referenceCode: string; rejectionReason: string | null; proofImageUrl: string | null; updatedAt?: string; job: { id: string; reference: string; title: string; user?: { id: string; name: string | null } | null } | null }>; total: number; page: number; limit: number }>(http.get("/admin/services/instant/payments", { params: q })),
  instantConfirmPayment: (chargeId: string) => d(http.post(`/admin/services/instant/payments/${chargeId}/confirm`)),
  instantRejectPayment: (chargeId: string, reason: string) => d(http.post(`/admin/services/instant/payments/${chargeId}/reject`, { reason })),
  instantForceArrival: (id: string) => d(http.post(`/admin/services/instant/jobs/${id}/force-arrival`)),
  saveSettings: (body: Partial<Omit<ProviderSettings, "version">> & { expectedVersion?: string; confirmOpen?: string[] }) => d<ProviderSettings>(http.put("/admin/services/settings", body)),
  kpis: (q: Q) => d(http.get("/admin/services/kpis", { params: q })),
  subscriptions: (q: Q) => d(http.get("/admin/services/subscriptions", { params: q })),
  approveSubscription: (id: string) => d(http.post(`/admin/services/subscriptions/${id}/approve`)),
  rejectSubscription: (id: string, reason: string) => d(http.post(`/admin/services/subscriptions/${id}/reject`, { reason })),
  // Maintenance contracts (COMPLETE-SERVICES)
  contracts: (q: Q) => d(http.get("/admin/services/contracts", { params: q })),
  contract: (id: string) => d(http.get(`/admin/services/contracts/${id}`)),
  cancelContract: (id: string, reason: string) => d(http.post(`/admin/services/contracts/${id}/cancel`, { reason })),
};
export const CONTRACT_STATUS_AR: Record<string, string> = {
  PROPOSED: "عرض بانتظار العميل",
  ACTIVE: "ساري",
  DECLINED: "مرفوض",
  WITHDRAWN: "مسحوب",
  EXPIRED: "انتهت صلاحية العرض",
  CANCELLED: "ملغى",
  COMPLETED: "انتهت مدته",
};
export const VISIT_STATUS_AR: Record<string, string> = {
  SCHEDULED: "مجدولة",
  LOGGED: "بانتظار تأكيد العميل",
  CONFIRMED: "مؤكدة",
  DISPUTED: "معترض عليها",
  MISSED: "فائتة",
  CANCELLED: "ملغاة",
};

export const GROUP_AR: Record<CategoryGroup, string> = {
  ELEVATOR: "أعمال المصاعد",
  SITE_WORKS: "أعمال الموقع",
  ENGINEERING: "هندسة وتصميم",
  LOGISTICS: "نقل ومعدات",
};
/** Names of a provider's/job's categories, Arabic. */
export const categoryNames = (list: Array<{ nameAr: string }> | null | undefined) => (list ?? []).map((c) => c.nameAr).join("، ");
export const KIND_AR: Record<string, string> = { TECHNICIAN: "فني", COMPANY: "شركة" };
export const TIER_AR: Record<string, string> = { FREE: "مجاني", SUBSCRIBED: "مشترك", EXEMPT: "شريك (بلا حدود)" };
export const PHASE_AR: Record<Phase, string> = {
  OPEN: "المرحلة 1: مفتوح ومجاني للجميع",
  SUBSCRIPTION: "المرحلة 2: اشتراكات (ردود مجانية محدودة شهريًا)",
};
export const JOB_STATUS_AR: Record<string, string> = { OPEN: "مفتوح", CLOSED: "مغلق", EXPIRED: "انتهى", CANCELLED: "ملغى" };
export const SUB_STATUS_AR: Record<string, string> = {
  PENDING: "بانتظار الإيصال",
  RECEIPT_SUBMITTED: "إيصال قيد المراجعة",
  ACTIVE: "مفعّل",
  REJECTED: "مرفوض",
  CANCELLED: "ملغى",
};
export const REPORT_TARGET_AR: Record<string, string> = { OFFER: "عرض", PROVIDER: "مقدّم خدمة", JOB: "طلب فني", CUSTOMER: "عميل" };
