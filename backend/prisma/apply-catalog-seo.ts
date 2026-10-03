/**
 * Applies the 2026-10 catalogue rewrite: manufacturer brands, standardised
 * names, unique descriptions and search snippets, and brings back the products
 * that were hidden by the 2026-10-01 Excel import.
 *
 * The brand column used to hold the names of the shops the catalogue was
 * scraped from (EGEC, El Gamal, …), which is both wrong and a supplier leak.
 * After this run every product points at its real manufacturer (or at none),
 * and the old shop brands are deactivated — never deleted, so the run can be
 * reversed from the backup it writes.
 *
 * Safety:
 *  - Dry-run is the default. Writing requires --write.
 *  - Slugs are never touched: they are indexed URLs.
 *  - Before writing, every row it will change is saved to --backup.
 *  - Products are matched by slug, falling back to the exact original Arabic
 *    name. Anything that matches nothing is reported, not guessed.
 *
 * Usage (inside the backend container):
 *   node dist/prisma/apply-catalog-seo.js --file=/app/uploads/catalog/catalog-seo.json
 *   node dist/prisma/apply-catalog-seo.js --file=… --backup=/app/uploads/catalog/seo-backup.json --write
 */
import { PrismaClient, Prisma } from '@prisma/client';
import { readFileSync, writeFileSync } from 'fs';

export interface SeoBrand {
  slug: string;
  name: string;
  nameAr: string;
  aliases?: string[];
  country?: string | null;
  description?: string;
  descriptionAr?: string;
  seoTitle?: string;
  seoDescription?: string;
  faq?: { q: string; a: string }[];
}

export interface SeoItem {
  /** The product's slug (unchanged by this run). */
  key: string;
  /** Arabic name before the rewrite — the fallback match key. */
  originalNameAr: string;
  /** "hidden" products are re-activated. */
  status: 'active' | 'hidden';
  name: string;
  nameAr: string;
  brandSlug: string | null;
  description: string;
  descriptionAr: string;
  seoTitle: string;
  seoDescription: string;
  specs: Record<string, string>;
  /** Move to this (leaf) category: the product was filed in the wrong one. */
  categorySlug?: string;
}

export interface SeoFile {
  brands: SeoBrand[];
  items: SeoItem[];
}

export interface DbItem {
  id: string;
  slug: string | null;
  nameAr: string | null;
  isActive: boolean;
}

export interface ItemPlan {
  matched: { item: SeoItem; dbId: string; reactivate: boolean }[];
  missing: SeoItem[];
  /** The same product claimed by two entries — a data error, refuses to write. */
  duplicates: string[];
}

const LIMITS = { seoTitle: 255, seoDescription: 500 } as const;

/** Problems that make the file unsafe to apply. Empty means valid. */
export function validateSeoFile(file: SeoFile): string[] {
  const errors: string[] = [];
  const brandSlugs = new Set<string>();
  for (const b of file.brands) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(b.slug)) errors.push(`brand slug "${b.slug}" is not url-safe`);
    if (brandSlugs.has(b.slug)) errors.push(`brand slug "${b.slug}" repeated`);
    brandSlugs.add(b.slug);
    if (!b.name?.trim() || !b.nameAr?.trim()) errors.push(`brand "${b.slug}" needs name and nameAr`);
    if ((b.seoTitle ?? '').length > LIMITS.seoTitle) errors.push(`brand "${b.slug}" seoTitle too long`);
    if ((b.seoDescription ?? '').length > LIMITS.seoDescription) errors.push(`brand "${b.slug}" seoDescription too long`);
  }
  const keys = new Set<string>();
  for (const i of file.items) {
    if (!i.key) errors.push('item without key');
    if (keys.has(i.key)) errors.push(`item key "${i.key}" repeated`);
    keys.add(i.key);
    if (!i.name?.trim() || !i.nameAr?.trim()) errors.push(`item "${i.key}" needs name and nameAr`);
    if (i.brandSlug && !brandSlugs.has(i.brandSlug)) errors.push(`item "${i.key}" uses unknown brand "${i.brandSlug}"`);
    if ((i.seoTitle ?? '').length > LIMITS.seoTitle) errors.push(`item "${i.key}" seoTitle too long`);
    if ((i.seoDescription ?? '').length > LIMITS.seoDescription) errors.push(`item "${i.key}" seoDescription too long`);
  }
  return errors;
}

/** Match file entries to database rows: slug first, then the original Arabic name. */
export function planItems(file: SeoFile, rows: DbItem[]): ItemPlan {
  const bySlug = new Map<string, DbItem>();
  const byName = new Map<string, DbItem[]>();
  for (const r of rows) {
    if (r.slug) bySlug.set(r.slug, r);
    if (r.nameAr) byName.set(r.nameAr.trim(), [...(byName.get(r.nameAr.trim()) ?? []), r]);
  }

  const plan: ItemPlan = { matched: [], missing: [], duplicates: [] };
  const claimed = new Set<string>();
  for (const item of file.items) {
    let row = bySlug.get(item.key);
    if (!row) {
      // Only an unambiguous name match counts: two rows with the same name
      // would make the choice a guess.
      const candidates = byName.get(item.originalNameAr?.trim() ?? '') ?? [];
      if (candidates.length === 1) row = candidates[0];
    }
    if (!row) {
      plan.missing.push(item);
      continue;
    }
    if (claimed.has(row.id)) {
      plan.duplicates.push(item.key);
      continue;
    }
    claimed.add(row.id);
    plan.matched.push({ item, dbId: row.id, reactivate: item.status === 'hidden' && !row.isActive });
  }
  return plan;
}

const arg = (name: string): string | undefined =>
  process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);

async function main(): Promise<void> {
  const filePath = arg('file');
  if (!filePath) throw new Error('--file=<catalog-seo.json> is required');
  const write = process.argv.includes('--write');
  const backupPath = arg('backup') ?? `${filePath.replace(/\.json$/, '')}.backup-${Date.now()}.json`;

  const file = JSON.parse(readFileSync(filePath, 'utf8')) as SeoFile;
  const errors = validateSeoFile(file);
  if (errors.length) {
    console.error(`✗ ${errors.length} problem(s) in ${filePath}:`);
    errors.slice(0, 50).forEach((e) => console.error(`  - ${e}`));
    process.exit(1);
  }

  const prisma = new PrismaClient();
  try {
    const rows = await prisma.item.findMany({ select: { id: true, slug: true, nameAr: true, isActive: true } });
    const plan = planItems(file, rows);
    const existingBrands = await prisma.brand.findMany();
    const categories = await prisma.category.findMany({ select: { id: true, slug: true, parentId: true } });
    const categoryIdBySlug = new Map(categories.map((c) => [c.slug, c.id]));
    const leafIds = new Set(categories.filter((c) => c.parentId).map((c) => c.id));
    const badMoves = file.items.filter(
      (i) => i.categorySlug && !leafIds.has(categoryIdBySlug.get(i.categorySlug) ?? ''),
    );
    if (badMoves.length) {
      badMoves.forEach((i) => console.error(`  unknown or non-leaf category "${i.categorySlug}" for ${i.key}`));
      throw new Error('Category moves must name an existing sub-category slug.');
    }
    // A shop brand can share a name with a real manufacturer (e.g. "KAS"), and
    // names are unique: that row is reused for the manufacturer, not retired.
    const reuse = new Map<string, (typeof existingBrands)[number]>();
    for (const b of file.brands) {
      const hit =
        existingBrands.find((e) => e.slug === b.slug) ??
        existingBrands.find((e) => e.name.trim().toLowerCase() === b.name.trim().toLowerCase());
      if (hit) reuse.set(b.slug, hit);
    }
    const reusedIds = new Set([...reuse.values()].map((b) => b.id));
    const toRetire = existingBrands.filter((b) => !reusedIds.has(b.id) && b.isActive);

    console.log(`Brands: ${file.brands.length} to upsert, ${toRetire.length} old brand(s) to deactivate`);
    toRetire.forEach((b) => console.log(`  - deactivate "${b.name}" (${b.slug})`));
    console.log(`Items: ${plan.matched.length} matched, ${plan.missing.length} missing, ${plan.duplicates.length} duplicate`);
    console.log(`  re-activating ${plan.matched.filter((m) => m.reactivate).length} hidden product(s)`);
    console.log(`  moving ${plan.matched.filter((m) => m.item.categorySlug).length} product(s) to a corrected category`);
    plan.missing.forEach((m) => console.log(`  missing: ${m.key}`));
    if (plan.duplicates.length) {
      plan.duplicates.forEach((d) => console.log(`  duplicate: ${d}`));
      throw new Error('Two entries resolve to the same product — fix the file before writing.');
    }

    if (!write) {
      console.log('\nDry run — nothing written. Re-run with --write to apply.');
      return;
    }

    // Everything this run can change, as it is now.
    const touchedIds = plan.matched.map((m) => m.dbId);
    const before = await prisma.item.findMany({
      where: { id: { in: touchedIds } },
      select: {
        id: true, name: true, nameAr: true, description: true, descriptionAr: true,
        seoTitle: true, seoDescription: true, brand: true, brandId: true, categoryId: true,
        specifications: true, isActive: true,
      },
    });
    writeFileSync(backupPath, JSON.stringify({ takenAt: new Date().toISOString(), items: before, brands: existingBrands }, null, 1));
    console.log(`Backup written: ${backupPath} (${before.length} items, ${existingBrands.length} brands)`);

    const brandIdBySlug = new Map<string, string>();
    for (const [order, b] of file.brands.entries()) {
      const existing = reuse.get(b.slug);
      const data = {
        name: b.name,
        nameAr: b.nameAr,
        slug: b.slug,
        description: b.description ?? null,
        descriptionAr: b.descriptionAr ?? null,
        seoTitle: b.seoTitle ?? null,
        seoDescription: b.seoDescription ?? null,
        aliases: b.aliases?.length ? b.aliases : Prisma.DbNull,
        country: b.country ?? null,
        faq: b.faq?.length ? b.faq : Prisma.DbNull,
        isActive: true,
        order,
      };
      const saved = existing
        ? await prisma.brand.update({ where: { id: existing.id }, data })
        : await prisma.brand.create({ data });
      brandIdBySlug.set(b.slug, saved.id);
    }

    const brandName = new Map(file.brands.map((b) => [b.slug, b.name]));
    let done = 0;
    for (let i = 0; i < plan.matched.length; i += 50) {
      const chunk = plan.matched.slice(i, i + 50);
      await prisma.$transaction(
        chunk.map(({ item, dbId, reactivate }) =>
          prisma.item.update({
            where: { id: dbId },
            data: {
              name: item.name,
              nameAr: item.nameAr,
              description: item.description,
              descriptionAr: item.descriptionAr,
              seoTitle: item.seoTitle || null,
              seoDescription: item.seoDescription || null,
              brand: item.brandSlug ? brandName.get(item.brandSlug) ?? null : null,
              brandId: item.brandSlug ? brandIdBySlug.get(item.brandSlug) ?? null : null,
              specifications: item.specs && Object.keys(item.specs).length ? item.specs : Prisma.DbNull,
              ...(item.categorySlug && { categoryId: categoryIdBySlug.get(item.categorySlug) }),
              ...(reactivate && { isActive: true }),
            },
          }),
        ),
      );
      done += chunk.length;
      console.log(`  items ${done}/${plan.matched.length}`);
    }

    // Old shop brands now own nothing; hide them rather than delete.
    if (toRetire.length) {
      await prisma.brand.updateMany({
        where: { id: { in: toRetire.map((b) => b.id) }, items: { none: {} } },
        data: { isActive: false },
      });
    }
    console.log('\n✓ Applied.');
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
