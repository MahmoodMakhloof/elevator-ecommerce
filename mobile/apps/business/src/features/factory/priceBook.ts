/**
 * OWNER: agent "business-factory-shared".
 * Draft state for the price book editor: inputs are kept as text (so "12." and
 * Arabic digits survive typing) and validated with the backend's own rules
 * (savePrices: an offered option needs a price > 0; extra days an integer ≥ 0).
 * Only rows that differ from the server are sent.
 */

import { normalizeDigits, type cabinApi, type TFunction } from '@montra/core';

export interface OptionDraft {
  optionId: string;
  isOffered: boolean;
  price: string;
  extraDays: string;
}

export function toDraft(o: cabinApi.PriceBookOption): OptionDraft {
  return {
    optionId: o.optionId,
    isOffered: o.isOffered,
    price: o.price != null && o.price > 0 ? String(o.price) : '',
    extraDays: o.leadTimeDaysDelta ? String(o.leadTimeDaysDelta) : '',
  };
}

export function parseNumber(text: string): number | null {
  const clean = normalizeDigits(text).replace(/,/g, '').trim();
  if (!clean) return null;
  const n = Number(clean);
  return Number.isFinite(n) ? n : NaN;
}

export interface DraftErrors {
  price?: string;
  extraDays?: string;
}

export function validateDraft(d: OptionDraft, t: TFunction): DraftErrors {
  const errors: DraftErrors = {};
  const price = parseNumber(d.price);
  if (d.isOffered && (price === null || Number.isNaN(price) || price <= 0)) errors.price = t('factory.book.pricePositive');
  else if (price !== null && (Number.isNaN(price) || price < 0)) errors.price = t('factory.book.pricePositive');
  const days = parseNumber(d.extraDays);
  if (days !== null && (Number.isNaN(days) || days < 0 || !Number.isInteger(days))) errors.extraDays = t('factory.book.wholeNumber');
  return errors;
}

export function isDirty(d: OptionDraft, o: cabinApi.PriceBookOption): boolean {
  const a = toDraft(o);
  return a.isOffered !== d.isOffered || parseNumber(a.price) !== parseNumber(d.price) || (parseNumber(a.extraDays) ?? 0) !== (parseNumber(d.extraDays) ?? 0);
}

/**
 * The API needs a price on every row; an option switched off with no price is
 * sent at its old price or 0 (allowed when not offered).
 */
export function toInput(d: OptionDraft, o: cabinApi.PriceBookOption): cabinApi.OptionPriceInput {
  const price = parseNumber(d.price);
  return {
    optionId: d.optionId,
    price: price !== null && !Number.isNaN(price) ? price : o.price ?? 0,
    isOffered: d.isOffered,
    leadTimeDaysDelta: parseNumber(d.extraDays) ?? 0,
  };
}
