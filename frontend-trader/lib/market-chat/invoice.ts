/** Managed-market chat invoices (backend/src/market-chat/market-invoice*.ts): the shapes each side reads. */

export type InvoiceStatus =
  | "OPEN" | "SUPERSEDED" | "EXPIRED" | "WITHDRAWN" | "AWAITING_CONFIRMATION" | "PAID" | "SHIPPED"
  | "RECEIVED" | "DISPUTED" | "RELEASED" | "REFUNDED" | "SPLIT";

export interface InvoiceLine {
  name: string;
  qty: number;
  unitPrice: number;
  total: number;
}

interface InvoiceBase {
  id: string;
  threadId: string;
  requestId: string;
  reference: string;
  revises: boolean;
  status: InvoiceStatus;
  currency: string;
  lines: InvoiceLine[];
  goodsSubtotal: number;
  deliveryFee: number;
  fulfilment: "DELIVERY" | "PICKUP";
  deliveryDays: number | null;
  terms: string | null;
  validUntil: string;
  shippedAt: string | null;
  shipNote: string | null;
  shipPhotos: string[];
  autoReceiptAt: string | null;
  receivedAt: string | null;
  disputeReason: string | null;
  disputedAt: string | null;
  resolution: string | null;
  settledAt: string | null;
  createdAt: string;
}

/** What the customer reads: «تاجر #N», Montra's service fee only when there is one, the total he pays. */
export interface CustomerInvoice extends InvoiceBase {
  counterpart: string;
  serviceFee: number;
  total: number;
  paymentMethod: string | null;
  deliveryAddress: string | null;
  paymentRejectedReason: string | null;
  paidAt: string | null;
  paymentConfirmedAt: string | null;
  refundAmount: number | null;
  can: { pay: boolean; confirmReceipt: boolean; dispute: boolean };
  payment: { bankDetails: BankDetails | null; walletBalance: number; walletOk: boolean } | null;
}

export interface BankDetails {
  bankName?: string;
  accountName?: string;
  accountNumber?: string;
  iban?: string;
  instapay?: string;
  instapayLink?: string;
  notes?: string;
}

/** What the trader reads: his own price in full, never Montra's cut or the customer's total. */
export interface TraderInvoice extends InvoiceBase {
  awaitingMontra: boolean;
  total: number;
  paymentConfirmedAt: string | null;
  deliveryAddress: string | null;
  releaseAt: string | null;
  netToTrader: number;
  can: { withdraw: boolean; ship: boolean };
}

export interface InvoiceInput {
  lines: Array<{ name: string; qty: number; unitPrice: number }>;
  deliveryFee?: number;
  fulfilment?: "DELIVERY" | "PICKUP";
  deliveryDays?: number;
  terms?: string;
  validDays?: number;
}

export const INVOICE_STATUS_AR: Record<InvoiceStatus, string> = {
  OPEN: "في انتظار الدفع",
  SUPERSEDED: "اتعدّلت بفاتورة أحدث",
  EXPIRED: "انتهت صلاحيتها",
  WITHDRAWN: "اتسحبت",
  AWAITING_CONFIRMATION: "مونترا بتراجع التحويل",
  PAID: "اتدفعت - مونترا مأكّدة الدفع",
  SHIPPED: "اتشحنت",
  RECEIVED: "الاستلام اتأكد",
  DISPUTED: "فيها شكوى عند مونترا",
  RELEASED: "اتسلّمت وانتهت",
  REFUNDED: "اتردّت للمحفظة",
  SPLIT: "اتقسمت بقرار مونترا",
};

export function money(n: number, currency = "EGP"): string {
  const v = new Intl.NumberFormat("ar-EG-u-nu-latn", { maximumFractionDigits: 2, minimumFractionDigits: n % 1 ? 2 : 0 }).format(n);
  return `${v} ${currency === "EGP" ? "ج.م" : currency}`;
}

export function dateOf(iso: string | null): string {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleDateString("ar-EG-u-nu-latn", { day: "numeric", month: "short" });
  } catch {
    return "";
  }
}
