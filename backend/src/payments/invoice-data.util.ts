import { splitVatInclusive, toDecimal, VAT_PERCENTAGE } from "../common/money.util";

/** A line item as captured immutably on the invoice. */
export interface InvoiceLineItem {
  name: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

/** Minimal order shape needed to build a client invoice. */
export interface OrderForInvoice {
  id: string;
  orderNumber: string;
  userId: string | null;
  total: number;
  shippingCost?: number;
  paymentStatus: string | null;
  paymentMethod: string | null;
  shippingAddress: any;
  user: { id: string; name: string | null; email: string | null; phone: string | null } | null;
  orderItems: Array<{
    quantity: number;
    price: number;
    subtotal: number;
    item: { name: string; nameAr: string | null; sku?: string | null } | null;
  }>;
}

/** Prisma `Invoice.create` payload (scalar fields only — no relation wiring). */
export interface ClientInvoiceData {
  invoiceNumber: string;
  invoiceType: "CLIENT";
  orderId: string;
  userId: string | null;
  subtotal: number;
  platformFee: number;
  vatAmount: number;
  vatPercentage: number;
  total: number;
  items: InvoiceLineItem[];
  clientName: string | null;
  clientPhone: string | null;
  clientAddress: string | null;
  status: "ISSUED" | "PAID";
  issuedAt: Date;
  paidAt: Date | null;
}

/** Join the parts of a shipping address into one display line. */
function formatAddress(address: any): string | null {
  if (!address || typeof address !== "object") return null;
  const parts = [address.street, address.city, address.governorate]
    .map((p) => (typeof p === "string" ? p.trim() : ""))
    .filter(Boolean);
  return parts.length ? parts.join(", ") : null;
}

/**
 * Build the immutable invoice payload for an order. Prices are VAT-inclusive,
 * so VAT is broken out of `order.total` (the amount charged is preserved).
 */
export function buildClientInvoiceData(
  order: OrderForInvoice,
  invoiceNumber: string,
  /** The store country's VAT % (geo_countries.vatRate); defaults to Egypt's 14. */
  vatPercentage: number = VAT_PERCENTAGE
): ClientInvoiceData {
  const { subtotal, vatAmount, total } = splitVatInclusive(
    order.total,
    vatPercentage
  );

  const items: InvoiceLineItem[] = order.orderItems.map((oi) => ({
    name: oi.item?.nameAr || oi.item?.name || "—",
    quantity: oi.quantity,
    unitPrice: toDecimal(oi.price).toNumber(),
    lineTotal: toDecimal(oi.subtotal).toNumber(),
  }));

  const shipping = toDecimal(order.shippingCost ?? 0).toNumber();
  if (shipping > 0) items.push({ name: 'الشحن', quantity: 1, unitPrice: shipping, lineTotal: shipping });

  const isPaid = order.paymentStatus === "PAID";
  const now = new Date();

  return {
    invoiceNumber,
    invoiceType: "CLIENT",
    orderId: order.id,
    userId: order.userId,
    subtotal: subtotal.toNumber(),
    platformFee: 0,
    vatAmount: vatAmount.toNumber(),
    vatPercentage,
    total: total.toNumber(),
    items,
    clientName: order.user?.name ?? null,
    clientPhone: order.user?.phone ?? null,
    clientAddress: formatAddress(order.shippingAddress),
    status: isPaid ? "PAID" : "ISSUED",
    issuedAt: now,
    paidAt: isPaid ? now : null,
  };
}

/** What a shipping invoice needs from its sub-order. */
export interface ShippingInvoiceInput {
  subOrderId: string;
  userId: string | null;
  orderNumber: string;
  deliveryFee: number;
  shippingAddress: any;
  user: { id: string; name: string | null; email: string | null; phone: string | null } | null;
}

export interface ShippingInvoiceData {
  invoiceNumber: string;
  invoiceType: "SHIPPING";
  orderId: null;
  subOrderId: string;
  userId: string | null;
  subtotal: number;
  platformFee: number;
  vatAmount: number;
  vatPercentage: number;
  total: number;
  items: InvoiceLineItem[];
  clientName: string | null;
  clientPhone: string | null;
  clientAddress: string | null;
  status: "ISSUED";
  issuedAt: Date;
  paidAt: null;
  notes: string;
}

/**
 * Build the separate shipping invoice for one shipment. The fee is paid to the
 * courier at delivery; it is linked by sub-order (orderId stays null so an
 * order can carry one per shipment next to its single CLIENT invoice).
 */
export function buildShippingInvoiceData(
  input: ShippingInvoiceInput,
  invoiceNumber: string
): ShippingInvoiceData {
  const { subtotal, vatAmount, total } = splitVatInclusive(input.deliveryFee, VAT_PERCENTAGE);
  const fee = total.toNumber();
  return {
    invoiceNumber,
    invoiceType: "SHIPPING",
    orderId: null,
    subOrderId: input.subOrderId,
    userId: input.userId,
    subtotal: subtotal.toNumber(),
    platformFee: 0,
    vatAmount: vatAmount.toNumber(),
    vatPercentage: VAT_PERCENTAGE,
    total: fee,
    items: [{ name: "مصاريف الشحن", quantity: 1, unitPrice: fee, lineTotal: fee }],
    clientName: input.user?.name ?? null,
    clientPhone: input.user?.phone ?? null,
    clientAddress: formatAddress(input.shippingAddress),
    status: "ISSUED",
    issuedAt: new Date(),
    paidAt: null,
    notes: `مصاريف شحن الطلب رقم ${input.orderNumber} — تُدفع للمندوب عند الاستلام.`,
  };
}
