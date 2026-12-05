/**
 * Offer form state ↔ API (PUT /trader/market/requests/:id/offer). Pure so the
 * validation rules match the backend (open-market.dto) in one place: prices
 * per request line (a single-part request is one line; the legacy several
 * «options» per offer are no longer sent — the backend keeps accepting them
 * from old app versions), price > 0 in the request country's currency,
 * warranty 0–120 months, delivery 0–365 days, note ≤ 2000, validity ≤ 7 days.
 */

import {
  type MyOffer,
  type MarketFileRef,
  type OfferLineInput,
  type RequestLine,
  type SubmitOfferInput,
  type TFunction,
  type TraderMarketRequest,
} from '@montra/core';
import { parseDecimal, parseWhole } from '../shared/format';

export type AgentChoice = 'unset' | 'yes' | 'no';

export const VALIDITY_OPTIONS = [
  { hours: 24, key: 'hours24' },
  { hours: 48, key: 'hours48' },
  { hours: 72, key: 'days3' },
  { hours: 168, key: 'days7' },
] as const;

export const MAX_WARRANTY_MONTHS = 120;
export const MAX_DELIVERY_DAYS = 365;

/** One request line's price (multi-line requests). Empty price = not priced (partial offer). */
export interface LinePriceRow {
  price: string;
  alternative: boolean;
  note: string;
  lead: string;
}

export interface OfferFormState {
  /** Keyed by line number. */
  linePrices: Record<string, LinePriceRow>;
  /** '' = the sum of the priced lines; a lower value is a bundle discount. */
  total: string;
  /** The offer's file (at most MAX_OFFER_FILES): kept on update, picked with OfferFile. */
  attachments: MarketFileRef[];
  agent: AgentChoice;
  origin: string;
  warranty: string;
  delivery: string;
  note: string;
  validHours: number;
  /** «سعر PRO»: sent only when the request allows it (`proPriceAllowed`). */
  pro: boolean;
}

/** Picks the validity chip closest to what the current offer has left (default 24 h). */
function validityFrom(offer: MyOffer | null): number {
  if (!offer?.validUntil) return 24;
  const left = (new Date(offer.validUntil).getTime() - Date.now()) / 3_600_000;
  const match = VALIDITY_OPTIONS.find((v) => left <= v.hours + 1);
  return match?.hours ?? 24;
}

export const MAX_LEAD_DAYS = 365;

const emptyLine = (): LinePriceRow => ({ price: '', alternative: false, note: '', lead: '' });

/** The request's lines; an old API without `lines` reads as one line (title × quantity). */
export function requestLinesOf(request: TraderMarketRequest): RequestLine[] {
  if (request.lines?.length) return request.lines;
  return [
    { no: 1, kind: 'PART', name: request.title, quantity: request.quantity || 1, unit: null, brand: request.brand, partNumber: null, notes: null, images: [], categoryId: request.category?.id ?? null } as RequestLine,
  ];
}

function lineState(request: TraderMarketRequest, o: MyOffer | null) {
  const lines = requestLinesOf(request);
  const linePrices: Record<string, LinePriceRow> = {};
  for (const l of lines) linePrices[String(l.no)] = emptyLine();
  // A legacy «options» offer on a one-line request: its cheapest price ÷ quantity becomes the unit price.
  if (o && !o.lineItems?.length && lines.length === 1) {
    const prices = (o.options?.length ? o.options.map((x) => Number(x.price)) : [Number(o.minPrice)]).filter((n) => n > 0);
    if (prices.length) linePrices['1'] = { ...emptyLine(), price: String(Math.round((Math.min(...prices) / Math.max(1, lines[0].quantity)) * 10 ** request.country.currencyDecimals) / 10 ** request.country.currencyDecimals) };
  }
  for (const i of o?.lineItems ?? []) {
    linePrices[String(i.line)] = {
      price: String(i.unitPrice),
      alternative: !!i.alternative,
      note: i.note ?? '',
      lead: i.leadTimeDays != null ? String(i.leadTimeDays) : '',
    };
  }
  const discounted = o?.lineItems && o.discount && o.discount > 0;
  return {
    linePrices,
    total: discounted ? String(o!.total ?? Number(o!.minPrice)) : '',
    attachments: o?.attachment ? [o.attachment] : [],
  };
}

/** Sum of unit price × line quantity over the priced lines, in the currency's minor units. */
export function linesSum(state: OfferFormState, lines: RequestLine[], decimals: number): number {
  const f = 10 ** decimals;
  let sum = 0;
  for (const l of lines) {
    const p = parseDecimal(state.linePrices[String(l.no)]?.price ?? '');
    if (Number.isFinite(p) && p > 0) sum += Math.round(p * f) / f * l.quantity;
  }
  return Math.round(sum * f) / f;
}

/** Prefills from my active offer; "agent only" requests default the agent answer to yes. */
export function initialState(request: TraderMarketRequest): OfferFormState {
  const o = request.myOffer && request.myOffer.status === 'ACTIVE' ? request.myOffer : null;
  if (o) {
    return {
      ...lineState(request, o),
      agent: o.isAgent === true ? 'yes' : o.isAgent === false ? 'no' : 'unset',
      origin: o.origin ?? '',
      warranty: o.warrantyMonths != null ? String(o.warrantyMonths) : '',
      delivery: o.deliveryDays != null ? String(o.deliveryDays) : '',
      note: o.note ?? '',
      validHours: validityFrom(o),
      pro: o.proPrice === true,
    };
  }
  return {
    ...lineState(request, null),
    agent: request.specs?.agentOnly ? 'yes' : 'unset',
    origin: '',
    warranty: '',
    delivery: '',
    note: '',
    validHours: 24,
    pro: false,
  };
}

export interface OfferErrors {
  prices?: string;
  /** Keyed by line number. */
  lineErrors?: Record<string, string>;
  total?: string;
  warranty?: string;
  delivery?: string;
}

export type BuildResult = { ok: true; input: SubmitOfferInput } | { ok: false; errors: OfferErrors };

function decimalsOf(text: string): number {
  const i = text.indexOf('.');
  return i < 0 ? 0 : text.length - i - 1;
}

/** Per-line prices + total (multi-line requests): any subset of lines, total ≤ their sum. */
function buildLines(state: OfferFormState, lines: RequestLine[], currency: string, decimals: number, t: TFunction, errors: OfferErrors) {
  const lineErrors: Record<string, string> = {};
  const out: OfferLineInput[] = [];
  for (const l of lines) {
    const row = state.linePrices[String(l.no)];
    const text = row?.price.trim() ?? '';
    if (!row || !text) continue;
    const price = parseDecimal(text);
    const lead = row.lead.trim() ? parseWhole(row.lead, MAX_LEAD_DAYS) : undefined;
    if (!Number.isFinite(price) || price <= 0) lineErrors[l.no] = t('trader.offer.priceInvalid');
    else if (decimalsOf(text.replace(',', '.')) > decimals) lineErrors[l.no] = t('trader.offer.tooManyDecimals', { currency, decimals });
    else if (lead !== undefined && Number.isNaN(lead)) lineErrors[l.no] = t('trader.offer.numberInvalid', { max: MAX_LEAD_DAYS });
    else {
      out.push({
        line: l.no,
        unitPrice: price,
        ...(row.alternative ? { alternative: true } : {}),
        ...(row.note.trim() ? { note: row.note.trim().slice(0, 300) } : {}),
        ...(lead !== undefined ? { leadTimeDays: lead } : {}),
      });
    }
  }
  if (Object.keys(lineErrors).length) errors.lineErrors = lineErrors;
  else if (!out.length) errors.prices = t('trader.offer.priceRequired');
  let total: number | undefined;
  if (state.total.trim() && out.length) {
    const sum = linesSum(state, lines, decimals);
    total = parseDecimal(state.total);
    if (!Number.isFinite(total) || total <= 0) errors.total = t('trader.offer.priceInvalid');
    else if (total > sum) errors.total = t('trader.lines.totalAboveSum');
    else if (total === sum) total = undefined;
  }
  return { lines: out, total };
}

export function buildOffer(
  state: OfferFormState,
  currency: string,
  decimals: number,
  t: TFunction,
  now = Date.now(),
  requestLines: RequestLine[] = [],
  opts: { proAllowed?: boolean } = {},
): BuildResult {
  const errors: OfferErrors = {};
  const priced = buildLines(state, requestLines, currency, decimals, t, errors);

  const warranty = state.warranty.trim() ? parseWhole(state.warranty, MAX_WARRANTY_MONTHS) : undefined;
  if (warranty !== undefined && Number.isNaN(warranty)) errors.warranty = t('trader.offer.numberInvalid', { max: MAX_WARRANTY_MONTHS });
  const delivery = state.delivery.trim() ? parseWhole(state.delivery, MAX_DELIVERY_DAYS) : undefined;
  if (delivery !== undefined && Number.isNaN(delivery)) errors.delivery = t('trader.offer.numberInvalid', { max: MAX_DELIVERY_DAYS });

  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    input: {
      lines: priced.lines,
      ...(priced.total !== undefined ? { total: priced.total } : {}),
      // Always sent: [] removes the offer file, omitted would keep it (backend PUT rule).
      attachments: state.attachments.map((f) => f.url),
      isAgent: state.agent === 'unset' ? undefined : state.agent === 'yes',
      origin: state.origin.trim() || undefined,
      warrantyMonths: warranty,
      deliveryDays: delivery,
      note: state.note.trim() || undefined,
      validUntil: new Date(now + state.validHours * 3_600_000).toISOString(),
      ...(opts.proAllowed ? { proPrice: state.pro } : {}),
    },
  };
}

/**
 * What the customer will see as the offer total: the trader's lowered total when
 * it is a valid discount, otherwise the sum of the priced lines (0 = nothing priced).
 */
export function offerTotal(state: OfferFormState, lines: RequestLine[], decimals: number): number {
  const sum = linesSum(state, lines, decimals);
  const typed = state.total.trim() ? parseDecimal(state.total) : NaN;
  return Number.isFinite(typed) && typed > 0 && typed < sum ? typed : sum;
}
