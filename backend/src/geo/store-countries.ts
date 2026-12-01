import { BadRequestException } from '@nestjs/common';

/**
 * Store country gating.
 *
 * The open market works in every enabled country, but the parts store
 * (catalogue checkout, bank-transfer payments, courier shipping, settlements)
 * is still Egypt-only. `geo_countries.storeEnabled` says where the store
 * ships. The catalogue, cart and checkout-preview APIs stay open everywhere
 * (browsing is harmless and the apps hide purchase actions themselves); only
 * placing an order is refused for an address outside a store country.
 *
 * The destination country is the one of the checkout's governorate (legacy
 * `Section` → `SectionCountry.code`), which is authoritative. A client may
 * also send `shippingAddress.countryCode`; if it disagrees with the
 * governorate the order is refused rather than guessed.
 */

export const STORE_NOT_AVAILABLE = 'STORE_NOT_AVAILABLE';

export interface StoreCountryRow {
  code: string;
  storeEnabled: boolean;
}

export type StoreCheck =
  | { ok: true; countryCode: string }
  | { ok: false; reason: 'unknown-country' | 'country-mismatch' | 'store-closed'; countryCode: string | null };

/** Pure decision, kept separate for specs. */
export function checkStoreCountry(
  sectionCountryCode: string | null | undefined,
  claimedCountryCode: string | null | undefined,
  geoRow: StoreCountryRow | null | undefined,
): StoreCheck {
  const code = sectionCountryCode?.trim().toUpperCase() || null;
  if (!code) return { ok: false, reason: 'unknown-country', countryCode: null };
  const claimed = claimedCountryCode?.trim().toUpperCase() || null;
  if (claimed && claimed !== code) return { ok: false, reason: 'country-mismatch', countryCode: claimed };
  if (!geoRow || geoRow.storeEnabled !== true) return { ok: false, reason: 'store-closed', countryCode: code };
  return { ok: true, countryCode: code };
}

export function storeCountryException(check: Extract<StoreCheck, { ok: false }>): BadRequestException {
  return new BadRequestException({
    statusCode: 400,
    code: STORE_NOT_AVAILABLE,
    reason: check.reason,
    countryCode: check.countryCode,
    message:
      check.reason === 'country-mismatch'
        ? 'المحافظة المختارة لا تتبع دولة العنوان.'
        : 'المتجر متاح حاليًا في مصر فقط — اطلب القطعة من السوق المفتوح.',
  });
}

/** Minimal Prisma surface used here (keeps the helper testable with a stub). */
interface StorePrisma {
  section: { findUnique(args: any): Promise<{ country: { code: string } | null } | null> };
  country: { findUnique(args: any): Promise<StoreCountryRow | null> };
}

/**
 * Refuses an order whose destination governorate is outside a store country.
 * Call after the destination section is resolved.
 */
export async function assertStoreShipsTo(
  prisma: StorePrisma,
  destinationSectionId: string,
  claimedCountryCode?: string | null,
): Promise<string> {
  const section = await prisma.section.findUnique({
    where: { id: destinationSectionId },
    select: { country: { select: { code: true } } },
  });
  const code = section?.country?.code ?? null;
  const geoRow = code
    ? await prisma.country.findUnique({
        where: { code: code.toUpperCase() },
        select: { code: true, storeEnabled: true },
      })
    : null;
  const check = checkStoreCountry(code, claimedCountryCode, geoRow);
  if (check.ok === false) throw storeCountryException(check);
  return check.countryCode;
}
