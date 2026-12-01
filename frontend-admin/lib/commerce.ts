/**
 * COMPLETE-COMMERCE admin calls (docs/STORE.md): traders' in-app dues payments,
 * displayed vs actual margin, shipping estimate vs final fee, cabin designs →
 * orders conversion and cabin delivery disputes.
 */
import { apiClient } from "@/lib/api/client";

const enc = encodeURIComponent;

export interface CommissionPaymentRow {
  id: string;
  invoiceId: string;
  invoiceNumber: string | null;
  invoiceStatus: string | null;
  method: "BANK_TRANSFER" | "HELD_BALANCE";
  status: "PENDING_REVIEW" | "CONFIRMED" | "REJECTED";
  amount: number;
  reference: string | null;
  receiptUrl: string | null;
  rejectionReason: string | null;
  createdAt: string;
  reviewedAt: string | null;
  trader: { id: string; companyName: string } | null;
}

export interface MarginRow {
  orderId: string;
  orderNumber: string;
  createdAt: string;
  status: string;
  total: number;
  displayedMargin: number | null;
  checkoutMargin: number | null;
  actualMargin: number | null;
  difference: number | null;
  supplierChanged: boolean;
  /** Montra loses money on this order. */
  negativeMargin?: boolean;
}

export interface EstimateRow {
  subOrderId: string;
  orderId: string;
  orderNumber: string | null;
  supplier: string | null;
  shippingClass: string | null;
  estimate: number;
  final: number;
  variancePct: number | null;
  flagged: boolean;
  setAt: string | null;
}

export interface CabinConversion {
  designs: number;
  ordered: number;
  funded: number;
  delivered: number;
  cancelled: number;
  abandoned: number;
  reminded: number;
  remindedThenOrdered: number;
  conversionPct: number;
  fundedPct: number;
  reminderConversionPct: number;
  orderValue: number;
}

export interface CabinDeliveryState {
  customerConfirmedAt: string | null;
  disputeOpenedAt: string | null;
  disputeReason: string | null;
  walletPaidAmount: number;
  depositAmount: number;
  transferDue: number;
  disputeWindowDays: number;
  releaseAt: string | null;
  depositStatus: string;
  status: string;
}

export const COMMISSION_PAYMENT_STATUS_LABELS: Record<string, string> = {
  PENDING_REVIEW: "بانتظار المراجعة",
  CONFIRMED: "مؤكد",
  REJECTED: "مرفوض",
};
export const COMMISSION_PAYMENT_METHOD_LABELS: Record<string, string> = {
  BANK_TRANSFER: "تحويل بنكي",
  HELD_BALANCE: "من المبالغ المحتجزة",
};

export const commerceAdminApi = {
  commissionPayments: (status?: string): Promise<CommissionPaymentRow[]> =>
    apiClient.get("/admin/commission-payments", { params: status && status !== "all" ? { status } : {} }),
  confirmCommissionPayment: (id: string) => apiClient.post(`/admin/commission-payments/${enc(id)}/confirm`),
  rejectCommissionPayment: (id: string, reason: string) => apiClient.post(`/admin/commission-payments/${enc(id)}/reject`, { reason }),
  marginReport: (params: { onlyChanged?: boolean; onlyNegative?: boolean; from?: string; to?: string } = {}): Promise<{
    rows: MarginRow[];
    totals: { orders: number; supplierChanged: number; negativeMargin?: number; displayedMargin: number; actualMargin: number };
    preferPricedSupplier: boolean;
  }> => apiClient.get("/orders/admin/margin-report", { params: { ...params, onlyChanged: params.onlyChanged ? "true" : undefined, onlyNegative: params.onlyNegative ? "true" : undefined } }),
  shippingEstimates: (onlyFlagged: boolean): Promise<{ threshold: number; rows: EstimateRow[] }> =>
    apiClient.get("/shipping/admin/estimate-vs-final", { params: onlyFlagged ? { onlyFlagged: "true" } : {} }),
  cabinConversion: (params: { from?: string; to?: string } = {}): Promise<CabinConversion> => apiClient.get("/admin/cabin/conversion", { params }),
  cabinDelivery: (id: string): Promise<CabinDeliveryState> => apiClient.get(`/admin/cabin/orders/${enc(id)}/delivery`),
  resolveCabinDispute: (id: string, action: "RELEASE" | "KEEP") => apiClient.post(`/admin/cabin/orders/${enc(id)}/resolve-dispute`, { action }),
};
