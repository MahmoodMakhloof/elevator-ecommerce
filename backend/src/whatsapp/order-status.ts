/**
 * Pure order-status wording for WhatsApp: what a customer sees when they ask
 * "طلبي فين؟" and the proactive milestone messages. Money facts come from
 * order-payment.util (no cash-on-delivery assumptions live here).
 */
import { orderStatusAr } from '../common/status-ar';
import { amountDueOnDelivery, collectsCashOnDelivery } from '../orders/order-payment.util';
import { DecimalLike } from '../common/money.util';

export type OrderMilestone = 'CONFIRMED' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED' | 'DELIVERY_FAILED';

export interface OrderStatusFields {
  orderNumber: string;
  status: string;
  paymentStatus?: string | null;
  paymentMethod?: string | null;
  depositStatus?: string | null;
  depositPercent?: DecimalLike | null;
  depositAmount?: DecimalLike | null;
  walletPaidAmount?: DecimalLike | null;
  paymentReceiptRejectedReason?: string | null;
  total: DecimalLike;
  /** Shipments, to name the shipping fee the courier collects (optional). */
  subOrders?: Array<{ status: string; deliveryFee?: DecimalLike | null }> | null;
}

const PAID_DEPOSIT = new Set(['CONFIRMED', 'SETTLED', 'WAIVED']);

function paymentApproved(o: OrderStatusFields): boolean {
  return o.paymentStatus === 'PAID' || PAID_DEPOSIT.has(String(o.depositStatus ?? ''));
}

/** The latest milestone worth a message, or null (nothing to announce yet). */
export function orderMilestone(o: Pick<OrderStatusFields, 'status' | 'paymentStatus' | 'depositStatus'>): OrderMilestone | null {
  switch (o.status) {
    case 'CANCELLED':
      return 'CANCELLED';
    case 'DELIVERED':
      return 'DELIVERED';
    case 'DELIVERY_FAILED':
      return 'DELIVERY_FAILED';
    case 'SHIPPED':
      return 'SHIPPED';
    case 'CONFIRMED':
    case 'PROCESSING':
      return 'CONFIRMED';
    default:
      return paymentApproved(o as OrderStatusFields) ? 'CONFIRMED' : null;
  }
}

const money = (n: number) => `${n.toLocaleString('en-US', { maximumFractionDigits: 2 })} ج.م`;

/** Shipping is billed on its own invoice and paid to the courier, never part of the door balance above. */
const SHIPPING_NOTE = '+ مصاريف الشحن بفاتورة منفصلة عند الاستلام';

/** Shipments whose fee is still owed to the courier: not cancelled, not yet delivered. */
const SETTLED_SHIPMENT = new Set(['CANCELLED', 'DELIVERED', 'CASH_RECEIVED']);

/**
 * Summed shipping fee of the live shipments, or null when it cannot be named
 * (no shipment data, or a live shipment not priced yet).
 */
function knownShippingFee(o: OrderStatusFields): number | null {
  if (!o.subOrders?.length) return null;
  const live = o.subOrders.filter((so) => !SETTLED_SHIPMENT.has(so.status));
  if (!live.length || live.some((so) => so.deliveryFee == null)) return null;
  const sum = live.reduce((acc, so) => acc + Number(so.deliveryFee!.toString()), 0);
  return Number.isFinite(sum) && sum > 0 ? Math.round(sum * 100) / 100 : null;
}

/** «+ مصاريف الشحن [X ج.م] بفاتورة منفصلة عند الاستلام» */
function shippingNote(o: OrderStatusFields): string {
  const fee = knownShippingFee(o);
  return fee == null ? SHIPPING_NOTE : `+ مصاريف الشحن ${money(fee)} بفاتورة منفصلة عند الاستلام`;
}

/** Fully prepaid: the only thing at the door is the courier's shipping fee. */
function payCourierShipping(o: OrderStatusFields): string {
  const fee = knownShippingFee(o);
  return `هتدفع مصاريف الشحن${fee == null ? '' : ` ${money(fee)}`} للمندوب بفاتورة منفصلة عند الاستلام`;
}

/** Balance the customer hands over at delivery: only a deposit order has one. */
function dueAtDoor(o: OrderStatusFields): number {
  if (!collectsCashOnDelivery({ ...o, paymentMethod: o.paymentMethod ?? null })) return 0;
  const n = Number(amountDueOnDelivery({ ...o, paymentMethod: o.paymentMethod ?? null }).toString());
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/** Arabic status as the customer understands it (payment first while it is open). */
export function orderStatusLabelAr(o: OrderStatusFields): string {
  if (o.status === 'PENDING') {
    if (o.depositStatus === 'PENDING') return 'مستني الدفع';
    if (o.depositStatus === 'RECEIPT_SUBMITTED') return 'الإيصال تحت المراجعة';
    if (paymentApproved(o)) return 'اتأكد';
  }
  return orderStatusAr(o.status);
}

/** The one thing the customer should do or expect next; null when nothing is left. */
export function orderNextStepAr(o: OrderStatusFields): string | null {
  if (o.status === 'CANCELLED' || o.status === 'DELIVERED') return null;
  if (o.status === 'DELIVERY_FAILED') return 'التسليم ماتمّش، وفريقنا هيتواصل معاك نحدد ميعاد تاني.';
  if (o.depositStatus === 'PENDING') {
    return o.paymentReceiptRejectedReason
      ? 'الإيصال اللي بعته اترفض — ارفع إيصال تحويل جديد من صفحة الطلب.'
      : 'حوّل المبلغ وارفع إيصال التحويل من صفحة الطلب.';
  }
  if (o.depositStatus === 'RECEIPT_SUBMITTED') return 'الإيصال وصلنا وبنراجعه، وهنبلغك أول ما يتأكد.';
  const due = dueAtDoor(o);
  if (o.status === 'SHIPPED') {
    return due > 0
      ? `الطلب في الطريق ليك، وهتدفع الباقي ${money(due)} عند الاستلام (${shippingNote(o)}).`
      : `الطلب في الطريق ليك — ${payCourierShipping(o)}.`;
  }
  return 'بنجهّز طلبك دلوقتي.';
}

export function customerOrderLink(clientUrl: string, orderId: string): string {
  return `${clientUrl.replace(/\/+$/, '')}/orders/${encodeURIComponent(orderId)}`;
}

/** Proactive milestone message. One short paragraph and one link, always ours. */
export function formatOrderMilestone(
  milestone: OrderMilestone,
  o: OrderStatusFields & { id: string },
  clientUrl: string,
): string {
  const ref = `*${o.orderNumber}*`;
  const due = dueAtDoor(o);
  const head: Record<OrderMilestone, string> = {
    CONFIRMED: `✅ طلبك ${ref} اتأكد وبنجهّزه.`,
    SHIPPED:
      due > 0
        ? `🚚 طلبك ${ref} اتشحن. جهّز الباقي ${money(due)} للدفع عند الاستلام (${shippingNote(o)}).`
        : `🚚 طلبك ${ref} اتشحن وفي الطريق ليك — ${payCourierShipping(o)}.`,
    DELIVERED: `📦 طلبك ${ref} اتسلّم. شكراً إنك اخترت مونترا!`,
    CANCELLED: `❌ طلبك ${ref} اتلغى. لو ليك أي استفسار ابعت "موظف".`,
    DELIVERY_FAILED: `⚠️ ماقدرناش نسلّم طلبك ${ref}. فريقنا هيتواصل معاك.`,
  };
  return [head[milestone], `التفاصيل: ${customerOrderLink(clientUrl, o.id)}`, 'لإيقاف الإشعارات ابعت "إيقاف".'].join('\n');
}
