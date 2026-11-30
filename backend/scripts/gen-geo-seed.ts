/**
 * Prints the SQL that seeds `geo_countries` and `regions` from src/geo/countries.data.ts.
 * Used to write the seed section of a migration; re-runnable (INSERT IGNORE).
 *
 *   npx ts-node scripts/gen-geo-seed.ts > /tmp/geo.sql
 */
import { createHash } from 'crypto';
import { ARAB_COUNTRIES } from '../src/geo/countries.data';

const q = (s: string) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "''")}'`;

/** Stable ids, so re-generating gives the same rows. */
const regionId = (country: string, nameEn: string) => {
  const h = createHash('sha1').update(`region:${country}:${nameEn}`).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
};

export function geoSeedSql(): string {
  const out: string[] = [];
  out.push(
    'INSERT IGNORE INTO `geo_countries` (`code`, `nameAr`, `nameEn`, `dialCode`, `currency`, `currencyDecimals`, `timezone`, `vatRate`, `weekendDays`, `isEnabled`, `sortOrder`, `updatedAt`) VALUES',
  );
  out.push(
    ARAB_COUNTRIES.map(
      (c, i) =>
        `    (${q(c.code)}, ${q(c.nameAr)}, ${q(c.nameEn)}, ${q(c.dialCode)}, ${q(c.currency)}, ${c.currencyDecimals}, ${q(c.timezone)}, ${c.vatRate.toFixed(2)}, ${q(c.weekendDays.join(','))}, ${c.enabled ? 'true' : 'false'}, ${i}, CURRENT_TIMESTAMP(3))`,
    ).join(',\n') + ';',
  );
  const regions = ARAB_COUNTRIES.flatMap((c) =>
    (c.regions ?? []).map(([ar, en], i) => `    (${q(regionId(c.code, en))}, ${q(c.code)}, ${q(ar)}, ${q(en)}, ${i})`),
  );
  out.push('');
  out.push('INSERT IGNORE INTO `regions` (`id`, `countryCode`, `nameAr`, `nameEn`, `sortOrder`) VALUES');
  out.push(regions.join(',\n') + ';');
  return out.join('\n');
}

if (require.main === module) {
  process.stdout.write(geoSeedSql() + '\n');
}
