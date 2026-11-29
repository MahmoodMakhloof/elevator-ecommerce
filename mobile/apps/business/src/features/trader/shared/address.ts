import type { traderApi } from '@montra/core';

export interface FormattedAddress {
  /** Street, area, city, governorate — one line. */
  line: string;
  recipientName?: string;
  recipientPhone?: string;
  notes?: string;
}

/** Checkout address JSON (allow-listed by the API) or a legacy string → display pieces. */
export function formatAddress(
  address: traderApi.SupplierAddress | string | null | undefined,
  separator: string,
): FormattedAddress | null {
  if (!address) return null;
  if (typeof address === 'string') {
    const line = address.trim();
    return line ? { line } : null;
  }
  const s = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
  const parts = [
    s(address.street) || s(address.address),
    s(address.building),
    s(address.floor),
    s(address.apartment),
    s(address.landmark),
    s(address.area) || s(address.district),
    s(address.city),
    s(address.governorate),
  ].filter(Boolean);
  const unique = parts.filter((p, i) => parts.indexOf(p) === i);
  const result: FormattedAddress = {
    line: unique.join(separator),
    recipientName: s(address.fullName) || s(address.name) || undefined,
    recipientPhone: s(address.phone) || undefined,
    notes: s(address.notes) || undefined,
  };
  return result.line || result.recipientName || result.recipientPhone ? result : null;
}
