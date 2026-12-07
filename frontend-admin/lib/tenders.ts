/**
 * Tenders (مناقصات) admin: labels and API calls (backend/src/tenders, docs/TENDERS.md).
 * Before a tender closes the API returns bid COUNTS only — never amounts.
 */
import { apiClient } from "@/lib/api/client";

export const TENDER_STATUS_LABELS: Record<string, string> = {
  DRAFT: "مسودة",
  PENDING_PAYMENT: "بانتظار الدفع",
  OPEN: "تستقبل العروض",
  CLOSED: "مغلقة — العروض ظاهرة",
  AWARDED: "تمت الترسية",
  CANCELLED: "ملغاة",
  EXPIRED_NO_BIDS: "انتهت دون عروض",
};

/** Fallback labels (SUPPLY / OTHER are tender-only; the rest are category slugs now: lib/tender-services.ts). */
export const TENDER_SERVICE_LABELS: Record<string, string> = {
  INSTALLATION: "تركيب",
  MAINTENANCE: "صيانة",
  SUPPLY: "توريد قطع",
  MODERNIZATION: "تحديث",
  REPAIR: "إصلاح",
  OTHER: "أخرى",
};

export const TENDER_PAYMENT_STATUS_LABELS: Record<string, string> = {
  PENDING: "بانتظار التحويل",
  RECEIPT_SUBMITTED: "بانتظار التأكيد",
  CONFIRMED: "مؤكَّد",
  REJECTED: "مرفوض",
  CANCELLED: "ملغي",
  REFUNDED: "مُسترد",
  REFUND_DUE: "استرداد يدوي مستحق",
};

export const TENDER_PAYMENT_PURPOSE_LABELS: Record<string, string> = { CREATION: "رسوم إنشاء", ENTRY: "رسوم دخول" };
export const TENDER_PAYMENT_METHOD_LABELS: Record<string, string> = { WALLET: "المحفظة", BANK_TRANSFER: "تحويل بنكي", FREE: "مجاني" };

export function fmtAmount(amount: number | string | null | undefined, currency: string): string {
  const n = Number(amount ?? 0);
  return `${new Intl.NumberFormat("ar-EG-u-nu-latn", { maximumFractionDigits: 3 }).format(Number.isFinite(n) ? n : 0)} ${currency}`;
}

const enc = encodeURIComponent;

export const tendersAdminApi = {
  list: (params: Record<string, string | number | undefined>) => apiClient.get("/admin/tenders", { params }),
  kpis: (params: { countryCode?: string; days?: number } = {}) => apiClient.get("/admin/tenders/kpis", { params }),
  get: (id: string) => apiClient.get(`/admin/tenders/${enc(id)}`),
  hide: (id: string, reason: string) => apiClient.post(`/admin/tenders/${enc(id)}/hide`, { reason }),
  unhide: (id: string) => apiClient.post(`/admin/tenders/${enc(id)}/unhide`),
  cancel: (id: string, reason: string, refundCreationFee?: boolean) =>
    apiClient.post(`/admin/tenders/${enc(id)}/cancel`, { reason, ...(refundCreationFee === undefined ? {} : { refundCreationFee }) }),
  payments: (status?: string) => apiClient.get("/admin/tenders/payments", { params: status && status !== "queue" ? { status } : {} }),
  confirm: (paymentId: string) => apiClient.post(`/admin/tenders/payments/${enc(paymentId)}/confirm`),
  reject: (paymentId: string, reason: string) => apiClient.post(`/admin/tenders/payments/${enc(paymentId)}/reject`, { reason }),
  markRefunded: (paymentId: string, reference: string) =>
    apiClient.post(`/admin/tenders/payments/${enc(paymentId)}/mark-refunded`, { reference }),
  /** 5-minute signed link to a private tender file. */
  fileLink: (url: string) => apiClient.post(`/tender-files/${enc(url.split("?")[0].split("/").pop() ?? "")}/link`),
};
