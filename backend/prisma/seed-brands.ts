/**
 * Seeds product brands from `catalog-data/brands.json`, the output of
 * `npm run catalog:brands` and the brand equivalent of the catalog workbook.
 *
 * Idempotent: rows are upserted on `slug`, so a re-run after re-importing updates
 * names and logos in place rather than duplicating. Validation runs to completion
 * before any write, matching seed-catalog.
 */
import { existsSync, readFileSync } from 'fs';
import { resolve } from 'path';
import { PrismaClient } from '@prisma/client';
import { resolveImageUrl } from './seed-catalog';

export interface BrandRow {
  name: string;
  nameAr: string | null;
  slug: string;
  logo: string | null;
}

const fold = (value: string): string => value.trim().toLowerCase();

/** Collects every problem in one pass so the operator sees the whole picture. */
export const validateBrands = (rows: BrandRow[]): string[] => {
  const errors: string[] = [];
  const seenSlug = new Set<string>();
  const seenName = new Set<string>();

  for (const row of rows) {
    const name = (row.name ?? '').trim();
    const slug = (row.slug ?? '').trim();

    if (!name) errors.push(`brand with a blank name (slug: ${slug || '?'})`);
    if (!slug) errors.push(`brand with a blank slug (name: ${name || '?'})`);

    if (slug) {
      if (seenSlug.has(slug)) errors.push(`duplicate brand slug: ${slug}`);
      seenSlug.add(slug);
    }
    // The backfill joins items.brand to brands.name case-insensitively; two names
    // differing only in case would make that join ambiguous.
    if (name) {
      if (seenName.has(fold(name))) errors.push(`duplicate brand name (case-insensitive): ${name}`);
      seenName.add(fold(name));
    }
  }
  return errors;
};

export const readBrandFile = (path: string): BrandRow[] => {
  if (!existsSync(path)) throw new Error(`brand file not found: ${path}`);
  const parsed: unknown = JSON.parse(readFileSync(path, 'utf8'));
  if (!Array.isArray(parsed)) throw new Error(`expected an array of brands in ${path}`);
  return parsed as BrandRow[];
};

export const seedBrands = async (
  opts: { file: string; imageBaseUrl?: string },
): Promise<void> => {
  const rows = readBrandFile(opts.file);
  const errors = validateBrands(rows);
  if (errors.length > 0) {
    console.error(`brand validation failed with ${errors.length} error(s):`);
    for (const e of errors.slice(0, 25)) console.error(`  - ${e}`);
    throw new Error('aborting before any database mutation');
  }
  console.log(`validated ${rows.length} brands`);

  const prisma = new PrismaClient();
  try {
    let created = 0;
    for (const row of rows) {
      const data = {
        name: row.name.trim(),
        nameAr: row.nameAr?.trim() || null,
        logo: row.logo ? resolveImageUrl(row.logo, opts.imageBaseUrl) : null,
      };
      const existing = await prisma.brand.findUnique({ where: { slug: row.slug } });
      if (existing) await prisma.brand.update({ where: { slug: row.slug }, data });
      else {
        await prisma.brand.create({ data: { ...data, slug: row.slug } });
        created++;
      }
    }
    console.log(`seeded ${rows.length} brands (${created} newly created)`);
  } finally {
    await prisma.$disconnect();
  }
};

if (require.main === module) {
  const fileFlag = process.argv.find((a) => a.startsWith('--file='));
  const baseFlag = process.argv.find((a) => a.startsWith('--image-base-url='));
  void seedBrands({
    file: fileFlag
      ? fileFlag.split('=').slice(1).join('=')
      : resolve(__dirname, '../../catalog-data/brands.json'),
    imageBaseUrl: baseFlag
      ? baseFlag.split('=').slice(1).join('=')
      : process.env.CATALOG_IMAGE_BASE_URL,
  }).catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
