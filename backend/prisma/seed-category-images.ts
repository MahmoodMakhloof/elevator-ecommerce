/**
 * seed-category-images.ts
 * -----------------------
 * Gives each TOP-LEVEL category a representative photo so the marketplace home
 * page "Shop by Category" section and the /categories page render real imagery
 * instead of the grey <Package> placeholder.
 *
 * The images are real product photos already in the deployed catalog media
 * (served by the backend at /uploads/catalog/media/products/...). Reusing them
 * means there are NO new asset files to deploy — this is a DB-only change.
 * Each pick was chosen to read clearly as its category and to be free of any
 * competitor watermark/branding.
 *
 * Idempotent + safe to re-run: only UPDATEs existing rows (updateMany by slug),
 * no inserts/deletes. Slugs that don't exist are simply skipped.
 *
 * Base URL is configurable so this also works against staging/local:
 *   CATEGORY_IMAGE_BASE=https://api.montralift.com/uploads/catalog/media/products (default, prod)
 *
 * Run (against whatever DATABASE_URL points at):
 *   npx ts-node prisma/seed-category-images.ts
 */
import { PrismaClient } from "@prisma/client";

const BASE =
  process.env.CATEGORY_IMAGE_BASE ||
  "https://api.montralift.com/uploads/catalog/media/products";
const img = (relPath: string) => `${BASE}/${relPath}`;

// One representative, watermark-free product photo per top-level category slug.
// Keyed on the real curated taxonomy slugs (see catalog-data/raw/categories.curated.json).
const categoryImages: Record<string, string> = {
  doors: img("automatic-door-internal-selcom-cm/9109a6b6e304.webp"), // stainless landing door
  "rails-and-frame": img("rail-guide-mm-italian/46d64f055032.webp"), // machined guide rail
  "machines-and-traction": img("machine-alberto-sassi-kw-spain/464f1a82daa8.webp"), // traction machine
  "control-systems": img("inverter-kw-schneider-atvhm-v/4805a7fac538.webp"), // Schneider inverter
  "electrical-components": img("contactors-mitsubishi-amp/6671d888fb59.webp"), // Mitsubishi contactor
  "safety-components": img("photocelllens/245eb8c6f18f.webp"), // light curtain
  "cables-and-wiring": img("elec-flat-cable-draka-italy/d487fc0c3f27.webp"), // flat travelling cable
  "cabins-and-fixtures": img("elevator-panorama-cabinet-otp/9674057fed0a.webp"), // panoramic cabin
  "home-lifts": img("pollock-luxury-home-lift-otak/e15c9f8c7605.webp"), // glass home lift
};

export async function applyCategoryImages(prisma: PrismaClient) {
  console.log("🖼️  Applying representative images to top-level categories...\n");
  let updated = 0;
  let missing = 0;
  for (const [slug, image] of Object.entries(categoryImages)) {
    const res = await prisma.category.updateMany({ where: { slug }, data: { image } });
    if (res.count === 0) {
      missing++;
      console.warn(`  ⚠️  no category with slug "${slug}" — skipped`);
    } else {
      updated += res.count;
      console.log(`  ✅ ${slug} -> ${image}`);
    }
  }
  console.log(`\n✅ Categories updated: ${updated}${missing ? `, skipped: ${missing}` : ""}`);
  console.log("Image base:", BASE);
}

// Standalone: npx ts-node prisma/seed-category-images.ts
if (require.main === module) {
  const prisma = new PrismaClient();
  applyCategoryImages(prisma)
    .catch((e) => {
      console.error(e);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
