/**
 * Seeds the admin-owned standard cabin catalog, then promotes every existing
 * per-manufacturer option into it.
 *
 * Two jobs, deliberately in one script because the second depends on the first:
 *
 *   1. Seed the four canonical option groups matching the shape the platform
 *      already had (wall, ceiling, floor/marble, door style).
 *   2. Promote each manufacturer's own CabinMaterial / CabinFloorOption /
 *      CabinDoorStyle row into a shared CabinOption, de-duplicated by normalised
 *      name within its group, and convert their price into a
 *      CabinManufacturerOptionPrice pointing at that shared option.
 *
 * Idempotent: groups and options are upserted on their natural keys and prices on
 * (manufacturerId, optionId), so a re-run updates in place rather than duplicating.
 *
 * Run explicitly after deploy — the deploy pipeline never seeds catalog data.
 */
import { PrismaClient, CabinPricingBasis, CabinSelectionMode } from '@prisma/client';

interface GroupSeed {
  code: string;
  name: string;
  nameAr: string;
  pricingBasis: CabinPricingBasis;
  selectionMode: CabinSelectionMode;
  isRequired: boolean;
  sortOrder: number;
}

export const STANDARD_GROUPS: GroupSeed[] = [
  {
    code: 'WALL_MATERIAL',
    name: 'Wall material',
    nameAr: 'خامة الحوائط',
    pricingBasis: 'PER_SQM_WALL',
    selectionMode: 'SINGLE',
    isRequired: true,
    sortOrder: 1,
  },
  {
    code: 'CEILING_DESIGN',
    name: 'Ceiling design',
    nameAr: 'تصميم السقف',
    pricingBasis: 'PER_SQM_CEILING',
    selectionMode: 'SINGLE',
    isRequired: true,
    sortOrder: 2,
  },
  {
    code: 'FLOOR_MARBLE',
    name: 'Floor / marble',
    nameAr: 'الأرضية والرخام',
    pricingBasis: 'PER_SQM_FLOOR',
    selectionMode: 'SINGLE',
    isRequired: true,
    sortOrder: 3,
  },
  {
    code: 'DOOR_STYLE',
    name: 'Door style',
    nameAr: 'شكل الباب',
    pricingBasis: 'PER_DOOR',
    selectionMode: 'SINGLE',
    isRequired: true,
    sortOrder: 4,
  },
];

/**
 * Two manufacturers writing "Stainless 304" and "stainless  304" mean the same
 * material. Folding on case and whitespace is what lets their prices end up on
 * one shared option and become comparable.
 */
export const foldName = (value: string): string =>
  value.trim().toLowerCase().replace(/\s+/g, ' ');

/** Stable, readable option code derived from a name. */
export const optionCode = (value: string): string =>
  foldName(value)
    .replace(/[^a-z0-9؀-ۿ ]+/g, '')
    .replace(/ /g, '_')
    .slice(0, 60) || 'option';

export interface PromotionSummary {
  groups: number;
  optionsCreated: number;
  pricesCreated: number;
  skipped: string[];
}

export const seedStandardCabinCatalog = async (
  prisma = new PrismaClient(),
  opts: { disconnect?: boolean } = {},
): Promise<PromotionSummary> => {
  const summary: PromotionSummary = { groups: 0, optionsCreated: 0, pricesCreated: 0, skipped: [] };

  try {
    // ── 1. Canonical groups ────────────────────────────────────────────────
    const groupByCode = new Map<string, string>();
    for (const seed of STANDARD_GROUPS) {
      const group = await prisma.cabinOptionGroup.upsert({
        where: { code: seed.code },
        create: seed,
        // pricingBasis is deliberately NOT updated: on a re-run, manufacturers may
        // already have priced the group in the existing unit.
        update: {
          name: seed.name,
          nameAr: seed.nameAr,
          selectionMode: seed.selectionMode,
          isRequired: seed.isRequired,
          sortOrder: seed.sortOrder,
        },
      });
      groupByCode.set(seed.code, group.id);
      summary.groups++;
    }

    // ── 2. Promote the per-manufacturer catalogs ───────────────────────────
    // Cache of foldedName -> optionId, per group, so two manufacturers offering
    // the same material converge on one shared option.
    const optionCache = new Map<string, string>();

    const resolveOption = async (
      groupCode: string,
      name: string,
      nameAr: string | null,
      image: string | null,
    ): Promise<string> => {
      const groupId = groupByCode.get(groupCode)!;
      const key = `${groupCode}:${foldName(name)}`;
      const cached = optionCache.get(key);
      if (cached) return cached;

      const code = optionCode(name);
      const option = await prisma.cabinOption.upsert({
        where: { groupId_code: { groupId, code } },
        create: { groupId, code, name: name.trim(), nameAr, image },
        // Only fill blanks on re-run — an admin may have curated these by hand.
        update: {
          ...(nameAr ? { nameAr } : {}),
          ...(image ? { image } : {}),
        },
      });
      optionCache.set(key, option.id);
      summary.optionsCreated++;
      return option.id;
    };

    /**
     * A price of 0 is not a price. `saveMyPrices()` refuses an offered option
     * priced at 0 ("turn the option off instead of leaving it blank") and the
     * assignment chain skips it, so seeding `price: 0, isOffered: true` created
     * rows the factory could not even re-save — their own price book refused to
     * submit until they hunted the zero down.
     *
     * Such a row is still written (the option is part of their catalog) but
     * explicitly NOT offered, and it is reported so somebody tells the
     * manufacturer to enter a real price.
     */
    const savePrice = async (
      manufacturerId: string,
      optionId: string,
      price: number,
      isActive: boolean,
      label: string,
    ) => {
      const priced = Number.isFinite(price) && price > 0;
      const isOffered = isActive && priced;
      await prisma.cabinManufacturerOptionPrice.upsert({
        where: { manufacturerId_optionId: { manufacturerId, optionId } },
        create: { manufacturerId, optionId, price: priced ? price : 0, isOffered },
        update: { price: priced ? price : 0, isOffered },
      });
      if (!priced) {
        summary.skipped.push(
          `${label} (${manufacturerId}): no price to convert — seeded as not offered until they enter one`,
        );
        return;
      }
      summary.pricesCreated++;
    };

    // Wall + ceiling materials
    const materials = await prisma.cabinMaterial.findMany();
    for (const m of materials) {
      const groupCode = m.kind === 'CEILING' ? 'CEILING_DESIGN' : 'WALL_MATERIAL';
      const optionId = await resolveOption(groupCode, m.name, m.nameAr, m.swatchImage);
      // Legacy rows carried both a flat modifier and a per-m² rate. The standard
      // groups are per-m², so the per-m² rate is the faithful conversion and a
      // flat-only row is reported rather than silently turned into a rate.
      const rate = Number(m.pricePerSqM);
      if (rate <= 0 && Number(m.priceModifier) > 0) {
        summary.skipped.push(
          `${m.name} (${m.manufacturerId}): flat ${m.priceModifier} EGP has no per-m² equivalent — set it in the price book`,
        );
        continue;
      }
      await savePrice(m.manufacturerId, optionId, rate, m.isActive, m.name);
    }

    // Floor / marble
    const floors = await prisma.cabinFloorOption.findMany();
    for (const f of floors) {
      const optionId = await resolveOption('FLOOR_MARBLE', f.name, f.nameAr, f.swatchImage);
      const rate = Number(f.pricePerSqM);
      if (rate <= 0 && Number(f.priceModifier) > 0) {
        summary.skipped.push(
          `${f.name} (${f.manufacturerId}): flat ${f.priceModifier} EGP has no per-m² equivalent — set it in the price book`,
        );
        continue;
      }
      await savePrice(f.manufacturerId, optionId, rate, f.isActive, f.name);
    }

    // Door styles — already priced per door, so these convert exactly.
    const doorStyles = await prisma.cabinDoorStyle.findMany();
    for (const d of doorStyles) {
      const optionId = await resolveOption('DOOR_STYLE', d.name, d.nameAr, d.swatchImage);
      await savePrice(d.manufacturerId, optionId, Number(d.priceModifier), d.isActive, d.name);
    }

    return summary;
  } finally {
    if (opts.disconnect !== false) {
      await prisma.$disconnect();
    }
  }
};

if (require.main === module) {
  void seedStandardCabinCatalog()
    .then((summary) => {
      console.log(
        `Standard cabin catalog: ${summary.groups} groups, ${summary.optionsCreated} option upserts, ` +
          `${summary.pricesCreated} price rows.`,
      );
      if (summary.skipped.length) {
        console.warn(
          `\n${summary.skipped.length} legacy row(s) could not be converted automatically:`,
        );
        for (const line of summary.skipped) console.warn(`  - ${line}`);
        console.warn(
          '\nThese manufacturers are ineligible for designs using those options until ' +
            'they enter a price. Tell them, do not leave it silent.',
        );
      }
    })
    .catch((err) => {
      console.error(err instanceof Error ? err.message : err);
      process.exit(1);
    });
}
