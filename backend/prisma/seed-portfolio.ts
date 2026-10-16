/**
 * seed-portfolio.ts
 * -----------------
 * Moves the "latest works" and "our clients" content from the old WordPress
 * site into the marketplace:
 *   - 4 completed projects (with their photos) → completed_projects (published)
 *   - 5 client logos                          → showcase_clients (published)
 *
 * Images are downloaded from the old site ONCE into <cwd>/uploads/portfolio/
 * (the same static root admin uploads are served from), so the storefront no
 * longer depends on the old host. A file already on disk is reused.
 *
 * Runs on every deploy but does its work ONCE: after a run that imported
 * everything, uploads/portfolio/.seeded is written and later runs exit early,
 * so a project or client the admin deleted is never brought back. Within a
 * run, projects are matched by title and clients by name; existing rows are
 * left alone (admin edits are kept) unless PORTFOLIO_FORCE=1. A record whose
 * image can't be fetched is skipped (never created image-less) and the marker
 * is not written, so the next deploy retries it.
 *
 * Env:
 *   BACKEND_URL           public API origin used in the stored image URLs
 *                         (e.g. https://api.montralift.com) — REQUIRED in prod
 *   OLD_SITE_URL          defaults to the old Hostinger site
 *   PORTFOLIO_FORCE=1     overwrite existing rows with the seed values
 *
 * Run (from backend/):  npx ts-node prisma/seed-portfolio.ts
 */
import { PrismaClient } from "@prisma/client";
import { existsSync } from "fs";
import { mkdir, writeFile } from "fs/promises";
import { join } from "path";

const OLD_SITE = (process.env.OLD_SITE_URL || "https://lightgoldenrodyellow-frog-140756.hostingersite.com").replace(/\/$/, "");
const MEDIA = `${OLD_SITE}/wp-content/uploads/2025/03`;
const BACKEND = (process.env.BACKEND_URL || `http://localhost:${process.env.PORT || 4422}`).replace(/\/$/, "");
const FORCE = process.env.PORTFOLIO_FORCE === "1";
const DIR = join(process.cwd(), "uploads", "portfolio");

const MAX_BYTES = 5 * 1024 * 1024;
const TYPES: Record<string, string> = { "image/webp": "webp", "image/png": "png", "image/jpeg": "jpg", "image/svg+xml": "svg" };

const PROJECTS = [
  {
    key: "iconic-resort",
    src: `${MEDIA}/${encodeURIComponent("ايكونيك-ريزورت")}.webp`,
    title: "Iconic Resort Compound",
    titleAr: "كمبوند ايكونيك ريزورت",
    governorate: "الغردقة",
    buildingType: "كمبوند سياحي",
    floors: 6,
    elevatorsCount: 6,
    description: "توريد وتركيب 6 مصاعد ركاب لكمبوند ايكونيك ريزورت بمنطقة الهضبة في الغردقة، لصالح شركة إمبرور للتطوير العقاري. المباني من 6 أدوار.",
    sortOrder: 1,
  },
  {
    key: "police-buildings",
    src: `${MEDIA}/${encodeURIComponent("مبني-الشرطة")}.webp`,
    title: "Police Residential Buildings",
    titleAr: "عمارات الشرطة",
    governorate: "الإسكندرية",
    buildingType: "سكني",
    floors: 8,
    elevatorsCount: 6,
    description: "توريد وتركيب 6 مصاعد لعمارات الشرطة بمنطقة سموحة في الإسكندرية. المباني من 8 أدوار.",
    sortOrder: 2,
  },
  {
    key: "tax-building",
    src: `${MEDIA}/${encodeURIComponent("الضرائب")}.webp`,
    title: "Tax Authority Building",
    titleAr: "مبنى الضرائب",
    governorate: "السويس",
    buildingType: "إداري حكومي",
    floors: 8,
    elevatorsCount: 3,
    description: "توريد وتركيب 3 مصاعد لمبنى مصلحة الضرائب في السويس. المبنى من 8 أدوار.",
    sortOrder: 3,
  },
  {
    key: "aqua-tropical",
    src: `${MEDIA}/${encodeURIComponent("اكوا")}.webp`,
    title: "Aqua Tropical Resort Compound",
    titleAr: "كمبوند أكوا تروبيكال ريزورت",
    governorate: "الغردقة",
    buildingType: "كمبوند سياحي",
    floors: 6,
    elevatorsCount: 6,
    description: "توريد وتركيب 6 مصاعد لكمبوند أكوا تروبيكال ريزورت على طريق الجونة في الغردقة، لصالح شركة المصريين للإسكان والتنمية والتعمير. المباني من 6 أدوار.",
    sortOrder: 4,
  },
];

const CLIENTS = [
  { key: "armed-forces", src: `${MEDIA}/elaosboa69145-2694930219-removebg-preview.png`, name: "Egyptian Armed Forces", nameAr: "القوات المسلحة المصرية", sortOrder: 1 },
  { key: "ministry-of-interior", src: `${MEDIA}/41-413292_-hd-png-download-3728327689-removebg-preview.png`, name: "Ministry of Interior", nameAr: "وزارة الداخلية", sortOrder: 2 },
  { key: "egyptian-tax-authority", src: `${MEDIA}/media-4186152318-removebg-preview.png`, name: "Egyptian Tax Authority", nameAr: "مصلحة الضرائب المصرية", sortOrder: 3 },
  { key: "emperor-developments", src: `${MEDIA}/logo-black.svg`, name: "Emperor Developments", nameAr: "إمبرور للتطوير العقاري", sortOrder: 4 },
  {
    key: "egyptians-housing",
    src: `${MEDIA}/egyptians-housing-development-and-reconstruction-600-removebg-preview.png`,
    name: "Egyptians Housing Development & Reconstruction",
    nameAr: "المصريين للإسكان والتنمية والتعمير",
    sortOrder: 5,
  },
];

/** An SVG is only kept if it carries nothing executable (it is served from /uploads). */
function safeSvg(buf: Buffer): boolean {
  const s = buf.toString("utf8");
  return /<svg[\s>]/i.test(s) && !/<script|<foreignObject|\son\w+\s*=|javascript:|<iframe|<embed|<object/i.test(s);
}

/** Downloads `src` once into uploads/portfolio/<key>.<ext>; returns the public URL or null. */
async function localCopy(key: string, src: string): Promise<string | null> {
  for (const ext of Object.values(TYPES)) {
    if (existsSync(join(DIR, `${key}.${ext}`))) return `${BACKEND}/uploads/portfolio/${key}.${ext}`;
  }
  try {
    const res = await fetch(src, { signal: AbortSignal.timeout(30_000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const type = (res.headers.get("content-type") || "").split(";")[0].trim();
    const ext = TYPES[type];
    if (!ext) throw new Error(`unexpected content-type ${type || "(none)"}`);
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length === 0 || buf.length > MAX_BYTES) throw new Error(`bad size ${buf.length}`);
    if (ext === "svg" && !safeSvg(buf)) throw new Error("SVG rejected (not a plain vector logo)");
    await mkdir(DIR, { recursive: true });
    await writeFile(join(DIR, `${key}.${ext}`), buf);
    console.log(`  ⬇️  ${key}.${ext} (${Math.round(buf.length / 1024)} KB)`);
    return `${BACKEND}/uploads/portfolio/${key}.${ext}`;
  } catch (e) {
    console.warn(`  ⚠️  could not fetch ${src}: ${(e as Error).message}`);
    return null;
  }
}

const MARKER = join(DIR, ".seeded");

export async function seedPortfolio(prisma: PrismaClient) {
  if (existsSync(MARKER) && !FORCE) {
    console.log("🏗️  Portfolio already imported — nothing to do");
    return;
  }
  let failed = 0;
  if (!process.env.BACKEND_URL) console.warn(`⚠️  BACKEND_URL not set — image URLs will use ${BACKEND}`);

  console.log("🏗️  Completed projects");
  for (const { key, src, ...p } of PROJECTS) {
    const existing = await prisma.completedProject.findFirst({ where: { OR: [{ title: p.title }, { titleAr: p.titleAr }] } });
    if (existing && !FORCE) {
      console.log(`  ↩︎  ${p.titleAr} exists — kept`);
      continue;
    }
    const url = await localCopy(`project-${key}`, src);
    if (!url) {
      failed++;
      continue;
    }
    const data = { ...p, images: [url], isPublished: true };
    if (existing) await prisma.completedProject.update({ where: { id: existing.id }, data });
    else await prisma.completedProject.create({ data });
    console.log(`  ✅ ${p.titleAr}`);
  }

  console.log("🤝 Showcase clients");
  for (const { key, src, ...c } of CLIENTS) {
    const existing = await prisma.showcaseClient.findFirst({ where: { OR: [{ name: c.name }, { nameAr: c.nameAr }] } });
    if (existing && !FORCE) {
      console.log(`  ↩︎  ${c.nameAr} exists — kept`);
      continue;
    }
    const url = await localCopy(`client-${key}`, src);
    if (!url) {
      failed++;
      continue;
    }
    const data = { ...c, logo: url, isPublished: true };
    if (existing) await prisma.showcaseClient.update({ where: { id: existing.id }, data });
    else await prisma.showcaseClient.create({ data });
    console.log(`  ✅ ${c.nameAr}`);
  }

  if (failed === 0) {
    await mkdir(DIR, { recursive: true });
    await writeFile(MARKER, new Date().toISOString());
  } else {
    console.warn(`⚠️  ${failed} image(s) could not be fetched — will retry on the next run`);
  }
}

if (require.main === module) {
  const prisma = new PrismaClient();
  seedPortfolio(prisma)
    .catch((e) => {
      console.error(e);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
