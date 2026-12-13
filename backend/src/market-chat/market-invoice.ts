/**
 * Managed-market invoice (docs/OPEN_MARKET.md «الفاتورة والدفع داخل المحادثة», docs/MONEY.md §6): pure rules,
 * spec `market-invoice.spec.ts`. No Nest, no Prisma: the service applies these inside its transactions.
 *
 * Money model (single margin, MONEY.md §2): the trader's invoice total is what the trader gets, in full.
 * Montra's cut (`market.managed.commissionPercent`, default 0) is added ONCE on the customer side, on the
 * goods subtotal, through `computePlatformDues()`. The customer pays `payableTotal = traderTotal + serviceFee`
 * to Montra, which holds it and settles after receipt:
 *
 *   customer paid (payableTotal) = trader net + platform dues + refund        (always, in every path)
 */
import { randomBytes } from 'crypto';
import { computePlatformDues } from '../commissions/platform-dues';
import { Decimal, DecimalLike, eq, lt, lte, round2, toDecimal, toNumber } from '../common/money.util';
import { anonymousLabel, scanManagedText } from '../open-market/managed-market';
import { signedMediaUrl } from '../open-market/market-files';

export const INVOICE_MAX_LINES = 30;
export const INVOICE_NAME_MAX = 120;
export const INVOICE_QTY_MAX = 100_000;
export const INVOICE_PRICE_MAX = 10_000_000;
export const INVOICE_TERMS_MAX = 500;
export const INVOICE_ADDRESS_MAX = 500;
export const INVOICE_NOTE_MAX = 500;
export const INVOICE_DISPUTE_MAX = 1000;
export const INVOICE_VALID_DAYS_DEFAULT = 3;
export const INVOICE_VALID_DAYS_MAX = 30;
export const INVOICE_SHIP_PHOTOS_MAX = 3;
/** The wallet holds this currency only (same rule as every other platform charge). */
export const INVOICE_WALLET_CURRENCY = 'EGP';
/** The platform_charges kind that collects the customer's money. */
export const INVOICE_CHARGE_KIND = 'MARKET_INVOICE';

export const INVOICE_STATUSES = [
  'OPEN', //                  sent, payable
  'SUPERSEDED', //            replaced by a newer invoice
  'EXPIRED', //               validity passed unpaid
  'WITHDRAWN', //             the trader took it back
  'AWAITING_CONFIRMATION', // receipt uploaded, Montra has not confirmed yet
  'PAID', //                  Montra confirmed; it holds the money; the trader may ship
  'SHIPPED', //               the trader marked it ready / shipped
  'RECEIVED', //              customer confirmed (or auto); waiting out the hold window
  'DISPUTED', //              the customer opened a dispute; Montra decides
  'RELEASED', //              settled: the trader is credited
  'REFUNDED', //              settled: everything returned to the customer
  'SPLIT', //                 settled: shared between the two
] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

/** Money is in Montra's hands and not yet settled. */
export const HELD_STATUSES: readonly InvoiceStatus[] = ['PAID', 'SHIPPED', 'RECEIVED', 'DISPUTED'];
export const SETTLED_STATUSES: readonly InvoiceStatus[] = ['RELEASED', 'REFUNDED', 'SPLIT'];

const NEXT: Record<InvoiceStatus, readonly InvoiceStatus[]> = {
  OPEN: ['SUPERSEDED', 'EXPIRED', 'WITHDRAWN', 'AWAITING_CONFIRMATION', 'PAID'],
  AWAITING_CONFIRMATION: ['OPEN', 'PAID'],
  PAID: ['SHIPPED', 'DISPUTED', 'REFUNDED'],
  SHIPPED: ['RECEIVED', 'DISPUTED'],
  RECEIVED: ['RELEASED', 'DISPUTED'],
  DISPUTED: ['RELEASED', 'REFUNDED', 'SPLIT'],
  SUPERSEDED: [],
  EXPIRED: [],
  WITHDRAWN: [],
  RELEASED: [],
  REFUNDED: [],
  SPLIT: [],
};

export function canTransition(from: string, to: string): boolean {
  return NEXT[from as InvoiceStatus]?.includes(to as InvoiceStatus) ?? false;
}

// ── lines and figures ──────────────────────────────────────────────────────────────────────────

export interface InvoiceLineInput {
  name?: unknown;
  qty?: unknown;
  unitPrice?: unknown;
}
export interface InvoiceLine {
  name: string;
  qty: number;
  unitPrice: number;
  total: number;
}

export type LineProblem = 'NO_LINES' | 'TOO_MANY_LINES' | 'BAD_NAME' | 'BAD_QTY' | 'BAD_PRICE';

const INVISIBLE = /[​-‏‪-‮⁠﻿]/g;

/** Validates the draft lines. Names are masked like chat text (a phone number in a line name never reaches the other side). */
export function normalizeLines(raw: InvoiceLineInput[] | undefined): { lines: InvoiceLine[]; problem: LineProblem | null; kinds: string[] } {
  const list = Array.isArray(raw) ? raw : [];
  if (list.length === 0) return { lines: [], problem: 'NO_LINES', kinds: [] };
  if (list.length > INVOICE_MAX_LINES) return { lines: [], problem: 'TOO_MANY_LINES', kinds: [] };
  const lines: InvoiceLine[] = [];
  const kinds = new Set<string>();
  for (const l of list) {
    const name = String(l?.name ?? '').replace(INVISIBLE, '').replace(/\s+/g, ' ').trim();
    if (!name || name.length > INVOICE_NAME_MAX) return { lines: [], problem: 'BAD_NAME', kinds: [] };
    const qty = Number(l?.qty);
    if (!Number.isFinite(qty) || qty <= 0 || qty > INVOICE_QTY_MAX || Math.abs(Math.round(qty * 1000) - qty * 1000) > 1e-6) return { lines: [], problem: 'BAD_QTY', kinds: [] };
    const price = Number(l?.unitPrice);
    if (!Number.isFinite(price) || price <= 0 || price > INVOICE_PRICE_MAX) return { lines: [], problem: 'BAD_PRICE', kinds: [] };
    const scan = scanManagedText(name);
    scan.kinds.forEach((k) => kinds.add(k));
    const unitPrice = toNumber(round2(price));
    lines.push({ name: scan.text ?? name, qty, unitPrice, total: toNumber(round2(toDecimal(unitPrice).mul(qty))) });
  }
  return { lines, problem: null, kinds: [...kinds] };
}

export interface InvoiceFigures {
  goodsSubtotal: Decimal;
  deliveryFee: Decimal;
  /** What the trader gets. */
  traderTotal: Decimal;
  /** Montra's cut (goods × percent), through computePlatformDues. */
  serviceFee: Decimal;
  /** What the customer pays Montra. */
  payableTotal: Decimal;
}

/** The totals of an invoice. `commissionPercent` is read from the setting at issue time and frozen on the row. */
export function buildFigures(i: { lines: InvoiceLine[]; deliveryFee?: number | null; commissionPercent: number }): InvoiceFigures {
  // Line totals are rounded to cents first, so the printed lines always add up to the subtotal.
  const goods = round2(i.lines.reduce((acc, l) => acc.plus(round2(toDecimal(l.unitPrice).mul(l.qty))), toDecimal(0)));
  const delivery = round2(toDecimal(Math.max(0, Number(i.deliveryFee ?? 0) || 0)));
  const traderTotal = round2(goods.plus(delivery));
  const pct = Math.max(0, Math.min(100, Number(i.commissionPercent) || 0));
  const serviceFee = computePlatformDues(goods.mul(pct).div(100)).margin;
  return { goodsSubtotal: goods, deliveryFee: delivery, traderTotal, serviceFee, payableTotal: round2(traderTotal.plus(serviceFee)) };
}

export function newInvoiceReference(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return `MI-${Array.from(randomBytes(6), (b) => alphabet[b % alphabet.length]).join('')}`;
}

export const invoiceValidUntil = (now: Date, days?: number | null): Date => {
  const d = Math.max(1, Math.min(INVOICE_VALID_DAYS_MAX, Math.floor(Number(days) || INVOICE_VALID_DAYS_DEFAULT)));
  return new Date(now.getTime() + d * 86_400_000);
};

// ── keys ───────────────────────────────────────────────────────────────────────────────────────

/** Exactly-once keys (one business event = one key). */
export const invoiceKeys = {
  /** platform_charges.idempotencyKey: one invoice, one charge. */
  charge: (invoiceId: string) => `MARKET_INVOICE:${invoiceId}`,
  /** market_invoices.settlementKey: the conditional claim of the settlement. */
  settlement: (invoiceId: string) => `MARKET_INVOICE_SETTLE:${invoiceId}`,
  /** Wallet credit of a refund. */
  refund: (invoiceId: string) => `market-invoice-refund:${invoiceId}`,
  /** Trader ledger: the money Montra holds for the trader (−). */
  payable: (invoiceId: string) => `DEPOSIT_PAYABLE:market-invoice:${invoiceId}`,
  /** Trader ledger: Montra's dues on the invoice (+). */
  accrued: (invoiceId: string) => `ACCRUED:market-invoice:${invoiceId}`,
};

// ── settlement ─────────────────────────────────────────────────────────────────────────────────

export type Resolution = 'RELEASE' | 'REFUND' | 'PARTIAL';

export interface Split {
  toTrader: Decimal;
  platformDues: Decimal;
  refund: Decimal;
}

/**
 * How the customer's payment is shared. Invariant, for every resolution:
 *   toTrader + platformDues + refund = payableTotal   (checked; a violation throws, nothing is written)
 * RELEASE: the trader's full price + Montra's full cut. REFUND: everything back, no cut.
 * PARTIAL: the trader gets `traderAmount` (0 < x < traderTotal), Montra keeps its cut pro rata, the rest goes back.
 */
export function settlementSplit(i: { payableTotal: DecimalLike; traderTotal: DecimalLike; serviceFee: DecimalLike; resolution: Resolution; traderAmount?: DecimalLike | null }): Split {
  const payable = round2(toDecimal(i.payableTotal));
  const traderTotal = round2(toDecimal(i.traderTotal));
  const fee = round2(toDecimal(i.serviceFee));
  let toTrader: Decimal;
  let dues: Decimal;
  if (i.resolution === 'RELEASE') {
    toTrader = traderTotal;
    dues = fee;
  } else if (i.resolution === 'REFUND') {
    toTrader = toDecimal(0);
    dues = toDecimal(0);
  } else {
    const x = round2(toDecimal(i.traderAmount ?? 0));
    if (lte(x, 0) || !lt(x, traderTotal)) throw new RangeError('PARTIAL needs 0 < traderAmount < traderTotal');
    toTrader = x;
    dues = computePlatformDues(fee.mul(x).div(traderTotal)).margin;
  }
  const refund = round2(payable.minus(toTrader).minus(dues));
  if (lt(refund, 0) || !eq(toTrader.plus(dues).plus(refund), payable)) throw new RangeError('Settlement does not conserve the payment');
  return { toTrader, platformDues: dues, refund };
}

/** The status an invoice ends in for a resolution. */
export const statusForResolution = (r: Resolution): InvoiceStatus => (r === 'RELEASE' ? 'RELEASED' : r === 'REFUND' ? 'REFUNDED' : 'SPLIT');

export function validResolution(r: string): r is Resolution {
  return r === 'RELEASE' || r === 'REFUND' || r === 'PARTIAL';
}

/** When the customer's receipt is assumed. */
export const autoReceiptAt = (shippedAt: Date, days: number): Date => new Date(shippedAt.getTime() + Math.max(1, days) * 86_400_000);
/** When the trader is credited after a confirmed receipt. */
export const releaseAtFor = (receivedAt: Date, holdHours: number): Date => new Date(receivedAt.getTime() + Math.max(0, holdHours) * 3_600_000);

// ── who may do what ────────────────────────────────────────────────────────────────────────────

/** A trader may issue / revise while nothing of this thread is waiting for Montra's confirmation. */
export function canIssue(statuses: string[]): 'OK' | 'PAYMENT_PENDING' {
  return statuses.includes('AWAITING_CONFIRMATION') ? 'PAYMENT_PENDING' : 'OK';
}

/** A customer may open a dispute from payment until the trader is credited. */
export const customerMayDispute = (status: string): boolean => status === 'PAID' || status === 'SHIPPED' || status === 'RECEIVED';

// ── views ──────────────────────────────────────────────────────────────────────────────────────

export interface StoredInvoice {
  id: string;
  threadId: string;
  requestId: string;
  reference: string;
  supersedesId: string | null;
  status: string;
  currency: string;
  lineItems: unknown;
  goodsSubtotal: unknown;
  deliveryFee: unknown;
  traderTotal: unknown;
  commissionPercent: unknown;
  serviceFee: unknown;
  payableTotal: unknown;
  fulfilment: string;
  deliveryDays: number | null;
  termsNote: string | null;
  validUntil: Date;
  paymentMethod: string | null;
  deliveryAddress: string | null;
  paidAt: Date | null;
  paymentConfirmedAt: Date | null;
  shippedAt: Date | null;
  shipNote: string | null;
  shipPhotos: unknown;
  autoReceiptAt: Date | null;
  receivedAt: Date | null;
  receivedBy: string | null;
  releaseAt: Date | null;
  disputeReason: string | null;
  disputedAt: Date | null;
  resolution: string | null;
  resolutionNote: string | null;
  resolvedAt: Date | null;
  settledToTrader: unknown;
  platformDues: unknown;
  refundAmount: unknown;
  refundMethod: string | null;
  settledAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  traderId: string;
  traderUserId: string;
  customerId: string;
  chargeId: string | null;
  messageId: string | null;
}

const n = (v: unknown) => (v === null || v === undefined ? null : toNumber(v as DecimalLike));

function photosOf(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v.filter((x): x is { url: string } => !!x && typeof (x as { url?: unknown }).url === 'string').map((x) => signedMediaUrl(x.url));
}

function linesOf(v: unknown): InvoiceLine[] {
  return Array.isArray(v) ? (v as InvoiceLine[]).map((l) => ({ name: String(l.name), qty: Number(l.qty), unitPrice: Number(l.unitPrice), total: Number(l.total) })) : [];
}

export interface CustomerPaymentFacts {
  bankDetails: unknown;
  walletBalance: number;
  walletOk: boolean;
}

/** What the CUSTOMER may read about an invoice: an allow-list. No trader id/name, no trader-side figure other than the total. */
export function customerInvoiceView(
  inv: StoredInvoice,
  facts: { no: number; locale: string; payment: CustomerPaymentFacts | null; rejectionReason: string | null },
  now = new Date(),
) {
  const open = inv.status === 'OPEN';
  return {
    id: inv.id,
    threadId: inv.threadId,
    requestId: inv.requestId,
    reference: inv.reference,
    revises: inv.supersedesId !== null,
    status: inv.status,
    counterpart: anonymousLabel(facts.no, facts.locale),
    currency: inv.currency,
    lines: linesOf(inv.lineItems),
    goodsSubtotal: n(inv.goodsSubtotal),
    deliveryFee: n(inv.deliveryFee),
    // Montra's service fee, shown only when there is one.
    serviceFee: n(inv.serviceFee),
    total: n(inv.payableTotal),
    fulfilment: inv.fulfilment,
    deliveryDays: inv.deliveryDays,
    terms: inv.termsNote,
    validUntil: inv.validUntil,
    paymentMethod: inv.paymentMethod,
    deliveryAddress: inv.deliveryAddress,
    paymentRejectedReason: open ? facts.rejectionReason : null,
    paidAt: inv.paidAt,
    paymentConfirmedAt: inv.paymentConfirmedAt,
    shippedAt: inv.shippedAt,
    shipNote: inv.shipNote,
    shipPhotos: photosOf(inv.shipPhotos),
    autoReceiptAt: inv.autoReceiptAt,
    receivedAt: inv.receivedAt,
    receivedBy: inv.receivedBy,
    disputeReason: inv.disputeReason,
    disputedAt: inv.disputedAt,
    resolution: inv.resolution,
    refundAmount: SETTLED_STATUSES.includes(inv.status as InvoiceStatus) ? n(inv.refundAmount) : null,
    settledAt: inv.settledAt,
    createdAt: inv.createdAt,
    can: {
      pay: open && inv.validUntil.getTime() > now.getTime(),
      confirmReceipt: inv.status === 'SHIPPED',
      dispute: customerMayDispute(inv.status),
    },
    payment: open ? facts.payment : null,
  };
}

/**
 * What the TRADER reads: their own price in full (never Montra's cut or the customer's total), and the
 * delivery address only once Montra has confirmed the payment.
 */
export function traderInvoiceView(inv: StoredInvoice) {
  const settled = SETTLED_STATUSES.includes(inv.status as InvoiceStatus);
  const paid = HELD_STATUSES.includes(inv.status as InvoiceStatus) || settled;
  return {
    id: inv.id,
    threadId: inv.threadId,
    requestId: inv.requestId,
    reference: inv.reference,
    revises: inv.supersedesId !== null,
    status: inv.status,
    // The trader is told «awaiting Montra confirmation», never «paid», until Montra confirmed.
    awaitingMontra: inv.status === 'AWAITING_CONFIRMATION',
    currency: inv.currency,
    lines: linesOf(inv.lineItems),
    goodsSubtotal: n(inv.goodsSubtotal),
    deliveryFee: n(inv.deliveryFee),
    total: n(inv.traderTotal),
    fulfilment: inv.fulfilment,
    deliveryDays: inv.deliveryDays,
    terms: inv.termsNote,
    validUntil: inv.validUntil,
    paymentConfirmedAt: paid ? inv.paymentConfirmedAt : null,
    deliveryAddress: paid ? inv.deliveryAddress : null,
    shippedAt: inv.shippedAt,
    shipNote: inv.shipNote,
    shipPhotos: photosOf(inv.shipPhotos),
    autoReceiptAt: inv.autoReceiptAt,
    receivedAt: inv.receivedAt,
    receivedBy: inv.receivedBy,
    releaseAt: inv.releaseAt,
    disputeReason: inv.disputeReason,
    disputedAt: inv.disputedAt,
    resolution: inv.resolution,
    // What the trader is owed / was credited: his own price (or the partial amount), never Montra's figures.
    netToTrader: settled ? n(inv.settledToTrader) : n(inv.traderTotal),
    settledAt: inv.settledAt,
    createdAt: inv.createdAt,
    can: {
      withdraw: inv.status === 'OPEN',
      ship: inv.status === 'PAID',
    },
  };
}

/** The admin reads everything, including who the parties are (ids; names are joined by the service). */
export function adminInvoiceView(inv: StoredInvoice) {
  return {
    ...traderInvoiceView(inv),
    paymentMethod: inv.paymentMethod,
    deliveryAddress: inv.deliveryAddress,
    traderId: inv.traderId,
    traderUserId: inv.traderUserId,
    customerId: inv.customerId,
    chargeId: inv.chargeId,
    commissionPercent: n(inv.commissionPercent),
    serviceFee: n(inv.serviceFee),
    traderTotal: n(inv.traderTotal),
    payableTotal: n(inv.payableTotal),
    settledToTrader: n(inv.settledToTrader),
    platformDues: n(inv.platformDues),
    refundAmount: n(inv.refundAmount),
    refundMethod: inv.refundMethod,
    resolutionNote: inv.resolutionNote,
    paidAt: inv.paidAt,
    disputeReason: inv.disputeReason,
  };
}
