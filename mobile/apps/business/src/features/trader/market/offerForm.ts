/**
 * Offer form state ↔ API (PUT /trader/market/requests/:id/offer). Pure so the
 * validation rules match the backend (open-market.dto) in one place:
 * 1–5 options with price > 0 in the request country's currency, warranty
 * 0–120 months, delivery 0–365 days, note ≤ 2000, validity ≤ 7 days.
 */

import { MAX_OFFER_OPTIONS, type MyOffer, type SubmitOfferInput, type TFunction, type TraderMarketRequest } from '@montra/core';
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

export interface OptionRow {
  /** Stable key for list rendering while rows are added/removed. */
  key: string;
  label: string;
  price: string;
}

export interface OfferFormState {
  rows: OptionRow[];
  agent: AgentChoice;
  origin: string;
  warranty: string;
  delivery: string;
  note: string;
  validHours: number;
}

let rowSeq = 0;
export function newRow(label = '', price = ''): OptionRow {
  rowSeq += 1;
  return { key: `row-${rowSeq}`, label, price };
}

/** Picks the validity chip closest to what the current offer has left (default 24 h). */
function validityFrom(offer: MyOffer | null): number {
  if (!offer?.validUntil) return 24;
  const left = (new Date(offer.validUntil).getTime() - Date.now()) / 3_600_000;
  const match = VALIDITY_OPTIONS.find((v) => left <= v.hours + 1);
  return match?.hours ?? 24;
}

/** Prefills from my active offer; "agent only" requests default the agent answer to yes. */
export function initialState(request: TraderMarketRequest): OfferFormState {
  const o = request.myOffer && request.myOffer.status === 'ACTIVE' ? request.myOffer : null;
  if (o) {
    const options = o.options?.length ? o.options : [{ label: '', price: Number(o.minPrice) }];
    return {
      rows: options.map((x) => newRow(x.label ?? '', String(x.price))),
      agent: o.isAgent === true ? 'yes' : o.isAgent === false ? 'no' : 'unset',
      origin: o.origin ?? '',
      warranty: o.warrantyMonths != null ? String(o.warrantyMonths) : '',
      delivery: o.deliveryDays != null ? String(o.deliveryDays) : '',
      note: o.note ?? '',
      validHours: validityFrom(o),
    };
  }
  return {
    rows: [newRow()],
    agent: request.specs?.agentOnly ? 'yes' : 'unset',
    origin: '',
    warranty: '',
    delivery: '',
    note: '',
    validHours: 24,
  };
}

export interface OfferErrors {
  prices?: string;
  rowErrors?: Record<string, string>;
  warranty?: string;
  delivery?: string;
}

export type BuildResult = { ok: true; input: SubmitOfferInput } | { ok: false; errors: OfferErrors };

function decimalsOf(text: string): number {
  const i = text.indexOf('.');
  return i < 0 ? 0 : text.length - i - 1;
}

export function buildOffer(state: OfferFormState, currency: string, decimals: number, t: TFunction, now = Date.now()): BuildResult {
  const errors: OfferErrors = {};
  const rowErrors: Record<string, string> = {};
  const options: SubmitOfferInput['options'] = [];

  for (const row of state.rows) {
    const text = row.price.trim();
    if (!text) continue; // an empty extra row is simply ignored
    const price = parseDecimal(text);
    if (!Number.isFinite(price) || price <= 0) rowErrors[row.key] = t('trader.offer.priceInvalid');
    else if (decimalsOf(text.replace(',', '.')) > decimals) rowErrors[row.key] = t('trader.offer.tooManyDecimals', { currency, decimals });
    else options.push({ label: row.label.trim() || undefined, price });
  }
  if (Object.keys(rowErrors).length) errors.rowErrors = rowErrors;
  else if (!options.length) errors.prices = t('trader.offer.priceRequired');
  if (options.length > MAX_OFFER_OPTIONS) errors.prices = t('trader.offer.maxOptions', { max: MAX_OFFER_OPTIONS });

  const warranty = state.warranty.trim() ? parseWhole(state.warranty, MAX_WARRANTY_MONTHS) : undefined;
  if (warranty !== undefined && Number.isNaN(warranty)) errors.warranty = t('trader.offer.numberInvalid', { max: MAX_WARRANTY_MONTHS });
  const delivery = state.delivery.trim() ? parseWhole(state.delivery, MAX_DELIVERY_DAYS) : undefined;
  if (delivery !== undefined && Number.isNaN(delivery)) errors.delivery = t('trader.offer.numberInvalid', { max: MAX_DELIVERY_DAYS });

  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    input: {
      options,
      isAgent: state.agent === 'unset' ? undefined : state.agent === 'yes',
      origin: state.origin.trim() || undefined,
      warrantyMonths: warranty,
      deliveryDays: delivery,
      note: state.note.trim() || undefined,
      validUntil: new Date(now + state.validHours * 3_600_000).toISOString(),
    },
  };
}
