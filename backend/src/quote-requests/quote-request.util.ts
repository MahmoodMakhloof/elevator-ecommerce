import { createHash, randomBytes, randomInt } from 'crypto';
import { QuoteRequestStatus } from '@prisma/client';

/** No 0/O or 1/I: the reference is read out over the phone. */
const REF_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function newQuoteReference(): string {
  let code = '';
  for (let i = 0; i < 6; i++) code += REF_ALPHABET[randomInt(REF_ALPHABET.length)];
  return `QR-${code}`;
}

/** The customer's private link token; only its hash is stored. */
export function newAccessToken(): string {
  return randomBytes(24).toString('base64url');
}

export function hashAccessToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

/** "qr-ab12cd", " QR AB12CD " → "QR-AB12CD". */
export function normaliseReference(raw: string): string {
  const code = raw.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^QR/, '');
  return `QR-${code}`;
}

/** Where the team may move a request by hand. Customer accept/decline is separate. */
const ADMIN_TRANSITIONS: Record<QuoteRequestStatus, QuoteRequestStatus[]> = {
  NEW: ['CANCELLED'],
  // Accepted on the phone on the customer's behalf.
  QUOTED: ['ACCEPTED', 'CANCELLED'],
  ACCEPTED: ['PREPARING', 'CANCELLED'],
  DECLINED: [],
  PREPARING: ['SHIPPED', 'CANCELLED'],
  SHIPPED: ['DELIVERED'],
  DELIVERED: [],
  CANCELLED: [],
};

export function canAdminMove(from: QuoteRequestStatus, to: QuoteRequestStatus): boolean {
  return ADMIN_TRANSITIONS[from].includes(to);
}

/** The team can (re-)price until the customer has accepted. */
export const PRICEABLE: QuoteRequestStatus[] = ['NEW', 'QUOTED', 'DECLINED'];

/** Statuses where the order is on and payment can be recorded. */
export const ORDER_STATUSES: QuoteRequestStatus[] = ['ACCEPTED', 'PREPARING', 'SHIPPED', 'DELIVERED'];

export interface PricedLine {
  quantity: number;
  unitPrice: number | null;
  unitCost: number | null;
}

const cents = (n: number) => Math.round(n * 100);
const fromCents = (c: number) => c / 100;

/**
 * Totals of a quote, in EGP with exact cents. `margin` is markup over the
 * known cost (same formula as project quotes) over the lines that have a
 * cost; null when no line has one.
 */
export function quoteTotals(lines: PricedLine[], shippingFee: number | null) {
  let subtotal = 0;
  let priced = 0;
  let costed = 0;
  let costedRevenue = 0;
  for (const l of lines) {
    if (l.unitPrice == null) continue;
    priced++;
    subtotal += cents(l.unitPrice) * l.quantity;
    if (l.unitCost != null) {
      costed += cents(l.unitCost) * l.quantity;
      costedRevenue += cents(l.unitPrice) * l.quantity;
    }
  }
  const shipping = shippingFee == null ? 0 : cents(shippingFee);
  const hasCost = lines.some((l) => l.unitPrice != null && l.unitCost != null);
  return {
    subtotal: fromCents(subtotal),
    shippingFee: fromCents(shipping),
    total: fromCents(subtotal + shipping),
    complete: priced === lines.length && lines.length > 0,
    cost: hasCost ? fromCents(costed) : null,
    profit: hasCost ? fromCents(costedRevenue - costed) : null,
    marginPercent: hasCost && costed > 0 ? ((costedRevenue - costed) / costed) * 100 : hasCost ? 100 : null,
  };
}

export function formatEgp(n: number): string {
  return `${n.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} ج.م`;
}

export interface QuoteMessageInput {
  contactName: string;
  reference: string;
  lines: { name: string; quantity: number; unitPrice: number }[];
  shippingFee: number;
  total: number;
  deliveryDays: number | null;
  validUntil: Date | null;
  customerNote: string | null;
  link: string;
}

/** The quote as a WhatsApp message (sent by the outbox, or by hand via wa.me). */
export function quoteMessage(q: QuoteMessageInput): string {
  const firstName = q.contactName.trim().split(/\s+/)[0] || q.contactName;
  const lines = q.lines.map((l) => `• ${l.name} × ${l.quantity} = ${formatEgp(l.unitPrice * l.quantity)}`);
  const out = [
    `أهلاً ${firstName} 👋`,
    `عرض سعر طلبك ${q.reference} من مونترا جاهز:`,
    '',
    ...lines,
    '',
    `الشحن: ${q.shippingFee > 0 ? formatEgp(q.shippingFee) : 'مجاني'}`,
    `الإجمالي: ${formatEgp(q.total)}`,
  ];
  if (q.deliveryDays != null) out.push(`التوصيل خلال ${q.deliveryDays} يوم`);
  if (q.validUntil) {
    const d = q.validUntil.toLocaleDateString('ar-EG', { day: 'numeric', month: 'long', timeZone: 'Africa/Cairo' });
    out.push(`العرض ساري لحد ${d}`);
  }
  if (q.customerNote) out.push('', q.customerNote);
  out.push('', `للموافقة على العرض أو رفضه: ${q.link}`);
  return out.join('\n');
}

/** wa.me wants the number as international digits. */
export function whatsappDigits(egyptianMobile: string): string {
  return `20${egyptianMobile.replace(/^0/, '')}`;
}
