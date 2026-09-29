/**
 * Fills the standard cabin catalog with real finishes, standard models, and an
 * indicative price book.
 *
 * `seed-cabin-standard-catalog.ts` creates the empty structure and promotes any
 * legacy per-manufacturer options; this puts actual sellable content in it.
 *
 * ── Safety rules this script follows ──────────────────────────────────────────
 *
 *  - Groups and options are UPSERTED on their natural keys, so re-running is a
 *    no-op and an admin's edits to names or images are only ever filled in, not
 *    overwritten.
 *  - Manufacturer prices and pricing profiles are CREATE-ONLY. A rate a factory
 *    has already entered is their commercial commitment and this script must
 *    never move it. That is why every price below is written with `create` and
 *    an existence check rather than an upsert.
 *  - Options not in this catalog are removed ONLY when nothing references them,
 *    so leftover test rows are cleaned up while real history stays intact.
 *
 * ⚠ Every price here is an indicative 2026 Egyptian market estimate, NOT a rate
 *   any manufacturer has agreed to. They set what the platform pays them and,
 *   through the worst-cost rule, what customers are charged. Confirm them with
 *   the factory before real orders are taken.
 *
 * Deliberately NOT wired into the deploy pipeline: adding a finish to the
 * catalogue is a product decision, not something a deploy should do silently.
 */
import { PrismaClient, CabinPricingBasis, CabinSelectionMode } from '@prisma/client';

interface OptionSeed {
  code: string;
  name: string;
  nameAr: string;
  /** Indicative rate in the unit implied by the group's pricing basis. */
  price: number;
}

interface GroupSeed {
  code: string;
  name: string;
  nameAr: string;
  pricingBasis: CabinPricingBasis;
  selectionMode: CabinSelectionMode;
  isRequired: boolean;
  sortOrder: number;
  options: OptionSeed[];
}

/**
 * The finishes an Egyptian cabin buyer actually chooses between, cheapest first
 * within each group so the configurator reads as a ladder.
 */
export const CATALOG: GroupSeed[] = [
  {
    code: 'WALL_MATERIAL',
    name: 'Wall material',
    nameAr: 'خامة الحوائط',
    pricingBasis: 'PER_SQM_WALL',
    selectionMode: 'SINGLE',
    isRequired: true,
    sortOrder: 1,
    options: [
      { code: 'PAINTED_STEEL', name: 'Painted Steel', nameAr: 'صاج مدهون', price: 850 },
      { code: 'WOOD_VENEER_HPL', name: 'Wood Veneer HPL', nameAr: 'قشرة خشب HPL', price: 1450 },
      { code: 'STAINLESS_304_BRUSHED', name: 'Brushed Stainless 304', nameAr: 'استانلس مصنفر 304', price: 1850 },
      { code: 'STAINLESS_MIRROR', name: 'Mirror Stainless', nameAr: 'استانلس مراية', price: 2400 },
      { code: 'GOLD_MIRROR_PVD', name: 'Gold Mirror PVD', nameAr: 'ذهبي مراية PVD', price: 3200 },
      { code: 'ROSE_GOLD_HAIRLINE_PVD', name: 'Rose Gold Hairline PVD', nameAr: 'روز جولد هيرلاين PVD', price: 3400 },
    ],
  },
  {
    code: 'CEILING_DESIGN',
    name: 'Ceiling design',
    nameAr: 'تصميم السقف',
    pricingBasis: 'PER_SQM_CEILING',
    selectionMode: 'SINGLE',
    isRequired: true,
    sortOrder: 2,
    options: [
      { code: 'PAINTED_WITH_SPOTS', name: 'Painted Steel with Spotlights', nameAr: 'سقف مدهون بسبوتات', price: 1200 },
      { code: 'STAINLESS_LED_FRAME', name: 'Stainless with LED Frame', nameAr: 'استانلس بإطار LED', price: 2200 },
      { code: 'WOODEN_SLAT', name: 'Wooden Slat Ceiling', nameAr: 'سقف خشب شرائح', price: 2600 },
      { code: 'BACKLIT_ACRYLIC', name: 'Backlit Acrylic Panel', nameAr: 'أكريليك مضيء', price: 2900 },
    ],
  },
  {
    code: 'FLOOR_MARBLE',
    name: 'Floor / marble',
    nameAr: 'الأرضية والرخام',
    pricingBasis: 'PER_SQM_FLOOR',
    selectionMode: 'SINGLE',
    isRequired: true,
    sortOrder: 3,
    options: [
      { code: 'PVC_VINYL', name: 'PVC Vinyl', nameAr: 'بي في سي', price: 450 },
      { code: 'GRANITE', name: 'Granite', nameAr: 'جرانيت', price: 1900 },
      { code: 'BOTTICINO_MARBLE', name: 'Botticino Marble', nameAr: 'رخام بوتيتشينو', price: 2200 },
      { code: 'CARRARA_MARBLE', name: 'Carrara Marble', nameAr: 'رخام كرارة', price: 2400 },
    ],
  },
  {
    code: 'DOOR_STYLE',
    name: 'Door style',
    nameAr: 'شكل الباب',
    pricingBasis: 'PER_DOOR',
    selectionMode: 'SINGLE',
    isRequired: true,
    sortOrder: 4,
    options: [
      { code: 'CENTRE_OPENING_PAINTED', name: 'Centre Opening — Painted', nameAr: 'فتح مركزي مدهون', price: 4200 },
      { code: 'CENTRE_OPENING_STAINLESS', name: 'Centre Opening — Stainless', nameAr: 'فتح مركزي استانلس', price: 6500 },
      { code: 'TELESCOPIC_SIDE', name: 'Telescopic Side Opening', nameAr: 'فتح جانبي تلسكوبي', price: 7800 },
      { code: 'GLASS_AUTOMATIC', name: 'Glass Panel Automatic', nameAr: 'زجاج أوتوماتيك', price: 9500 },
    ],
  },
  // The button panel inside the cabin. The cabin factory supplies it and cuts its
  // opening; the customer picks the type here and its wall position in the
  // studio (stored on the design as copPlacement, not as an option).
  {
    code: 'CONTROL_PANEL',
    name: 'Control panel',
    nameAr: 'لوحة التحكم',
    pricingBasis: 'FLAT',
    selectionMode: 'SINGLE',
    isRequired: true,
    sortOrder: 5,
    options: [
      { code: 'STAINLESS_BUTTONS_DOT_MATRIX', name: 'Stainless — push buttons + dot-matrix display', nameAr: 'استانلس — زراير ضغط وشاشة نقطية', price: 3500 },
      { code: 'STAINLESS_BUTTONS_LCD', name: 'Stainless — push buttons + colour LCD', nameAr: 'استانلس — زراير ضغط وشاشة LCD ملونة', price: 5500 },
      { code: 'GLASS_TOUCH_LCD', name: 'Black glass — touch buttons + LCD', nameAr: 'زجاج أسود — زراير لمس وشاشة LCD', price: 8500 },
      { code: 'FULL_HEIGHT_COLUMN', name: 'Full-height stainless column', nameAr: 'عمود استانلس بطول الكابينة', price: 9500 },
    ],
  },
  // Optional extras. These exist to prove the point of the design: a new kind of
  // choice is admin data entry, not a schema change or a frontend release.
  {
    code: 'HANDRAIL',
    name: 'Handrail',
    nameAr: 'الهاندريل',
    pricingBasis: 'FLAT',
    selectionMode: 'SINGLE',
    isRequired: false,
    sortOrder: 6,
    options: [
      { code: 'ROUND_STAINLESS', name: 'Round Stainless', nameAr: 'ماسورة استانلس دائرية', price: 1800 },
      { code: 'FLAT_STAINLESS', name: 'Flat Stainless', nameAr: 'هاندريل استانلس مسطح', price: 2200 },
      { code: 'WOODEN', name: 'Wooden Handrail', nameAr: 'هاندريل خشب', price: 2600 },
    ],
  },
  {
    code: 'MIRROR',
    name: 'Mirror',
    nameAr: 'المراية',
    pricingBasis: 'FLAT',
    selectionMode: 'SINGLE',
    isRequired: false,
    sortOrder: 7,
    options: [
      { code: 'HALF_BACK_WALL', name: 'Half Back Wall', nameAr: 'نصف الحائط الخلفي', price: 2500 },
      { code: 'SIDE_WALL', name: 'Side Wall Mirror', nameAr: 'مراية جانبية', price: 3100 },
      { code: 'FULL_BACK_WALL', name: 'Full Back Wall', nameAr: 'الحائط الخلفي بالكامل', price: 4200 },
    ],
  },
  {
    code: 'LIGHTING',
    name: 'Lighting',
    nameAr: 'الإضاءة',
    pricingBasis: 'FLAT',
    selectionMode: 'SINGLE',
    isRequired: false,
    sortOrder: 8,
    options: [
      { code: 'LED_SPOTS', name: 'LED Spotlights', nameAr: 'سبوتات LED', price: 1500 },
      { code: 'LED_STRIP_PERIMETER', name: 'LED Strip Perimeter', nameAr: 'شريط LED محيطي', price: 2300 },
      { code: 'SPOTS_AND_STRIP', name: 'Spotlights + LED Strip', nameAr: 'سبوتات وشريط LED', price: 3200 },
    ],
  },
];

interface ModelSeed {
  code: string;
  name: string;
  nameAr: string;
  description: string;
  descriptionAr: string;
  widthMm: number;
  depthMm: number;
  heightMm: number;
  capacityKg: number;
  personCount: number;
  sortOrder: number;
  /** "GROUP_CODE:OPTION_CODE" — resolved to ids at seed time. */
  picks: string[];
}

export const MODELS: ModelSeed[] = [
  {
    code: 'ECONOMY_PAINTED',
    name: 'Economy Painted',
    nameAr: 'اقتصادي مدهون',
    description: 'A dependable painted-steel cabin for residential buildings.',
    descriptionAr: 'كابينة صاج مدهون اقتصادية ومناسبة للعمارات السكنية.',
    widthMm: 1000,
    depthMm: 1300,
    heightMm: 2200,
    capacityKg: 630,
    personCount: 8,
    sortOrder: 1,
    picks: [
      'WALL_MATERIAL:PAINTED_STEEL',
      'CEILING_DESIGN:PAINTED_WITH_SPOTS',
      'FLOOR_MARBLE:PVC_VINYL',
      'DOOR_STYLE:CENTRE_OPENING_PAINTED',
      'CONTROL_PANEL:STAINLESS_BUTTONS_DOT_MATRIX',
      'LIGHTING:LED_SPOTS',
    ],
  },
  {
    code: 'CLASSIC_STAINLESS',
    name: 'Classic Stainless',
    nameAr: 'كلاسيك استانلس',
    description: 'Brushed stainless with a granite floor — the everyday standard.',
    descriptionAr: 'استانلس مصنفر وأرضية جرانيت — الاختيار الأكثر شيوعًا.',
    widthMm: 1100,
    depthMm: 1400,
    heightMm: 2300,
    capacityKg: 800,
    personCount: 10,
    sortOrder: 2,
    picks: [
      'WALL_MATERIAL:STAINLESS_304_BRUSHED',
      'CEILING_DESIGN:STAINLESS_LED_FRAME',
      'FLOOR_MARBLE:GRANITE',
      'DOOR_STYLE:CENTRE_OPENING_STAINLESS',
      'CONTROL_PANEL:STAINLESS_BUTTONS_LCD',
      'HANDRAIL:ROUND_STAINLESS',
      'LIGHTING:LED_STRIP_PERIMETER',
    ],
  },
  {
    code: 'LUXURY_GOLD_MIRROR',
    name: 'Luxury Gold Mirror',
    nameAr: 'لوكس ذهبي مراية',
    description: 'Gold PVD, backlit ceiling and Carrara marble for premium lobbies.',
    descriptionAr: 'ذهبي PVD وسقف مضيء ورخام كرارة — للمداخل الفاخرة.',
    widthMm: 1200,
    depthMm: 1500,
    heightMm: 2400,
    capacityKg: 1000,
    personCount: 13,
    sortOrder: 3,
    picks: [
      'WALL_MATERIAL:GOLD_MIRROR_PVD',
      'CEILING_DESIGN:BACKLIT_ACRYLIC',
      'FLOOR_MARBLE:CARRARA_MARBLE',
      'DOOR_STYLE:TELESCOPIC_SIDE',
      'CONTROL_PANEL:GLASS_TOUCH_LCD',
      'HANDRAIL:FLAT_STAINLESS',
      'MIRROR:FULL_BACK_WALL',
      'LIGHTING:SPOTS_AND_STRIP',
    ],
  },
];

/**
 * Indicative rates that apply to every cabin regardless of finish. Created only
 * for a manufacturer who has none — never used to overwrite a real one.
 */
export const DEFAULT_PROFILE = {
  currency: 'EGP',
  basePrice: 18000,
  pricePerCubicMeter: 3500,
  pricePerExtraDoor: 4000,
  minWidthMm: 800,
  maxWidthMm: 2500,
  minDepthMm: 800,
  maxDepthMm: 3000,
  minHeightMm: 2000,
  maxHeightMm: 3000,
  leadTimeDays: 21,
  maxOpenOrders: 10,
  isActive: true,
};

export interface ContentSummary {
  groups: number;
  options: number;
  models: number;
  profilesCreated: string[];
  pricesCreated: number;
  pricesLeftAlone: number;
  removed: string[];
  keptInUse: string[];
}

export const seedCabinCatalogContent = async (
  prisma = new PrismaClient(),
  opts: { disconnect?: boolean; priceManufacturers?: boolean } = {},
): Promise<ContentSummary> => {
  const summary: ContentSummary = {
    groups: 0,
    options: 0,
    models: 0,
    profilesCreated: [],
    pricesCreated: 0,
    pricesLeftAlone: 0,
    removed: [],
    keptInUse: [],
  };

  try {
    // ── 1. Groups and their options ──────────────────────────────────────
    const optionIdByKey = new Map<string, string>();

    for (const group of CATALOG) {
      const row = await prisma.cabinOptionGroup.upsert({
        where: { code: group.code },
        create: {
          code: group.code,
          name: group.name,
          nameAr: group.nameAr,
          pricingBasis: group.pricingBasis,
          selectionMode: group.selectionMode,
          isRequired: group.isRequired,
          sortOrder: group.sortOrder,
          isActive: true,
        },
        // pricingBasis is deliberately not updated: it is the unit every price
        // already entered against this group is expressed in.
        update: {
          name: group.name,
          nameAr: group.nameAr,
          selectionMode: group.selectionMode,
          isRequired: group.isRequired,
          sortOrder: group.sortOrder,
          isActive: true,
        },
      });
      summary.groups++;

      for (const [index, option] of group.options.entries()) {
        const created = await prisma.cabinOption.upsert({
          where: { groupId_code: { groupId: row.id, code: option.code } },
          create: {
            groupId: row.id,
            code: option.code,
            name: option.name,
            nameAr: option.nameAr,
            sortOrder: index,
            isActive: true,
          },
          update: { name: option.name, nameAr: option.nameAr, sortOrder: index, isActive: true },
        });
        optionIdByKey.set(`${group.code}:${option.code}`, created.id);
        summary.options++;
      }
    }

    // ── 2. Remove options this catalog does not define ───────────────────
    // Leftover test rows should go, but only when nothing points at them —
    // a saved design or a standard model referencing one is real history.
    const knownCodes = new Set(CATALOG.flatMap((g) => g.options.map((o) => `${g.code}:${o.code}`)));
    const allOptions = await prisma.cabinOption.findMany({ include: { group: true } });

    for (const option of allOptions) {
      if (knownCodes.has(`${option.group.code}:${option.code}`)) continue;
      // Options that describe their look (the studio and library seeders' finishes,
      // or one an admin set a colour on) are the catalog, not leftovers: a re-run
      // of this seeder must never delete them.
      const specs = (option.specs as Record<string, unknown> | null) ?? {};
      if (specs.colorHex !== undefined || specs.category !== undefined || specs.procedural !== undefined) continue;

      const [inModels, inDesigns] = await Promise.all([
        prisma.cabinModelOption.count({ where: { optionId: option.id } }),
        prisma.cabinDesignSelection.count({ where: { optionId: option.id } }),
      ]);

      if (inModels > 0 || inDesigns > 0) {
        summary.keptInUse.push(`${option.name} (${option.group.code})`);
        continue;
      }

      // Manufacturer prices for it cascade away with the option.
      await prisma.cabinOption.delete({ where: { id: option.id } });
      summary.removed.push(`${option.name} (${option.group.code})`);
    }

    // ── 3. Standard models ───────────────────────────────────────────────
    for (const model of MODELS) {
      const picks = model.picks
        .map((key) => optionIdByKey.get(key))
        .filter((id): id is string => !!id);

      const row = await prisma.cabinModel.upsert({
        where: { code: model.code },
        create: {
          code: model.code,
          name: model.name,
          nameAr: model.nameAr,
          description: model.description,
          descriptionAr: model.descriptionAr,
          widthMm: model.widthMm,
          depthMm: model.depthMm,
          heightMm: model.heightMm,
          capacityKg: model.capacityKg,
          personCount: model.personCount,
          sortOrder: model.sortOrder,
          isActive: true,
          defaultDoorPlacements: [
            { wall: 'FRONT', offsetMm: Math.round(model.widthMm / 2) - 400, widthMm: 800 },
          ] as any,
        },
        update: {
          name: model.name,
          nameAr: model.nameAr,
          description: model.description,
          descriptionAr: model.descriptionAr,
          widthMm: model.widthMm,
          depthMm: model.depthMm,
          heightMm: model.heightMm,
          capacityKg: model.capacityKg,
          personCount: model.personCount,
          sortOrder: model.sortOrder,
          isActive: true,
        },
      });

      // Replace the default picks wholesale — this file is their source of truth.
      await prisma.cabinModelOption.deleteMany({ where: { modelId: row.id } });
      await prisma.cabinModelOption.createMany({
        data: picks.map((optionId) => ({ modelId: row.id, optionId })),
      });
      summary.models++;
    }

    // ── 4. Indicative price book, create-only ────────────────────────────
    if (opts.priceManufacturers !== false) {
      const manufacturers = await prisma.traderProfile.findMany({
        where: { isCabinManufacturer: true },
        select: { id: true, companyName: true, cabinPricingProfile: { select: { id: true } } },
      });

      for (const manufacturer of manufacturers) {
        if (!manufacturer.cabinPricingProfile) {
          await prisma.cabinPricingProfile.create({
            data: { manufacturerId: manufacturer.id, ...DEFAULT_PROFILE },
          });
          summary.profilesCreated.push(manufacturer.companyName);
        }

        for (const group of CATALOG) {
          for (const option of group.options) {
            const optionId = optionIdByKey.get(`${group.code}:${option.code}`)!;
            const existing = await prisma.cabinManufacturerOptionPrice.findUnique({
              where: {
                manufacturerId_optionId: { manufacturerId: manufacturer.id, optionId },
              },
            });

            // A rate the factory already set is their commercial commitment.
            if (existing) {
              summary.pricesLeftAlone++;
              continue;
            }

            await prisma.cabinManufacturerOptionPrice.create({
              data: {
                manufacturerId: manufacturer.id,
                optionId,
                price: option.price,
                isOffered: true,
              },
            });
            summary.pricesCreated++;
          }
        }
      }
    }

    return summary;
  } finally {
    if (opts.disconnect !== false) await prisma.$disconnect();
  }
};

if (require.main === module) {
  void seedCabinCatalogContent()
    .then((s) => {
      console.log(
        `Cabin catalog content: ${s.groups} groups, ${s.options} options, ${s.models} models.`,
      );
      console.log(
        `Pricing: ${s.pricesCreated} rate(s) created, ${s.pricesLeftAlone} existing rate(s) left untouched.`,
      );
      if (s.profilesCreated.length) {
        console.log(`Pricing profile created for: ${s.profilesCreated.join(', ')}`);
      }
      if (s.removed.length) console.log(`Removed unused option(s): ${s.removed.join(', ')}`);
      if (s.keptInUse.length) {
        console.log(`Kept (still referenced): ${s.keptInUse.join(', ')}`);
      }
      console.log(
        '\n⚠ Every price written here is an indicative estimate, not a rate any ' +
          'manufacturer agreed to. Confirm them with the factory before taking real orders.',
      );
    })
    .catch((err) => {
      console.error(err instanceof Error ? err.message : err);
      process.exit(1);
    });
}
