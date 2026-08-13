/**
 * Links existing items to their brand row.
 *
 * `items.brand` holds a name the catalog pipeline produced with `toEnglish`, and the
 * brand import runs that same function over the same source page — so this is an
 * equality join on a case-folded name, not a fuzzy match. Anything that fails to match
 * means the two sides have drifted, which is a fact a human needs to see: the run
 * refuses to write rather than skipping the row.
 *
 * Dry-run is the default. Writing requires --write.
 */
import { PrismaClient } from '@prisma/client';

export interface BackfillItem {
  id: string;
  brand: string | null;
  brandId: string | null;
}

export interface BackfillBrand {
  id: string;
  name: string;
}

export interface BackfillPlan {
  links: { itemId: string; brandId: string }[];
  /** Distinct brand texts matching no brand, in first-seen spelling. */
  unmatched: string[];
  countByBrand: Record<string, number>;
  alreadyLinked: number;
  deliberatelyUnlinked: number;
}

/**
 * Brand texts that are expected never to link. `Elevators — Egylifts` is the source
 * site's own brand: a competitor we import products from but do not list as a
 * manufacturer. The em dash is genuine U+2014, not mojibake.
 */
export const KNOWN_UNLINKABLE = ['Elevators — Egylifts'] as const;

const fold = (value: string): string => value.trim().toLowerCase();

export const planBackfill = (items: BackfillItem[], brands: BackfillBrand[]): BackfillPlan => {
  const idByName = new Map(brands.map((b) => [fold(b.name), b.id]));
  const nameById = new Map(brands.map((b) => [b.id, b.name]));
  const unlinkable = new Set(KNOWN_UNLINKABLE.map(fold));

  const plan: BackfillPlan = {
    links: [],
    unmatched: [],
    countByBrand: {},
    alreadyLinked: 0,
    deliberatelyUnlinked: 0,
  };
  const unmatchedSeen = new Set<string>();

  for (const item of items) {
    const text = item.brand?.trim();
    if (!text) continue;
    if (item.brandId) {
      plan.alreadyLinked++;
      continue;
    }
    if (unlinkable.has(fold(text))) {
      plan.deliberatelyUnlinked++;
      continue;
    }
    const brandId = idByName.get(fold(text));
    if (!brandId) {
      if (!unmatchedSeen.has(fold(text))) {
        unmatchedSeen.add(fold(text));
        plan.unmatched.push(text);
      }
      continue;
    }
    plan.links.push({ itemId: item.id, brandId });
    const canonical = nameById.get(brandId) as string;
    plan.countByBrand[canonical] = (plan.countByBrand[canonical] ?? 0) + 1;
  }
  return plan;
};

/**
 * Applies a plan. Grouped by brand so the whole backfill is a handful of statements
 * rather than one UPDATE per item.
 */
export const applyBackfill = async (
  prisma: Pick<PrismaClient, 'item'>,
  plan: BackfillPlan,
): Promise<number> => {
  const byBrand = new Map<string, string[]>();
  for (const link of plan.links) {
    const ids = byBrand.get(link.brandId) ?? [];
    ids.push(link.itemId);
    byBrand.set(link.brandId, ids);
  }
  for (const [brandId, itemIds] of byBrand) {
    await prisma.item.updateMany({ where: { id: { in: itemIds } }, data: { brandId } });
  }
  return byBrand.size;
};

const report = (plan: BackfillPlan, total: number): void => {
  console.log(`\n${total} items scanned\n`);
  const rows = Object.entries(plan.countByBrand).sort((a, b) => b[1] - a[1]);
  for (const [name, count] of rows) console.log(`  ${String(count).padStart(5)}  ${name}`);
  console.log(`\n  ${String(plan.links.length).padStart(5)}  to link`);
  console.log(`  ${String(plan.alreadyLinked).padStart(5)}  already linked (left alone)`);
  console.log(`  ${String(plan.deliberatelyUnlinked).padStart(5)}  deliberately unlinked`);
};

export const backfillItemBrands = async (opts: { write: boolean }): Promise<void> => {
  const prisma = new PrismaClient();
  try {
    const [items, brands] = await Promise.all([
      prisma.item.findMany({ select: { id: true, brand: true, brandId: true } }),
      prisma.brand.findMany({ select: { id: true, name: true } }),
    ]);
    if (brands.length === 0) throw new Error('no brands in the database — run seed-brands first');

    const plan = planBackfill(items, brands);
    report(plan, items.length);

    if (plan.unmatched.length > 0) {
      console.error(
        `\nrefusing to write: ${plan.unmatched.length} brand text(s) match no brand:\n` +
        plan.unmatched.map((u) => `  - ${u}`).join('\n') +
        '\n\nEither add the brand, or add the text to KNOWN_UNLINKABLE if it should stay unlinked.',
      );
      throw new Error('aborting before any database mutation');
    }

    if (!opts.write) {
      console.log('\ndry run — nothing written. Re-run with --write to apply.');
      return;
    }

    const brandsTouched = await applyBackfill(prisma, plan);
    console.log(`\nlinked ${plan.links.length} items to ${brandsTouched} brands`);
  } finally {
    await prisma.$disconnect();
  }
};

if (require.main === module) {
  void backfillItemBrands({ write: process.argv.includes('--write') }).catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
