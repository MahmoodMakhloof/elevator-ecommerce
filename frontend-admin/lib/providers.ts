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
export interface ProviderSettings {
  phase: Phase;
  freeJobsPerMonth: number;
  subscriptionPrices: Record<string, number>;
  jobTtlDays: number;
  /** Profit switch (default off): maintenance contracts billed in-app. */
  contractBilling: boolean;
  contractCommissionPercent: number;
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
  saveSettings: (body: Partial<Omit<ProviderSettings, "version">> & { expectedVersion?: string }) => d<ProviderSettings>(http.put("/admin/services/settings", body)),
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
