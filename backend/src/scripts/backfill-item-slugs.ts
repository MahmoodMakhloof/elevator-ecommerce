/**
 * backfill-item-slugs
 * -------------------
 * Populates `Item.slug` for every existing product so /items/{slug} pages
 * resolve. New items get a slug on create (ItemsService); this fills the
 * historical rows that predate the column.
 *
 * Slugs are Arabic-preserving (see ../common/slug.util) so the URL carries the
 * product's Arabic keyword, e.g. "كالون-باب-نصف-اوتماتيك".
 *
 * Idempotent + safe to re-run: only rows with slug = NULL are touched, so the
 * deploy pipeline runs it after every `prisma migrate deploy` (no-op once full).
 * Lives under src/ (not prisma/) so it compiles into dist/ and runs in the
 * production image, which has no ts-node:
 *   local:  npx ts-node src/scripts/backfill-item-slugs.ts
 *   prod:   node dist/src/scripts/backfill-item-slugs.js
 */
import { PrismaClient } from '@prisma/client';
import { slugifyArabic } from '../common/slug.util';

const prisma = new PrismaClient();

async function main() {
  const existing = await prisma.item.findMany({
    where: { slug: { not: null } },
    select: { slug: true },
  });
  const used = new Set<string>(existing.map((e) => e.slug as string));

  const items = await prisma.item.findMany({
    where: { slug: null },
    select: { id: true, name: true, nameAr: true },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  });

  console.log(
    `[backfill] ${items.length} items need a slug (${used.size} already set)`,
  );

  let done = 0;
  for (const item of items) {
    const base = slugifyArabic(item.nameAr || item.name) || 'منتج';
    let slug = base;
    let counter = 2;
    while (used.has(slug)) {
      slug = `${base}-${counter++}`;
    }
    used.add(slug);

    await prisma.item.update({ where: { id: item.id }, data: { slug } });
    done++;
    if (done % 100 === 0 || done === items.length) {
      console.log(`[backfill] ${done}/${items.length}`);
    }
  }

  const remaining = await prisma.item.count({ where: { slug: null } });
  console.log(`[backfill] done. ${done} updated, ${remaining} still null.`);
}

main()
  .catch((e) => {
    console.error('[backfill] failed:', e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
