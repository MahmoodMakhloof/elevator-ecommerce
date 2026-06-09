/**
 * seed-images.ts
 * ----------------
 * Applies REAL, topically-accurate images to existing data so the apps look
 * production-like for demos/screenshots:
 *   - Category images           (categories.image)
 *   - Product images            (items.images  -> JSON array, round-robin per category)
 *   - Company logos + covers     (trader_profiles.logo / coverImage)
 *
 * Images are real elevator-equipment photos (Wikimedia Commons) and generated
 * brand logos, served by the backend from /uploads/seed (see backend/uploads/seed).
 *
 * Safe to re-run: it only UPDATES existing rows (no inserts/deletes).
 *
 * Run:  npx ts-node prisma/seed-images.ts
 */
import { PrismaClient } from "@prisma/client";

// Backend serves backend/uploads at /uploads, so the seed images live at /uploads/seed.
const BASE = process.env.SEED_IMAGE_BASE || "http://localhost:4422/uploads/seed";
const img = (file: string) => `${BASE}/${file}`;

// One representative image per category (by slug).
const categoryImages: Record<string, string> = {
  motors: img("machine_room_1.jpg"),
  "gearless-motors": img("gearless_motor_1.jpg"),
  "geared-motors": img("geared_motor_1.jpg"),
  doors: img("door_2.jpg"),
  "automatic-doors": img("door_1.jpg"),
  "semi-automatic-doors": img("door_3.jpg"),
  "control-panels": img("control_panel_2.jpg"),
  "plc-panels": img("control_panel_1.jpg"),
  "microprocessor-panels": img("control_panel_3.jpg"),
  cables: img("wire_rope_1.jpg"),
  rails: img("guide_rail_1.jpg"),
  "safety-equipment": img("safety_gear_1.jpg"),
  accessories: img("car_panel_2.jpg"),
};

// Pool of images per category slug; products in a category are assigned round-robin
// so the catalogue shows variety instead of one repeated photo.
const productImagePools: Record<string, string[]> = {
  "gearless-motors": ["gearless_motor_1.jpg", "gearless_motor_2.jpg", "gearless_motor_3.jpg"].map(img),
  "geared-motors": ["geared_motor_1.jpg", "geared_motor_2.jpg", "geared_motor_3.jpg"].map(img),
  "automatic-doors": ["door_1.jpg", "door_2.jpg", "door_3.jpg"].map(img),
  "semi-automatic-doors": ["door_3.jpg", "door_2.jpg"].map(img),
  "plc-panels": ["control_panel_1.jpg", "control_panel_2.jpg", "control_panel_3.jpg"].map(img),
  "microprocessor-panels": ["control_panel_3.jpg", "control_panel_1.jpg", "control_panel_2.jpg"].map(img),
  cables: ["wire_rope_1.jpg", "wire_rope_2.jpg"].map(img),
  rails: ["guide_rail_1.jpg"].map(img),
  "safety-equipment": ["safety_gear_1.jpg", "safety_gear_2.jpg"].map(img),
  accessories: ["car_panel_2.jpg", "car_panel_1.jpg", "car_panel_3.jpg", "cabin_interior_1.jpg"].map(img),
};

// Company logo + cover image per trader companySlug.
const traderImages: Record<string, { logo: string; cover: string }> = {
  "ahmed-elevator-supplies": { logo: img("logos/ahmed.png"), cover: img("machine_room_1.jpg") },
  "mohamed-elevator-solutions": { logo: img("logos/mohamed.png"), cover: img("door_2.jpg") },
  "nile-elevator-parts": { logo: img("logos/nile.png"), cover: img("wire_rope_1.jpg") },
  "delta-lift-components": { logo: img("logos/delta.png"), cover: img("control_panel_1.jpg") },
  "pharaoh-elevators-trading": { logo: img("logos/pharaoh.png"), cover: img("cabin_interior_2.jpg") },
  "elevator-parts-co": { logo: img("logos/elevatorparts.png"), cover: img("gearless_motor_3.jpg") },
};

/**
 * Applies real images to categories, products and trader companies.
 * Only updates existing rows — safe to call from the main seed or standalone.
 */
export async function applyImages(prisma: PrismaClient) {
  console.log("🖼️  Applying real images to existing data...\n");

  // 1) Categories
  let catUpdated = 0;
  for (const [slug, image] of Object.entries(categoryImages)) {
    const res = await prisma.category.updateMany({ where: { slug }, data: { image } });
    catUpdated += res.count;
  }
  console.log(`✅ Categories updated with images: ${catUpdated}`);

  // 2) Products (round-robin within each category)
  const cats = await prisma.category.findMany({ select: { id: true, slug: true } });
  const slugById = new Map(cats.map((c) => [c.id, c.slug]));
  const counters: Record<string, number> = {};
  const items = await prisma.item.findMany({ select: { id: true, categoryId: true } });
  let itemUpdated = 0;
  for (const item of items) {
    const slug = slugById.get(item.categoryId);
    const pool = slug ? productImagePools[slug] : undefined;
    if (!pool || pool.length === 0) continue;
    const idx = (counters[slug!] ?? 0) % pool.length;
    counters[slug!] = (counters[slug!] ?? 0) + 1;
    await prisma.item.update({ where: { id: item.id }, data: { images: [pool[idx]] } });
    itemUpdated++;
  }
  console.log(`✅ Products updated with images: ${itemUpdated}`);

  // 3) Trader companies (logo + cover)
  let traderUpdated = 0;
  for (const [companySlug, { logo, cover }] of Object.entries(traderImages)) {
    const res = await prisma.traderProfile.updateMany({
      where: { companySlug },
      data: { logo, coverImage: cover },
    });
    traderUpdated += res.count;
  }
  console.log(`✅ Trader companies updated with logo + cover: ${traderUpdated}`);

  console.log("\n🎉 Done. Image base:", BASE);
}

// Allow running standalone:  npx ts-node prisma/seed-images.ts
if (require.main === module) {
  const prisma = new PrismaClient();
  applyImages(prisma)
    .catch((e) => {
      console.error(e);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
