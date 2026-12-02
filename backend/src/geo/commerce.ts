import { ARAB_COUNTRIES } from './countries.data';

/**
 * Per-country commercial config (docs/GEOGRAPHY.md): currency, VAT, phone
 * format, payment methods, store open/closed, default locale. The values live
 * on `geo_countries`; this module holds the pure rules (defaults, validation)
 * so they can be specced without a database.
 */

/** Checkout methods a country may enable (PaymentMethod values; CARD/MOBILE_WALLET are historical only). */
export const COUNTRY_PAYMENT_METHODS = ['BANK_TRANSFER', 'CASH_ON_DELIVERY'] as const;
export type CountryPaymentMethod = (typeof COUNTRY_PAYMENT_METHODS)[number];

export const COUNTRY_LOCALES = ['ar', 'en'] as const;

/** National-number length bounds of a mobile line, derived from the code patterns. */
export const DEFAULT_PHONE_LENGTHS: Record<string, [number, number]> = {
  EG: [10, 10], SA: [9, 9], AE: [9, 9], KW: [8, 8], QA: [8, 8], BH: [8, 8], OM: [8, 8],
  JO: [9, 9], IQ: [10, 10], LB: [7, 8], PS: [9, 9], SY: [9, 9], YE: [9, 9], LY: [9, 9],
  TN: [8, 8], DZ: [9, 9], MA: [9, 9], SD: [9, 9], MR: [8, 8], SO: [8, 9], DJ: [8, 8], KM: [7, 7],
};

/** Payment methods open before an admin sets them: the store's bank transfer in Egypt only. */
export function defaultPaymentMethods(code: string): string[] {
  return code.toUpperCase() === 'EG' ? ['BANK_TRANSFER'] : [];
}

export function defaultMobilePattern(code: string): string | null {
  return ARAB_COUNTRIES.find((c) => c.code === code.toUpperCase())?.mobilePattern ?? null;
}

export interface PhoneRule {
  dialCode: string;
  mobilePattern: string | null;
  phoneMinLength: number | null;
  phoneMaxLength: number | null;
}

/** The stored row with the code defaults filled in. */
export function resolvePhoneRule(row: {
  code: string;
  dialCode: string;
  mobilePattern?: string | null;
  phoneMinLength?: number | null;
  phoneMaxLength?: number | null;
}): PhoneRule {
  const lengths = DEFAULT_PHONE_LENGTHS[row.code.toUpperCase()];
  return {
    dialCode: row.dialCode,
    mobilePattern: row.mobilePattern || defaultMobilePattern(row.code),
    phoneMinLength: row.phoneMinLength ?? lengths?.[0] ?? null,
    phoneMaxLength: row.phoneMaxLength ?? lengths?.[1] ?? null,
  };
}

export function readPaymentMethods(code: string, stored: unknown): string[] {
  if (!Array.isArray(stored)) return defaultPaymentMethods(code);
  return stored.filter((m): m is string => typeof m === 'string' && (COUNTRY_PAYMENT_METHODS as readonly string[]).includes(m));
}

/** Throws a plain Error with a reason when the input is not usable; returns the cleaned value. */
export function validateCommerceInput(input: {
  mobilePattern?: string | null;
  phoneMinLength?: number | null;
  phoneMaxLength?: number | null;
  paymentMethods?: string[];
  defaultLocale?: string;
  currency?: string;
}): {
  mobilePattern?: string | null;
  phoneMinLength?: number | null;
  phoneMaxLength?: number | null;
  paymentMethods?: string[];
  defaultLocale?: string;
  currency?: string;
} {
  const out: ReturnType<typeof validateCommerceInput> = {};
  if (input.mobilePattern !== undefined) {
    const p = input.mobilePattern === null ? null : String(input.mobilePattern).trim();
    if (p) {
      if (!p.startsWith('^') || !p.endsWith('$')) throw new Error('The phone pattern must be anchored with ^ and $');
      if (p.length > 120) throw new Error('The phone pattern is too long');
      try {
        new RegExp(p);
      } catch {
        throw new Error('The phone pattern is not a valid regular expression');
      }
    }
    out.mobilePattern = p || null;
  }
  for (const k of ['phoneMinLength', 'phoneMaxLength'] as const) {
    if (input[k] === undefined) continue;
    const v = input[k];
    if (v !== null && (!Number.isInteger(v) || v < 4 || v > 14)) throw new Error('Phone length must be between 4 and 14 digits');
    out[k] = v;
  }
  if (out.phoneMinLength != null && out.phoneMaxLength != null && out.phoneMinLength > out.phoneMaxLength) {
    throw new Error('The minimum phone length is above the maximum');
  }
  if (input.paymentMethods !== undefined) {
    if (!Array.isArray(input.paymentMethods)) throw new Error('Payment methods must be a list');
    for (const m of input.paymentMethods) {
      if (!(COUNTRY_PAYMENT_METHODS as readonly string[]).includes(m)) throw new Error(`Unknown payment method ${m}`);
    }
    out.paymentMethods = [...new Set(input.paymentMethods)];
  }
  if (input.defaultLocale !== undefined) {
    if (!(COUNTRY_LOCALES as readonly string[]).includes(input.defaultLocale)) throw new Error('Unknown language');
    out.defaultLocale = input.defaultLocale;
  }
  if (input.currency !== undefined) {
    const c = String(input.currency).trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(c)) throw new Error('The currency must be an ISO 4217 code (3 letters)');
    out.currency = c;
  }
  return out;
}

/**
 * Checks a national number against the country's rule (pattern + lengths).
 * `national` is digits without the dial code or trunk 0.
 */
export function nationalNumberMatches(rule: PhoneRule, national: string): boolean {
  if (!/^\d+$/.test(national)) return false;
  if (rule.phoneMinLength != null && national.length < rule.phoneMinLength) return false;
  if (rule.phoneMaxLength != null && national.length > rule.phoneMaxLength) return false;
  if (rule.mobilePattern) {
    try {
      return new RegExp(rule.mobilePattern).test(national);
    } catch {
      return false;
    }
  }
  return true;
}

/** Formats an amount in the country's currency ("1,250.00 EGP"), for server-rendered text. */
export function formatCountryMoney(amount: number, currency: string, decimals: number, locale: 'ar' | 'en' = 'ar'): string {
  const n = Number.isFinite(amount) ? amount : 0;
  const text = n.toLocaleString(locale === 'ar' ? 'ar-EG' : 'en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return `${text} ${currency}`;
}
