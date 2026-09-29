/**
 * Storefront mirror of the backend's maintenance-subscription payload
 * (`CUSTOMER_SUBSCRIPTION_SELECT` in backend/src/maintenance/maintenance.service.ts).
 * Decimals arrive as numbers (global DecimalSerializationInterceptor); dates
 * as ISO strings — calendar dates stored as UTC midnight.
 */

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
  receiptReference: string | null;
  receiptAt: string | null;
  receiptRejectedReason: string | null;
  paidAt: string | null;
}

export interface MaintenanceVisit {
  id: string;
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
  governorate: string;
  city: string;
  street: string;
  landmark: string | null;
  pausedAt: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  createdAt: string;
  serviceRequest: { referenceCode: string };
  invoices: MaintenanceInvoice[];
  visits: MaintenanceVisit[];
}
