/**
 * Admin mirror of backend/src/maintenance (maintenance-admin.service ADMIN_INCLUDE).
 * Decimals arrive as numbers (global DecimalSerializationInterceptor).
 */
import type { Tone } from "@/lib/status/status-tones";

export type MaintenanceSubscriptionStatus = "ACTIVE" | "PAUSED" | "EXPIRED" | "CANCELLED";
export type MaintenanceInvoiceStatus = "UNPAID" | "RECEIPT_SUBMITTED" | "PAID" | "VOID";
export type MaintenanceVisitStatus = "SCHEDULED" | "DONE" | "MISSED" | "CANCELLED";

export interface MaintenanceInvoice {
  id: string;
  periodIndex: number;
  periodStart: string;
  periodEnd: string;
  amount: number;
  creditApplied: number;
  amountDue: number;
  dueDate: string;
  status: MaintenanceInvoiceStatus;
  receiptUrl: string | null;
  receiptReference: string | null;
  receiptAt: string | null;
  receiptRejectedReason: string | null;
  paidAt: string | null;
}

export interface MaintenanceVisit {
  id: string;
  periodIndex: number | null;
  scheduledFor: string;
  status: MaintenanceVisitStatus;
  technicianName: string | null;
  report: string | null;
  photoUrls: string[] | null;
  completedAt: string | null;
}

export interface MaintenanceSubscription {
  id: string;
  referenceCode: string;
  customerId: string;
  serviceRequestId: string;
  monthlyPrice: number;
  contractTotal: number;
  upfrontPaid: number;
  contractMonths: number;
  visitsPerMonth: number;
  startDate: string;
  endDate: string;
  status: MaintenanceSubscriptionStatus;
  autoRenew: boolean;
  renewalReminderSentAt: string | null;
  governorate: string;
  city: string;
  street: string;
  landmark: string | null;
  contactName: string;
  contactPhone: string;
  cancelReason: string | null;
  createdAt: string;
  customer?: { id: string; name: string | null; email?: string | null; phone: string | null };
  serviceRequest?: { id: string; referenceCode: string };
  invoices?: MaintenanceInvoice[];
  visits?: MaintenanceVisit[];
  _count?: { invoices: number };
}

export interface MaintenanceListParams {
  status?: MaintenanceSubscriptionStatus;
  needsAction?: boolean;
  q?: string;
  page?: number;
  limit?: number;
}

/** Contract wording and tone (a documented local override of the global status tones). */
export const SUBSCRIPTION_STATUS_META: Record<MaintenanceSubscriptionStatus, { label: string; tone: Tone }> = {
  ACTIVE: { label: "ساري", tone: "success" },
  PAUSED: { label: "متوقف مؤقتًا", tone: "warning" },
  EXPIRED: { label: "منتهي", tone: "neutral" },
  CANCELLED: { label: "ملغي", tone: "neutral" },
};

export const INVOICE_STATUS_LABELS: Record<MaintenanceInvoiceStatus, string> = {
  UNPAID: "مستحقة",
  RECEIPT_SUBMITTED: "إيصال للمراجعة",
  PAID: "مدفوعة",
  VOID: "ملغاة",
};

export const VISIT_STATUS_LABELS: Record<MaintenanceVisitStatus, string> = {
  SCHEDULED: "مجدولة",
  DONE: "تمت",
  MISSED: "لم تتم",
  CANCELLED: "ملغاة",
};

/** Calendar dates are stored as UTC midnight — format them in UTC so the day never shifts. */
export function formatContractDate(input: string): string {
  return new Intl.DateTimeFormat("ar-EG-u-nu-latn", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(input));
}
