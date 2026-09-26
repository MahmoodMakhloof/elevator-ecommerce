import { PrismaClient } from '@prisma/client';

/**
 * Design-Your-Cabin fixtures for e2e tests. Seeds a cabin manufacturer
 * (TraderProfile isCabinManufacturer:true) with a deterministic pricing
 * profile + one WALL material, one CEILING material, one floor option and
 * one door style — enough to produce an exact, hand-computable quote.
 *
 * Does NOT run the full prisma/seed-cabin.ts — only the minimal rows a suite
 * needs, inserted directly.
 *
 * ── Pinned quote (validQuoteBody against the default profile) ──
 *   Dimensions 1500x1000x2000 mm  -> W=1.5 D=1.0 H=2.0
 *     volume=3.0  floorArea=1.5  wallArea=2*(1.5+1.0)*2.0=10.0
 *   base    = 10000 + 1000*3.0          = 13000
 *   wall    = 1000  + 500*10.0          = 6000
 *   ceiling = 500   + 300*1.5           = 950
 *   floor   = 0     + 800*1.5           = 1200
 *   doors   = 200*1 (style) + 500*0     = 200
 *   manufacturerPrice                   = 21350
 *   commissionRate (default 2.5%)       = 2.5
 *   platformMarkup = round2(21350*0.025)= 533.75
 *   total                               = 21883.75
 */

let counter = 0;
const uniq = () => `${Date.now()}-${++counter}-${process.pid}`;

export interface SeededCabinManufacturer {
  manufacturerId: string; // TraderProfile.id
  userId: string;
  wallMaterialId: string;
  ceilingMaterialId: string;
  floorOptionId: string;
  doorStyleId: string;
  inactiveMaterialId: string; // an isActive:false WALL material (must be hidden)
  pricingProfileId: string;
}

// Cabin platform markup tracks the CABIN_COMMISSION_RATE policy default (4%):
// platformMarkup = round2(manufacturerPrice * 0.04) = 854; total = 21350 + 854.
export const PINNED = {
  manufacturerPrice: 21350,
  commissionRate: 4,
  platformMarkup: 854,
  total: 22204,
  breakdown: { base: 13000, wall: 6000, ceiling: 950, floor: 1200, doors: 200 },
};

/**
 * Create a fully-stocked cabin manufacturer with a deterministic catalog.
 * `overrides` apply to the TraderProfile (companyName, isActive, isCabinManufacturer,
 * customCommissionRate, ...). `pricing` overrides the pricing profile.
 */
export async function seedCabinManufacturer(
  prisma: PrismaClient,
  overrides: Record<string, any> = {},
  pricing: Record<string, any> = {},
): Promise<SeededCabinManufacturer> {
  const n = uniq();
  const { companyName, ...profileRest } = overrides;

  const user = await prisma.user.create({
    data: {
      email: `cabin-mfg-${n}@test.local`,
      password: 'not-a-real-hash',
      name: `Cabin Mfg ${n}`,
      role: 'CABIN_MANUFACTURER',
      isActive: true,
    },
  });

  const profile = await prisma.traderProfile.create({
    data: {
      userId: user.id,
      companyName: companyName ?? `Cabin Co ${n}`,
      companySlug: `cabin-co-${n}`,
      isVerified: true,
      isActive: true,
      isCabinManufacturer: true,
      ...profileRest,
    },
  });
  const manufacturerId = profile.id;

  const profileRow = await prisma.cabinPricingProfile.create({
    data: {
      manufacturerId,
      currency: 'EGP',
      basePrice: 10000,
      pricePerCubicMeter: 1000,
      pricePerExtraDoor: 500,
      minWidthMm: 800,
      maxWidthMm: 2500,
      minDepthMm: 800,
      maxDepthMm: 3000,
      minHeightMm: 1800,
      maxHeightMm: 3000,
      leadTimeDays: 14,
      isActive: true,
      ...pricing,
    },
  });

  const wall = await prisma.cabinMaterial.create({
    data: {
      manufacturerId,
      kind: 'WALL',
      name: 'Oak Panel',
      priceModifier: 1000,
      pricePerSqM: 500,
      isActive: true,
      sortOrder: 1,
    },
  });

  const ceiling = await prisma.cabinMaterial.create({
    data: {
      manufacturerId,
      kind: 'CEILING',
      name: 'LED Ceiling',
      priceModifier: 500,
      pricePerSqM: 300,
      isActive: true,
      sortOrder: 1,
    },
  });

  const inactiveWall = await prisma.cabinMaterial.create({
    data: {
      manufacturerId,
      kind: 'WALL',
      name: 'Discontinued Panel',
      priceModifier: 9999,
      pricePerSqM: 9999,
      isActive: false,
      sortOrder: 2,
    },
  });

  const floor = await prisma.cabinFloorOption.create({
    data: {
      manufacturerId,
      isMarble: true,
      name: 'Carrara Marble',
      priceModifier: 0,
      pricePerSqM: 800,
      isActive: true,
      sortOrder: 1,
    },
  });

  const door = await prisma.cabinDoorStyle.create({
    data: {
      manufacturerId,
      name: 'Center Opening',
      priceModifier: 200,
      isActive: true,
      sortOrder: 1,
    },
  });

  return {
    manufacturerId,
    userId: user.id,
    wallMaterialId: wall.id,
    ceilingMaterialId: ceiling.id,
    floorOptionId: floor.id,
    doorStyleId: door.id,
    inactiveMaterialId: inactiveWall.id,
    pricingProfileId: profileRow.id,
  };
}

/** A valid quote/design body that resolves to the PINNED numbers above. */
export function validQuoteBody(mfg: SeededCabinManufacturer) {
  return {
    widthMm: 1500,
    depthMm: 1000,
    heightMm: 2000,
    wallMaterialId: mfg.wallMaterialId,
    ceilingMaterialId: mfg.ceilingMaterialId,
    floorOptionId: mfg.floorOptionId,
    doorStyleId: mfg.doorStyleId,
    doorPlacements: [{ wall: 'FRONT', offsetMm: 300, widthMm: 900 }],
  };
}

/** validQuoteBody plus a manufacturerId field (for POST /cabin/designs). */
export function validDesignBody(mfg: SeededCabinManufacturer) {
  return { manufacturerId: mfg.manufacturerId, ...validQuoteBody(mfg) };
}


// ════════════════════════════════════════════════════════════════════
// Standard catalog fixtures
//
// The platform owns the catalog and every manufacturer prices the same options,
// which is what lets the engine compare them and pick one. These fixtures build
// that world: one catalog, and manufacturers with their own price books.
//
// ── Pinned quote (validStandardDesignBody against DEFAULT_PRICE_BOOK) ──
//   Dimensions 1500x1000x2100 mm -> W=1.5 D=1.0 H=2.1
//   (heightMm is 2100, not 2000: the PASSENGER elevator-type profile
//   (elevator-types.ts) enforces a 2100mm minimum cabin height, and this
//   fixture now runs through designProblem() via the real /cabin/designs and
//   /cabin/quote endpoints — 2026-09-27, Montra Cabin Studio Task 2.)
//     volume=3.15  floorArea=1.5  wallArea=2*(1.5+1.0)*2.1=10.5
//   base    = 10000 + 1000*3.15       = 13150
//   wall    = 500 * 10.5              =  5250
//   ceiling = 300 *  1.5              =   450
//   floor   = 800 *  1.5              =  1200
//   door    = 200 *  1                =   200
//   cost                              = 20250
//   total   = 20250 * 1.04 (cabin 4%) = 21060
// ════════════════════════════════════════════════════════════════════

export interface SeededStandardCatalog {
  groups: { wall: string; ceiling: string; floor: string; door: string };
  options: { wall: string; ceiling: string; floor: string; door: string };
  /** An inactive option — must never be quotable. */
  inactiveOptionId: string;
}

export const DEFAULT_PRICE_BOOK = { wall: 500, ceiling: 300, floor: 800, door: 200 };

export const PINNED_STANDARD = {
  cost: 20250,
  commissionRate: 4,
  total: 21060,
  baseAmount: 13150,
  lines: { wall: 5250, ceiling: 450, floor: 1200, door: 200 },
};

/** The admin-owned catalog: four canonical groups with one option each. */
export async function seedStandardCatalog(
  prisma: PrismaClient,
): Promise<SeededStandardCatalog> {
  const mk = async (
    code: string,
    name: string,
    pricingBasis: any,
    sortOrder: number,
    optionName: string,
  ) => {
    const group = await prisma.cabinOptionGroup.create({
      data: {
        code,
        name,
        pricingBasis,
        selectionMode: 'SINGLE',
        isRequired: true,
        sortOrder,
        isActive: true,
      },
    });
    const option = await prisma.cabinOption.create({
      data: { groupId: group.id, code: `${code}_1`, name: optionName, isActive: true },
    });
    return { groupId: group.id, optionId: option.id };
  };

  const wall = await mk('WALL_MATERIAL', 'Wall material', 'PER_SQM_WALL', 1, 'Oak Panel');
  const ceiling = await mk('CEILING_DESIGN', 'Ceiling', 'PER_SQM_CEILING', 2, 'LED Ceiling');
  const floor = await mk('FLOOR_MARBLE', 'Floor', 'PER_SQM_FLOOR', 3, 'Carrara Marble');
  const door = await mk('DOOR_STYLE', 'Door style', 'PER_DOOR', 4, 'Center Opening');

  const inactive = await prisma.cabinOption.create({
    data: {
      groupId: wall.groupId,
      code: 'WALL_MATERIAL_DISCONTINUED',
      name: 'Discontinued Panel',
      isActive: false,
    },
  });

  return {
    groups: {
      wall: wall.groupId,
      ceiling: ceiling.groupId,
      floor: floor.groupId,
      door: door.groupId,
    },
    options: {
      wall: wall.optionId,
      ceiling: ceiling.optionId,
      floor: floor.optionId,
      door: door.optionId,
    },
    inactiveOptionId: inactive.id,
  };
}

export interface SeededPricedManufacturer {
  manufacturerId: string;
  userId: string;
}

/**
 * A manufacturer with a pricing profile and a price book against the standard
 * catalog. `prices` overrides individual rates; passing null for one leaves it
 * unpriced, which is what makes them ineligible.
 */
export async function seedPricedManufacturer(
  prisma: PrismaClient,
  catalog: SeededStandardCatalog,
  opts: {
    prices?: Partial<Record<keyof typeof DEFAULT_PRICE_BOOK, number | null>>;
    profile?: Record<string, any>;
    trader?: Record<string, any>;
  } = {},
): Promise<SeededPricedManufacturer> {
  const n = uniq();
  const { companyName, ...traderRest } = opts.trader ?? {};

  const user = await prisma.user.create({
    data: {
      email: `cabin-priced-${n}@test.local`,
      password: 'not-a-real-hash',
      name: `Cabin Priced ${n}`,
      role: 'CABIN_MANUFACTURER',
      isActive: true,
    },
  });

  const profile = await prisma.traderProfile.create({
    data: {
      userId: user.id,
      companyName: companyName ?? `Priced Cabin Co ${n}`,
      companySlug: `priced-cabin-co-${n}`,
      isVerified: true,
      isActive: true,
      isCabinManufacturer: true,
      ...traderRest,
    },
  });

  await prisma.cabinPricingProfile.create({
    data: {
      manufacturerId: profile.id,
      currency: 'EGP',
      basePrice: 10000,
      pricePerCubicMeter: 1000,
      pricePerExtraDoor: 500,
      minWidthMm: 800,
      maxWidthMm: 2500,
      minDepthMm: 800,
      maxDepthMm: 3000,
      minHeightMm: 1800,
      maxHeightMm: 3000,
      leadTimeDays: 14,
      maxOpenOrders: 10,
      isActive: true,
      ...(opts.profile ?? {}),
    },
  });

  const rates = { ...DEFAULT_PRICE_BOOK, ...(opts.prices ?? {}) };
  for (const key of ['wall', 'ceiling', 'floor', 'door'] as const) {
    const price = rates[key];
    if (price === null || price === undefined) continue; // deliberately unpriced
    await prisma.cabinManufacturerOptionPrice.create({
      data: {
        manufacturerId: profile.id,
        optionId: catalog.options[key],
        price,
        isOffered: true,
      },
    });
  }

  return { manufacturerId: profile.id, userId: user.id };
}

/** A design body that resolves to the PINNED_STANDARD numbers above. */
export function validStandardDesignBody(catalog: SeededStandardCatalog) {
  return {
    widthMm: 1500,
    depthMm: 1000,
    heightMm: 2100,
    doorPlacements: [{ wall: 'FRONT', offsetMm: 300, widthMm: 900 }],
    optionIds: [
      catalog.options.wall,
      catalog.options.ceiling,
      catalog.options.floor,
      catalog.options.door,
    ],
  };
}
