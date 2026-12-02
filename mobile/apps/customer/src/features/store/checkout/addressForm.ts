/**
 * OWNER: agent "customer-store".
 * Checkout address state + validation matching OrderAddressDto (recipient
 * name, a phone the courier can call, street and city required; governorate
 * chosen from the shipping sections).
 */

import { normalizeDigits, type storeApi } from '@montra/core';

export interface AddressFormValue {
  fullName: string;
  phone: string;
  street: string;
  city: string;
  landmark: string;
  sectionId: string | null;
  governorate: string;
}

export const EMPTY_ADDRESS: AddressFormValue = { fullName: '', phone: '', street: '', city: '', landmark: '', sectionId: null, governorate: '' };

/** Backend OrderAddressDto phone rule. */
const PHONE = /^\+?[0-9][0-9 -]{6,19}$/;

export type AddressErrors = Partial<Record<'fullName' | 'phone' | 'street' | 'city' | 'governorate', string>>;

export function cleanPhone(v: string): string {
  return normalizeDigits(v).replace(/[^\d+ -]/g, '').trim();
}

/** Returns i18n keys per field (empty object = valid). */
export function validateAddress(v: AddressFormValue): AddressErrors {
  const e: AddressErrors = {};
  if (v.fullName.trim().length < 2) e.fullName = 'store.checkout.errors.name';
  if (!PHONE.test(cleanPhone(v.phone))) e.phone = 'store.checkout.errors.phone';
  if (!v.sectionId) e.governorate = 'store.checkout.errors.governorate';
  if (!v.city.trim()) e.city = 'store.checkout.errors.city';
  if (v.street.trim().length < 3) e.street = 'store.checkout.errors.street';
  return e;
}

export function toOrderAddress(v: AddressFormValue): storeApi.OrderAddress {
  return {
    fullName: v.fullName.trim(),
    phone: cleanPhone(v.phone),
    street: v.street.trim(),
    city: v.city.trim(),
    governorate: v.governorate || undefined,
    destinationSectionId: v.sectionId || undefined,
    landmark: v.landmark.trim() || undefined,
  };
}

/** Match a saved address back to a zone: by geo region first, else by the governorate text. */
export function fromSaved(a: storeApi.SavedAddress, sections: storeApi.ShippingSection[], prev: AddressFormValue): AddressFormValue {
  const section =
    (a.regionId ? sections.find((s) => s.regionId === a.regionId) : undefined) ??
    sections.find((s) => s.name === a.governorate || s.nameAr === a.governorate) ??
    null;
  return {
    ...prev,
    street: a.street,
    city: a.city,
    phone: a.phone || prev.phone,
    sectionId: section?.id ?? null,
    governorate: section?.name ?? a.governorate,
  };
}
