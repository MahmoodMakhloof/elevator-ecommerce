/**
 * «بيانات الشركة» form model: the same fields and rules as the trader portal's
 * Settings → Company form (CompanyForm: name ≥ 2, phone /^\+?[0-9\s-]{10,15}$/, the
 * rest optional), and the "send only what changed" diff. Pure, unit-testable.
 */

import type { traderApi } from '@montra/core';

export type CompanyField =
  | 'companyName'
  | 'phone'
  | 'description'
  | 'descriptionAr'
  | 'commercialRecord'
  | 'taxId'
  | 'address'
  | 'city'
  | 'governorate'
  | 'pickupSectionId';

export type CompanyValues = Record<CompanyField, string>;

export const COMPANY_FIELDS: Record<CompanyField, { max?: number }> = {
  companyName: { max: 120 },
  phone: { max: 20 },
  description: { max: 2000 },
  descriptionAr: { max: 2000 },
  commercialRecord: { max: 60 },
  taxId: { max: 60 },
  address: { max: 255 },
  city: { max: 100 },
  governorate: { max: 100 },
  pickupSectionId: {},
};

const PHONE_PATTERN = /^\+?[0-9\s-]{10,15}$/;

export function companyValues(p: traderApi.CompanyProfile): CompanyValues {
  return {
    companyName: p.companyName ?? '',
    // The portal shows the account's sign-in phone first, like here.
    phone: p.user?.phone || p.phone || '',
    description: p.description ?? '',
    descriptionAr: p.descriptionAr ?? '',
    commercialRecord: p.commercialRecord ?? '',
    taxId: p.taxId ?? '',
    address: p.address ?? '',
    city: p.city ?? '',
    governorate: p.governorate ?? '',
    pickupSectionId: p.pickupSectionId ?? '',
  };
}

/** i18n keys of the failing fields (`{min}` = 2 for the name). */
export function validateCompany(v: CompanyValues): Partial<Record<CompanyField, string>> {
  const out: Partial<Record<CompanyField, string>> = {};
  if (v.companyName.trim().length < 2) out.companyName = 'business.company.errors.nameMin';
  if (!PHONE_PATTERN.test(v.phone.trim())) out.phone = 'business.company.errors.phone';
  return out;
}

/** Changed fields only, trimmed (the portal sends dirty fields only). */
export function changedFields(initial: CompanyValues, next: CompanyValues): traderApi.CompanyProfileInput {
  const out: Record<string, string> = {};
  (Object.keys(next) as CompanyField[]).forEach((k) => {
    if (next[k].trim() !== initial[k].trim()) out[k] = next[k].trim();
  });
  return out as traderApi.CompanyProfileInput;
}
