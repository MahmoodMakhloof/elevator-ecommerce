/**
 * Idempotent seed for the "Design Your Cabin" feature.
 *
 * Creates ONE cabin manufacturer (role: CABIN_MANUFACTURER, reusing TraderProfile)
 * with a small per-manufacturer catalog: wall/ceiling materials, floor/marble (الرخامة)
 * options, door styles, and a pricing profile.
 *
 * Safe to run repeatedly: the user/profile/pricing are upserted, and the catalog rows
 * are scoped-deleted then recreated for this manufacturer only. It does NOT touch any
 * other seed data.
 *
 *   npm run prisma:seed:cabin
 */
import { PrismaClient } from "@prisma/client";
import * as bcrypt from "bcrypt";
import { assertNotProductionSeed, assertNoDefaultPasswordsInProduction } from './seed-guard';
import { ELEVATOR_TYPES } from '../src/cabin/elevator-types';

const prisma = new PrismaClient();

const MANUFACTURER_EMAIL = "cabin1@montralift.com";

/**
 * Wide enough pricing-profile bounds to build every elevator type + size
 * preset the studio offers — min of every type's minimum, max of every type's
 * maximum (from ELEVATOR_TYPES' own limits, never hand-typed) — so this demo
 * manufacturer never 422s a reference design (e.g. FRT_INDUSTRIAL_PALLET,
 * 1500x2700x2300) for being outside its own bounds.
 *
 * Exported so tests can assert the seeded market against the same derivation
 * rather than duplicating (and silently drifting from) these numbers.
 */
export const STUDIO_PRICING_BOUNDS = ELEVATOR_TYPES.reduce(
  (acc, t) => ({
    minWidthMm: Math.min(acc.minWidthMm, t.limits.minWidthMm),
    maxWidthMm: Math.max(acc.maxWidthMm, t.limits.maxWidthMm),
    minDepthMm: Math.min(acc.minDepthMm, t.limits.minDepthMm),
    maxDepthMm: Math.max(acc.maxDepthMm, t.limits.maxDepthMm),
    minHeightMm: Math.min(acc.minHeightMm, t.limits.minHeightMm),
    maxHeightMm: Math.max(acc.maxHeightMm, t.limits.maxHeightMm),
  }),
  {
    minWidthMm: Infinity,
    maxWidthMm: -Infinity,
    minDepthMm: Infinity,
    maxDepthMm: -Infinity,
    minHeightMm: Infinity,
    maxHeightMm: -Infinity,
  },
);

async function main() {
  assertNoDefaultPasswordsInProduction('prisma/seed-cabin.ts');
  assertNotProductionSeed(
    'prisma/seed-cabin.ts',
    `creates/resets ${MANUFACTURER_EMAIL} with the well-known password "cabin123"`,
  );

  console.log("🌱 Seeding Design-Your-Cabin manufacturer + catalog...");

  const password = await bcrypt.hash("cabin123", 10);

  // 1. Manufacturer user + TraderProfile (reused, flagged isCabinManufacturer)
  const user = await prisma.user.upsert({
    where: { email: MANUFACTURER_EMAIL },
    update: { password, isActive: true, role: "CABIN_MANUFACTURER" },
    create: {
      email: MANUFACTURER_EMAIL,
      password,
      name: "Royal Cabin Works",
      phone: "+201000000001",
      role: "CABIN_MANUFACTURER",
      isActive: true,
      traderProfile: {
        create: {
          companyName: "Royal Cabin Works",
          companySlug: "royal-cabin-works",
          description: "Bespoke elevator cabin manufacturer — wood, stainless and marble finishes.",
          descriptionAr: "مصنع كبائن مصاعد مخصصة — تشطيبات خشب وستانلس ورخام.",
          phone: "+201000000001",
          city: "Cairo",
          governorate: "Cairo",
          country: "Egypt",
          isVerified: true,
          isActive: true,
          isCabinManufacturer: true,
          defaultCommissionRate: 5,
        },
      },
    },
    include: { traderProfile: true },
  });

  let profile = user.traderProfile;
  if (!profile) {
    const reloaded = await prisma.user.findUniqueOrThrow({
      where: { email: MANUFACTURER_EMAIL },
      include: { traderProfile: true },
    });
    profile = reloaded.traderProfile!;
  }
  // Ensure the flag/rate are set even if the profile already existed
  profile = await prisma.traderProfile.update({
    where: { id: profile.id },
    data: { isCabinManufacturer: true, defaultCommissionRate: 5 },
  });
  const manufacturerId = profile.id;
  console.log(`✅ Manufacturer: ${user.email} (profile ${manufacturerId})`);

  // 2. Pricing profile (one per manufacturer). Bounds come from
  // STUDIO_PRICING_BOUNDS (derived from ELEVATOR_TYPES) so this manufacturer can
  // build every elevator type/size the studio offers — set on `update` too, so a
  // re-run against an existing DB widens bounds left over from before the
  // studio's BED/FREIGHT/HOME types existed, not just on first create.
  await prisma.cabinPricingProfile.upsert({
    where: { manufacturerId },
    update: {
      basePrice: 8000,
      pricePerCubicMeter: 1500,
      pricePerExtraDoor: 1200,
      leadTimeDays: 14,
      isActive: true,
      ...STUDIO_PRICING_BOUNDS,
    },
    create: {
      manufacturerId,
      currency: "EGP",
      basePrice: 8000,
      pricePerCubicMeter: 1500,
      pricePerExtraDoor: 1200,
      leadTimeDays: 14,
      isActive: true,
      ...STUDIO_PRICING_BOUNDS,
    },
  });
  console.log("✅ Pricing profile set");

  // 3. Catalog — scoped reset then recreate (idempotent for this manufacturer only)
  await prisma.cabinMaterial.deleteMany({ where: { manufacturerId } });
  await prisma.cabinFloorOption.deleteMany({ where: { manufacturerId } });
  await prisma.cabinDoorStyle.deleteMany({ where: { manufacturerId } });

  await prisma.cabinMaterial.createMany({
    data: [
      // Wall materials
      { manufacturerId, kind: "WALL", name: "Brushed Stainless Steel", nameAr: "ستانلس مصنفر", priceModifier: 0, pricePerSqM: 900, sortOrder: 1 },
      { manufacturerId, kind: "WALL", name: "Mirror Stainless Steel", nameAr: "ستانلس مرآة", priceModifier: 500, pricePerSqM: 1100, sortOrder: 2 },
      { manufacturerId, kind: "WALL", name: "Oak Wood Panel", nameAr: "خشب سنديان", priceModifier: 1200, pricePerSqM: 1400, sortOrder: 3 },
      { manufacturerId, kind: "WALL", name: "Walnut Wood Panel", nameAr: "خشب جوز", priceModifier: 1800, pricePerSqM: 1700, sortOrder: 4 },
      // Ceiling materials
      { manufacturerId, kind: "CEILING", name: "LED Stainless Ceiling", nameAr: "سقف ستانلس بإضاءة LED", priceModifier: 1500, pricePerSqM: 800, sortOrder: 1 },
      { manufacturerId, kind: "CEILING", name: "Wood Ceiling", nameAr: "سقف خشبي", priceModifier: 1000, pricePerSqM: 1200, sortOrder: 2 },
    ],
  });

  await prisma.cabinFloorOption.createMany({
    data: [
      { manufacturerId, isMarble: true, name: "White Carrara Marble", nameAr: "رخام كرارة أبيض", priceModifier: 0, pricePerSqM: 2200, sortOrder: 1 },
      { manufacturerId, isMarble: true, name: "Black Galaxy Marble", nameAr: "رخام أسود جالاكسي", priceModifier: 800, pricePerSqM: 2600, sortOrder: 2 },
      { manufacturerId, isMarble: true, name: "Beige Marble", nameAr: "رخام بيج", priceModifier: 300, pricePerSqM: 2000, sortOrder: 3 },
      { manufacturerId, isMarble: false, name: "Granite Tile", nameAr: "بلاط جرانيت", priceModifier: 0, pricePerSqM: 1400, sortOrder: 4 },
    ],
  });

  await prisma.cabinDoorStyle.createMany({
    data: [
      { manufacturerId, name: "Center Opening", nameAr: "فتح مركزي", priceModifier: 0, sortOrder: 1 },
      { manufacturerId, name: "Telescopic Side Opening", nameAr: "فتح جانبي تلسكوبي", priceModifier: 1500, sortOrder: 2 },
      { manufacturerId, name: "Glass Panoramic Door", nameAr: "باب زجاجي بانورامي", priceModifier: 3000, sortOrder: 3 },
    ],
  });

  const counts = {
    materials: await prisma.cabinMaterial.count({ where: { manufacturerId } }),
    floors: await prisma.cabinFloorOption.count({ where: { manufacturerId } }),
    doors: await prisma.cabinDoorStyle.count({ where: { manufacturerId } }),
  };
  console.log(`✅ Catalog seeded: ${counts.materials} materials, ${counts.floors} floors, ${counts.doors} door styles`);
  console.log(`\n🔑 Manufacturer login: ${MANUFACTURER_EMAIL} / cabin123\n`);
}

// Guarded so other scripts/tests can import STUDIO_PRICING_BOUNDS without
// triggering the actual seed (which resets a well-known login).
if (require.main === module) {
  main()
    .catch((e) => {
      console.error("❌ Cabin seed failed:", e);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
