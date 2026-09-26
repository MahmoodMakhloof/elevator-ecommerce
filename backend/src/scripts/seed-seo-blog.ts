/**
 * seed-seo-blog
 * -------------
 * Seeds the hand-authored Arabic SEO articles in ./seo-blog/articles (one file
 * per article; plan in docs/seo/blog-content-plan-2026-09.md).
 *
 * Idempotent, and safe against admin edits:
 *  - missing slug                      → create
 *  - body is a version we seeded       → upgrade to the current version
 *    (hash in SEEDED_CONTENT_HASHES)     (publishedAt is kept)
 *  - body is anything else             → an admin edited it; leave it alone
 *
 * Lives under src/ so it compiles to dist and runs in the prod image
 * (no ts-node):  node dist/src/scripts/seed-seo-blog.js
 */
import { PrismaClient, BlogStatus } from '@prisma/client';
import { ARTICLES } from './seo-blog/articles';
import { CATEGORIES } from './seo-blog/categories';
import { SEEDED_CONTENT_HASHES } from './seo-blog/seeded-hashes';
import { contentHash } from './seo-blog/hash';
import type { SeoArticle } from './seo-blog/types';

const prisma = new PrismaClient();

/** Fields the seeder owns. Arabic-first: base fields carry the Arabic too so
 *  nothing is empty and the en fallback still shows real content. */
function articleFields(a: SeoArticle, categoryId: string | null) {
  return {
    title: a.titleAr,
    titleAr: a.titleAr,
    excerpt: a.excerptAr,
    excerptAr: a.excerptAr,
    content: a.contentAr,
    contentAr: a.contentAr,
    metaTitle: a.metaTitleAr,
    metaTitleAr: a.metaTitleAr,
    metaDescription: a.metaDescriptionAr,
    metaDescriptionAr: a.metaDescriptionAr,
    coverImage: a.coverImage,
    author: 'فريق مونترا',
    categoryId,
    isFeatured: !!a.featured,
  };
}

async function main() {
  // 1) Categories (upsert by unique slug).
  const catIdBySlug = new Map<string, string>();
  for (const c of CATEGORIES) {
    const row = await prisma.blogCategory.upsert({
      where: { slug: c.slug },
      update: { nameAr: c.nameAr, name: c.name, order: c.order, isActive: true },
      create: { slug: c.slug, name: c.name, nameAr: c.nameAr, order: c.order },
    });
    catIdBySlug.set(c.slug, row.id);
  }

  // 2) Articles.
  const counts = { created: 0, upgraded: 0, current: 0, edited: 0 };
  for (const a of ARTICLES) {
    const fields = articleFields(a, catIdBySlug.get(a.categorySlug) ?? null);
    const existing = await prisma.blogPost.findUnique({
      where: { slug: a.slug },
      select: { id: true, contentAr: true, coverImage: true, metaTitleAr: true },
    });

    if (!existing) {
      await prisma.blogPost.create({
        data: {
          slug: a.slug,
          ...fields,
          status: BlogStatus.PUBLISHED,
          publishedAt: new Date(Date.now() - a.daysAgo * 86_400_000),
        },
      });
      counts.created++;
      console.log(`[blog-seed] created: ${a.slug}`);
      continue;
    }

    const hash = contentHash(existing.contentAr ?? '');
    if (
      hash === contentHash(a.contentAr) &&
      existing.coverImage === a.coverImage &&
      existing.metaTitleAr === a.metaTitleAr
    ) {
      counts.current++;
      continue;
    }
    if (!SEEDED_CONTENT_HASHES.has(hash)) {
      counts.edited++;
      console.log(`[blog-seed] skip (edited in admin): ${a.slug}`);
      continue;
    }
    await prisma.blogPost.update({ where: { id: existing.id }, data: fields });
    counts.upgraded++;
    console.log(`[blog-seed] upgraded: ${a.slug}`);
  }

  const total = await prisma.blogPost.count({
    where: { status: BlogStatus.PUBLISHED },
  });
  console.log(
    `[blog-seed] done — created ${counts.created}, upgraded ${counts.upgraded}, ` +
      `current ${counts.current}, admin-edited ${counts.edited}; ${total} published total.`,
  );
}

main()
  .catch((e) => {
    console.error('[blog-seed] failed:', e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
