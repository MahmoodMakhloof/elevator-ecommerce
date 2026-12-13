/**
 * Managed market mode (docs/OPEN_MARKET.md «وضع السوق»): pure rules, spec `managed-market.spec.ts`.
 *
 * OPEN (the default): traders are visible, the customer contacts them. MANAGED: the customer sees every
 * trader offer as a «مونترا» offer at the trader's price + the country margin, orders through Montra and
 * pays Montra; Montra owes the trader the trader's own price once the goods are delivered.
 *
 * The mode is stamped on the request when it is created (`PartRequest.mode`), so flipping the setting never
 * changes a request already in flight. The money rule is the concierge one (`priceConciergeOffer`): the
 * sell price is `cost × (1 + margin%)` rounded to the country's minor units; cost and margin are admin-only.
 */
import type { MarketMode, MarketSettings } from './market-phase';
import { priceConciergeOffer, type ConciergePricing, type ConciergePricingError, defaultMarginPercent } from './concierge-offers';

export const MANAGED_PAYMENT_STATUSES = ['UNPAID', 'PAID', 'VOID'] as const;
export type ManagedPaymentStatus = (typeof MANAGED_PAYMENT_STATUSES)[number];

/** Which mode applies to a NEW request in this country. Anything but an explicit MANAGED is OPEN. */
export function resolveMarketMode(s: Pick<MarketSettings, 'mode'>, countryCode: string): MarketMode {
  return s.mode?.[countryCode.toUpperCase()] === 'MANAGED' ? 'MANAGED' : 'OPEN';
}

/** The mode a stored request carries (rows from before the column read as OPEN). */
export function requestMode(r: { mode?: string | null }): MarketMode {
  return r.mode === 'MANAGED' ? 'MANAGED' : 'OPEN';
}

/**
 * A managed offer: a trader's own offer on a MANAGED request, shown to the customer as Montra's.
 * (A manual concierge offer is `source: CONCIERGE` and keeps its own flow in both modes.)
 */
export function isManagedOffer(o: { source?: string | null; montraBranded?: boolean | null }): boolean {
  return o.montraBranded === true && o.source !== 'CONCIERGE';
}

/** Customer-facing price of a managed offer: the concierge rule, margin from the country setting. */
export function priceManagedOffer(
  s: Pick<MarketSettings, 'conciergeMarginPercent'>,
  countryCode: string,
  traderPrice: number,
  decimals: number,
): ConciergePricing | { ok: false; code: ConciergePricingError } {
  return priceConciergeOffer({
    display: 'MONTRA',
    price: traderPrice,
    defaultPercent: defaultMarginPercent(s, countryCode),
    decimals,
  });
}

/** The offer columns of a managed offer: customer price on `minPrice`/`options`, trader price in the admin-only cost columns. */
export function managedOfferColumns(priced: ConciergePricing, singleOptionLabel = '') {
  return {
    options: [{ label: singleOptionLabel, price: priced.price }],
    minPrice: priced.price,
    montraBranded: true,
    costAmount: priced.cost,
    sellAmount: priced.sell,
    marginAmount: priced.margin,
  };
}

/** Exactly-once issue key of the customer's invoice for one (deal, offer); `seq` counts the deal's earlier invoices (a switched offer is a new invoice). */
export const managedChargeKey = (dealId: string, offerId: string, seq: number) => `MANAGED_DEAL:${dealId}:${offerId}:${seq}`;

/** Maps the platform charge status to what the customer and the admin read on the deal. */
export function paymentView(charge: { status: string; method?: string | null; rejectionReason?: string | null } | null): {
  status: 'UNPAID' | 'RECEIPT_SUBMITTED' | 'PAID' | 'VOID';
  method: string | null;
  rejectionReason: string | null;
} {
  if (!charge) return { status: 'UNPAID', method: null, rejectionReason: null };
  const status = charge.status === 'CONFIRMED' ? 'PAID' : charge.status === 'RECEIPT_SUBMITTED' ? 'RECEIPT_SUBMITTED' : charge.status === 'PENDING' ? 'UNPAID' : 'VOID';
  return { status, method: charge.method ?? null, rejectionReason: charge.rejectionReason ?? null };
}

export type ManagedMoveError = 'PAYMENT_REQUIRED' | 'NOT_MANAGED';

/**
 * Montra picks the goods up / delivers them only against money it has: PICKED_UP and DELIVERED need the
 * customer's payment confirmed. Cancelling is always allowed (a paid deal is then flagged for a refund).
 */
export function managedMoveBlocked(deal: { managed?: boolean | null; paymentStatus?: string | null }, to: string): ManagedMoveError | null {
  if (!deal.managed) return null;
  if ((to === 'PICKED_UP' || to === 'DELIVERED') && deal.paymentStatus !== 'PAID') return 'PAYMENT_REQUIRED';
  return null;
}

/** A cancelled deal that was paid: the money must go back to the customer (admin-handled, shown in the queue). */
export function refundDue(deal: { managed?: boolean | null; paymentStatus?: string | null; fulfilmentStatus?: string | null }): boolean {
  return deal.managed === true && deal.paymentStatus === 'PAID' && deal.fulfilmentStatus === 'CANCELLED';
}

/** What the TRADER may read about a managed deal: their own price, where it stands, never the customer's price or margin. */
export function traderManagedDealView(d: {
  fulfilmentStatus: string | null;
  paymentStatus: string | null;
  costAmount: unknown;
  currency: string | null;
  payableBookedAt: Date | null;
}) {
  return {
    managed: true as const,
    fulfilmentStatus: d.fulfilmentStatus,
    // Montra has the customer's money (the trader may prepare the goods) — never how much was charged.
    customerPaid: d.paymentStatus === 'PAID',
    amount: d.costAmount == null ? null : Number(d.costAmount),
    currency: d.currency,
    // «مستحقاتك»: booked on delivery, then paid out by Montra from the supplier payables page.
    payable: d.payableBookedAt ? ('BOOKED' as const) : d.fulfilmentStatus === 'CANCELLED' ? ('NONE' as const) : ('PENDING_DELIVERY' as const),
  };
}
