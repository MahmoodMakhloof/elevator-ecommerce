/**
 * Quote requests ("طلبات عرض السعر"): storefront carts holding products with
 * no supplier price, sent to the team to price by phone. Montra supplies the
 * accepted ones itself. Types mirror /admin/quote-requests.
 */
import type { Tone } from "../status/status-tones";

export type QuoteRequestStatus =
  | "NEW"
  | "QUOTED"
  | "ACCEPTED"
  | "DECLINED"
  | "PREPARING"
  | "SHIPPED"
  | "DELIVERED"
  | "CANCELLED";
export type QuotePaymentPreference = "BANK_TRANSFER" | "INSTAPAY" | "DEPOSIT";

export const QUOTE_STATUS_META: Record<QuoteRequestStatus, { label: string; tone: Tone }> = {
  NEW: { label: "محتاج تسعير", tone: "warning" },
  QUOTED: { label: "اتبعت العرض", tone: "info" },
  ACCEPTED: { label: "العميل وافق", tone: "primary" },
  DECLINED: { label: "العميل رفض", tone: "neutral" },
  PREPARING: { label: "جاري التجهيز", tone: "primary" },
  SHIPPED: { label: "اتشحن", tone: "info" },
  DELIVERED: { label: "اتسلّم", tone: "success" },
  CANCELLED: { label: "ملغي", tone: "danger" },
};

export const QUOTE_STATUS_TABS: { value: QuoteRequestStatus | "ALL"; label: string }[] = [
  { value: "ALL", label: "الكل" },
  { value: "NEW", label: "محتاج تسعير" },
  { value: "QUOTED", label: "مستني رد العميل" },
  { value: "ACCEPTED", label: "اتوافق عليه" },
  { value: "PREPARING", label: "تجهيز" },
  { value: "SHIPPED", label: "اتشحن" },
  { value: "DELIVERED", label: "اتسلّم" },
  { value: "DECLINED", label: "اترفض" },
  { value: "CANCELLED", label: "ملغي" },
];

export const PAYMENT_PREFERENCE_LABELS: Record<QuotePaymentPreference, string> = {
  BANK_TRANSFER: "تحويل بنكي",
  INSTAPAY: "إنستاباي",
  DEPOSIT: "عربون والباقي عند الاستلام",
};

/** The team can (re-)price until the customer accepts. Mirrors PRICEABLE in the backend. */
export const PRICEABLE: QuoteRequestStatus[] = ["NEW", "QUOTED", "DECLINED"];

/** Next step the team can take by hand. Mirrors ADMIN_TRANSITIONS in the backend. */
export const NEXT_STATUS: Partial<Record<QuoteRequestStatus, { status: QuoteRequestStatus; label: string }>> = {
  QUOTED: { status: "ACCEPTED", label: "العميل وافق بالتليفون" },
  ACCEPTED: { status: "PREPARING", label: "بدأنا التجهيز" },
  PREPARING: { status: "SHIPPED", label: "اتشحن" },
  SHIPPED: { status: "DELIVERED", label: "اتسلّم" },
};
export const CANCELLABLE: QuoteRequestStatus[] = ["NEW", "QUOTED", "ACCEPTED", "PREPARING"];
export const ORDER_STATUSES: QuoteRequestStatus[] = ["ACCEPTED", "PREPARING", "SHIPPED", "DELIVERED"];

export interface QuoteRequestRow {
  id: string;
  reference: string;
  status: QuoteRequestStatus;
  contactName: string;
  phone: string;
  governorate: string;
  paymentPreference: QuotePaymentPreference;
  lineCount: number;
  units: number;
  total: number | null;
  paid: boolean;
  createdAt: string;
  statusChangedAt: string;
}

export interface QuoteRequestPage {
  data: QuoteRequestRow[];
  meta: { total: number; page: number; limit: number; totalPages: number };
  counts: Partial<Record<QuoteRequestStatus, number>>;
}

export interface QuoteRequestListParams {
  status?: QuoteRequestStatus;
  search?: string;
  page?: number;
  limit?: number;
}

export interface QuoteRequestLine {
  id: string;
  itemId: string | null;
  itemName: string;
  itemNameAr: string | null;
  image: string | null;
  quantity: number;
  unitCost: number | null;
  unitPrice: number | null;
  sourceNote: string | null;
}

export interface QuoteTotals {
  subtotal: number;
  shippingFee: number;
  total: number;
  complete: boolean;
  cost: number | null;
  profit: number | null;
  marginPercent: number | null;
}

export interface QuoteRequestDetail {
  id: string;
  reference: string;
  status: QuoteRequestStatus;
  userId: string | null;
  contactName: string;
  phone: string;
  email: string | null;
  governorate: string;
  city: string | null;
  address: string;
  locationUrl: string | null;
  notes: string | null;
  paymentPreference: QuotePaymentPreference;
  shippingFee: number | null;
  deliveryDays: number | null;
  validUntil: string | null;
  customerNote: string | null;
  adminNotes: string | null;
  quotedAt: string | null;
  respondedAt: string | null;
  declineReason: string | null;
  paidAt: string | null;
  cancelReason: string | null;
  statusChangedAt: string;
  createdAt: string;
  items: QuoteRequestLine[];
  totals: QuoteTotals;
  customerLink: string;
  whatsappMessage: string | null;
  whatsappUrl: string;
  /** Only on the send-quote response. */
  whatsappQueued?: boolean;
}

export interface SendQuoteInput {
  lines: { id: string; unitPrice: number; unitCost?: number; sourceNote?: string }[];
  shippingFee: number;
  deliveryDays?: number;
  validDays?: number;
  customerNote?: string;
  adminNotes?: string;
  confirmLowMargin?: boolean;
}

/** One pricing row as the team types it (strings straight from the inputs). */
export interface DraftLine {
  id: string;
  quantity: number;
  unitPrice: string;
  unitCost: string;
  sourceNote: string;
}

const cents = (n: number) => Math.round(n * 100);

/** "1,250.5" / "١٢٥٠" → 1250.5; blank or invalid → null. */
export function parseAmount(raw: string): number | null {
  const s = raw
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[٬,\s]/g, "")
    .replace("٫", ".");
  if (s === "") return null;
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null;
}

/** Live totals and margin of the draft (markup over known cost, as the backend computes it). */
export function draftTotals(lines: DraftLine[], shipping: string) {
  let subtotal = 0;
  let cost = 0;
  let costedRevenue = 0;
  let priced = 0;
  let costed = 0;
  for (const l of lines) {
    const price = parseAmount(l.unitPrice);
    if (price == null || price <= 0) continue;
    priced++;
    subtotal += cents(price) * l.quantity;
    const c = parseAmount(l.unitCost);
    if (c != null) {
      costed++;
      cost += cents(c) * l.quantity;
      costedRevenue += cents(price) * l.quantity;
    }
  }
  const ship = cents(parseAmount(shipping) ?? 0);
  return {
    subtotal: subtotal / 100,
    shipping: ship / 100,
    total: (subtotal + ship) / 100,
    complete: lines.length > 0 && priced === lines.length,
    missing: lines.length - priced,
    cost: costed ? cost / 100 : null,
    profit: costed ? (costedRevenue - cost) / 100 : null,
    marginPercent: costed ? (cost > 0 ? ((costedRevenue - cost) / cost) * 100 : 100) : null,
  };
}

/** The send body from a complete draft; null while a line has no valid price. */
export function toSendQuoteInput(
  lines: DraftLine[],
  terms: { shipping: string; deliveryDays: string; validDays: string; customerNote: string; adminNotes: string },
): SendQuoteInput | null {
  const out: SendQuoteInput["lines"] = [];
  for (const l of lines) {
    const unitPrice = parseAmount(l.unitPrice);
    if (unitPrice == null || unitPrice <= 0) return null;
    const unitCost = parseAmount(l.unitCost);
    out.push({
      id: l.id,
      unitPrice,
      ...(unitCost != null ? { unitCost } : {}),
      ...(l.sourceNote.trim() ? { sourceNote: l.sourceNote.trim() } : {}),
    });
  }
  const days = (v: string) => {
    const n = parseAmount(v);
    return n == null ? undefined : Math.round(n);
  };
  return {
    lines: out,
    shippingFee: parseAmount(terms.shipping) ?? 0,
    deliveryDays: days(terms.deliveryDays),
    validDays: days(terms.validDays),
    customerNote: terms.customerNote.trim() || undefined,
    adminNotes: terms.adminNotes.trim() || undefined,
  };
}

export function draftFrom(detail: Pick<QuoteRequestDetail, "items">): DraftLine[] {
  return detail.items.map((i) => ({
    id: i.id,
    quantity: i.quantity,
    unitPrice: i.unitPrice != null ? String(i.unitPrice) : "",
    unitCost: i.unitCost != null ? String(i.unitCost) : "",
    sourceNote: i.sourceNote ?? "",
  }));
}
