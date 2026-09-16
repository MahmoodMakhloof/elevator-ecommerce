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
  invoiceNumber: string
): ClientInvoiceData {
  const { subtotal, vatAmount, total } = splitVatInclusive(
    order.total,
    VAT_PERCENTAGE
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
    vatPercentage: VAT_PERCENTAGE,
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
