import { PrismaClient } from '@prisma/client';
import { ARAB_COUNTRIES } from '../../src/geo/countries.data';

/**
 * Reference data the e2e database needs before any trader exists.
 *
 * Production gets `geo_countries` from migration 20261129120000_open_market,
 * but the e2e schema is built with `prisma db push` (no migration SQL runs)
 * and truncateAll empties every table. `trader_profiles.countryCode`
 * (default "EG") is a foreign key to `geo_countries`, so without these rows
 * every createActor(app, 'TRADER') fails. Same rows as the migration: only
 * Egypt enabled. Regions are left to the suites that need them.
 */
export async function seedGeoCountries(prisma: PrismaClient): Promise<void> {
  await prisma.country.createMany({
    data: ARAB_COUNTRIES.map((c, i) => ({
      code: c.code,
      nameAr: c.nameAr,
      nameEn: c.nameEn,
      dialCode: c.dialCode,
      currency: c.currency,
      currencyDecimals: c.currencyDecimals,
      timezone: c.timezone,
      vatRate: c.vatRate,
      weekendDays: c.weekendDays.join(','),
      isEnabled: c.enabled === true,
      // Same as migration 20261201130000: the parts store ships to Egypt only.
      storeEnabled: c.code === 'EG',
      sortOrder: i,
    })),
    skipDuplicates: true,
  });
}
