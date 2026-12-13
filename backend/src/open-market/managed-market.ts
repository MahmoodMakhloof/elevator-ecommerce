/**
 * Managed market mode (docs/OPEN_MARKET.md «وضع السوق»): pure rules, spec `managed-market.spec.ts`.
 *
 * OPEN (the default): traders are visible, the customer taps «تواصل» and gets their numbers.
 * MANAGED: the customer sees every offer's content (price, delivery, warranty…) under an anonymous
 * per-request label «تاجر #N», never who the trader is, and talks to them in the in-app chat
 * (`market-chat/`), which masks phone numbers and links. Montra does not re-price anything here:
 * the trader's own price is the offer's price (payment and settlement arrive in PR 2).
 *
 * The mode is stamped on the request when it is created or published (`PartRequest.mode`), so
 * flipping the setting never changes a request already in flight.
 */
import type { MarketMode, MarketSettings } from './market-phase';
import { scanContacts, type ContactKind } from './contact-mask';

/** Which mode applies to a NEW request in this country. Anything but an explicit MANAGED is OPEN. */
export function resolveMarketMode(s: Pick<MarketSettings, 'mode'>, countryCode: string): MarketMode {
  return s.mode?.[countryCode.toUpperCase()] === 'MANAGED' ? 'MANAGED' : 'OPEN';
}

/** The mode a stored request carries (rows from before the column read as OPEN). */
export function requestMode(r: { mode?: string | null }): MarketMode {
  return r.mode === 'MANAGED' ? 'MANAGED' : 'OPEN';
}

/** Whether a managed request has a chat now (the chat switch is on). */
export function chatOpenFor(s: Pick<MarketSettings, 'chatEnabled'>, request: { mode?: string | null }): boolean {
  return requestMode(request) === 'MANAGED' && s.chatEnabled !== false;
}

/**
 * The anonymous number of each offer on a request: 1 for the first offer ever made on it, 2 for the
 * next… ordered by creation time (id breaks ties). Counted over EVERY offer the request ever got
 * (withdrawn, expired, hidden too), so a label never moves when another offer comes or goes.
 */
export function anonymousNumbers(offers: Array<{ id: string; createdAt: Date | string }>): Map<string, number> {
  const sorted = [...offers].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime() || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return new Map(sorted.map((o, i) => [o.id, i + 1]));
}

/** «تاجر #3» / "Trader #3". */
export function anonymousLabel(n: number, locale: string): string {
  return locale === 'en' ? `Trader #${n}` : `تاجر #${n}`;
}

export interface ManagedTextScan {
  text: string | null;
  masked: boolean;
  kinds: ContactKind[];
}

/** Strict masking of one free-text field of a managed offer / message. */
export function scanManagedText(v: string | null | undefined): ManagedTextScan {
  if (!v) return { text: v ?? null, masked: false, kinds: [] };
  const r = scanContacts(v, { strict: true });
  return { text: r.text, masked: r.masked, kinds: r.kinds };
}

const maskStr = (v: string | null | undefined) => scanManagedText(v).text;

type Options = Array<{ label: string; price: number }>;

/** Every contact kind found in the free text of an offer (note, origin, option labels, line notes). Used to record attempts on write. */
export function offerContactKinds(o: { note?: string | null; origin?: string | null; options?: unknown; lineItems?: unknown }): ContactKind[] {
  const kinds = new Set<ContactKind>();
  const add = (v: string | null | undefined) => scanManagedText(v).kinds.forEach((k) => kinds.add(k));
  add(o.note);
  add(o.origin);
  if (Array.isArray(o.options)) for (const op of o.options as Options) add(op?.label);
  if (Array.isArray(o.lineItems)) for (const li of o.lineItems as Array<{ note?: string | null }>) add(li?.note);
  return [...kinds];
}

/** What a trader row says about itself that may be shown without identifying it: only «موثّق». */
export interface AnonTraderFacts {
  isVerified?: boolean | null;
}

/**
 * ONE offer as the CUSTOMER of a MANAGED request may read it: an allow-list, so a field added to
 * PartOffer later can never leak. Price, delivery, warranty, masked text — no trader id, name, logo,
 * rating, region, distance, file, contact, ranking hint or Montra-internal column.
 */
export function managedOfferView(
  o: {
    id: string;
    requestId: string;
    status: string;
    options: unknown;
    minPrice: unknown;
    currency: string | null;
    origin: string | null;
    warrantyMonths: number | null;
    deliveryDays: number | null;
    note: string | null;
    validUntil: Date | string;
    lineItems: unknown;
    proPrice?: boolean | null;
    priceUpdatedAt: Date | string | null;
    createdAt: Date | string;
    updatedAt: Date | string;
  },
  facts: {
    no: number;
    locale: string;
    trader: AnonTraderFacts | null;
    previousMinPrice: number | null;
    figures: { total: number; linesSum: number | null; discount: number; coverage: { priced: number; of: number; full: boolean } };
    thread: { id: string; unread: number; lastMessageAt: Date | null } | null;
    chatOpen: boolean;
    lineItems: Array<Record<string, unknown>> | null;
  },
) {
  const options = Array.isArray(o.options) ? (o.options as Options).map((op) => ({ label: maskStr(op.label) ?? '', price: op.price })) : [];
  const lineItems = facts.lineItems
    ? facts.lineItems.map((li) => ({ ...li, note: typeof li.note === 'string' ? maskStr(li.note) : li.note ?? null }))
    : null;
  return {
    id: o.id,
    requestId: o.requestId,
    managed: true as const,
    status: o.status,
    anonymousNo: facts.no,
    anonymousLabel: anonymousLabel(facts.no, facts.locale),
    // Only a boolean: the trader's identity can't be recovered from "verified or not".
    verified: !!facts.trader?.isVerified,
    options,
    minPrice: o.minPrice,
    currency: o.currency,
    origin: maskStr(o.origin),
    warrantyMonths: o.warrantyMonths,
    deliveryDays: o.deliveryDays,
    note: maskStr(o.note),
    validUntil: o.validUntil,
    lineItems,
    proPrice: !!o.proPrice,
    priceUpdatedAt: o.priceUpdatedAt,
    previousMinPrice: facts.previousMinPrice,
    createdAt: o.createdAt,
    updatedAt: o.updatedAt,
    ...facts.figures,
    chatOpen: facts.chatOpen,
    thread: facts.thread,
    // Nothing to reveal in this mode (409 MANAGED_NO_CONTACT): the UI reads these instead.
    contacted: false,
    contact: null,
  };
}

/** Recursively checks that a customer payload carries none of these values (e2e + unit leak scan). */
export function findLeaks(payload: unknown, secrets: Array<string | null | undefined>): string[] {
  const hay = JSON.stringify(payload ?? null).toLowerCase();
  return secrets.filter((s): s is string => !!s && s.length >= 3).filter((s) => hay.includes(s.toLowerCase()));
}
