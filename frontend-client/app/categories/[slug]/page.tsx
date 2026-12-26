import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { CatalogBrowser } from "@/components/catalog/CatalogBrowser";
import { CatalogJsonLd } from "@/components/catalog/CatalogJsonLd";
import { CategoryGuide } from "@/components/catalog/CategoryGuide";
import { CategoryMarketSnapshot } from "@/components/catalog/CategoryMarketSnapshot";
import { BreadcrumbJsonLd } from "@/components/seo/BreadcrumbJsonLd";
import { PageContainer } from "@/components/layout/PageContainer";
import { PartGuideCard } from "@/components/guides/PartGuideCard";
import { ShelfChoices } from "@/components/category/ShelfChoices";
import { ShelfModels } from "@/components/category/ShelfModels";
import { ShelfTiles } from "@/components/category/ShelfTiles";
import { categoryContentBySlug } from "@/content/categories";
import { MOVED_CATEGORIES } from "@/content/categories/moved";
import { withYear } from "@/content/categories/types";
import {
  fetchAllCategories,
  fetchCatalogPage,
  fetchCategoryBySlug,
  fetchShelf,
} from "@/lib/catalog/server";
import { shelfPicture } from "@/lib/media/shelf-picture";
import { publicImageUrl } from "@/lib/media/trimmed";
import { SITE_URL, clampDescription } from "@/lib/seo/site";
import { cn } from "@/lib/utils";

/**
 * Category landing pages — top-level and sub.
 *
 * Each page carries its own title, canonical, breadcrumb and product list, a
 * live price snapshot computed from the catalogue, and — for the categories
 * with authored content (content/categories) — a buying guide and FAQ.
 * Subcategory pages are the ones that matter most: that is where the products
 * and the high-intent searches are, and until this page resolved them they
 * all answered 404.
 *
 * A top-level category is a place of the lift: its parts stand first, each by
 * its picture. A part leads to the lesson that explains it, to a page for each
 * way it is asked for (maker, origin, size), and names every product it holds.
 */
export const revalidate = 300;

/** Grid shows this many on first paint; the snapshot sees the whole category. */
const GRID_SIZE = 24;
const SNAPSHOT_LIMIT = 300;

/**
 * Rendered on first request, then cached (ISR), instead of all at build time:
 * a build that fetched every page in one burst hit API rate limits, and a
 * page that failed there shipped as a 404. On demand, a failure is a one-off
 * 500 that the next request retries.
 */
export async function generateStaticParams() {
  return [];
}

function categoryName(category: { name: string; nameAr?: string | null }) {
  return category.nameAr || category.name;
}

const canonicalFor = (slug: string) => `${SITE_URL}/categories/${encodeURIComponent(slug)}`;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const category = await fetchCategoryBySlug(decodeURIComponent(slug));

  if (!category) {
    // An address from before the catalogue was divided by part: the page answers with its new one.
    if (MOVED_CATEGORIES[decodeURIComponent(slug)]) return {};
    return { title: "الفئة غير موجودة", robots: { index: false, follow: true } };
  }

  const name = categoryName(category);
  const content = categoryContentBySlug(category.slug);
  const canonical = canonicalFor(category.slug);
  const title = content ? withYear(content.metaTitleAr) : `${name} — قطع غيار مصاعد`;
  const description = content
    ? content.metaDescriptionAr
    : clampDescription(
        category.descriptionAr ||
          category.description ||
          `${name} للمصاعد والأسانسير: شاهد الأنواع والمواصفات، ثم اطلب عروض أسعار من تجار موثّقين وقارن بينها.`,
      );

  return {
    // Authored titles already carry the short brand suffix and fit in 60 chars.
    title: content ? { absolute: title } : title,
    description,
    alternates: { canonical },
    openGraph: {
      type: "website",
      title,
      description,
      url: canonical,
      ...(category.image ? { images: [{ url: publicImageUrl(category.image, SITE_URL) }] } : {}),
    },
  };
}

export default async function CategoryPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const category = await fetchCategoryBySlug(decodeURIComponent(slug));

  if (!category) {
    const moved = MOVED_CATEGORIES[decodeURIComponent(slug)];
    if (moved) permanentRedirect(`/categories/${moved}`);
    notFound();
  }

  const name = categoryName(category);
  const content = categoryContentBySlug(category.slug);
  const canonical = canonicalFor(category.slug);
  const parent = category.parent;
  const parts = category.children ?? [];
  const picture = shelfPicture(category.image, "full");
  const lead =
    content?.leadAr ||
    category.descriptionAr ||
    category.description ||
    `${name} للمصاعد والأسانسير: شاهد الأنواع والمواصفات، ثم اطلب عروض أسعار من تجار موثّقين.`;

  const [{ items, total }, allCategories, shelf] = await Promise.all([
    fetchCatalogPage({ categoryId: category.id, limit: SNAPSHOT_LIMIT }),
    content ? fetchAllCategories() : Promise.resolve([]),
    // Its choices and the names of all its products; the page stands without them.
    parts.length === 0 ? fetchShelf(category.slug).catch(() => null) : null,
  ]);
  const gridItems = items.slice(0, GRID_SIZE);
  const siblingNames = Object.fromEntries(allCategories.map((c) => [c.slug, categoryName(c)]));

  const trail = [
    { name: "الرئيسية", url: SITE_URL },
    { name: "الفئات", url: `${SITE_URL}/categories` },
    ...(parent ? [{ name: categoryName(parent), url: canonicalFor(parent.slug) }] : []),
    { name, url: canonical },
  ];

  return (
    <PageContainer>
      <CatalogJsonLd items={gridItems} url={canonical} name={name} description={lead} />
      <BreadcrumbJsonLd trail={trail} />

      <nav aria-label="مسار التصفح" className="mb-2 text-xs text-muted-foreground md:mb-4 md:text-sm">
        {trail.slice(0, -1).map((t) => (
          <span key={t.url}>
            <Link href={t.url.replace(SITE_URL, "") || "/"} className="inline-block py-1 hover:underline">
              {t.name}
            </Link>
            <span className="mx-1.5 md:mx-2">/</span>
          </span>
        ))}
        <span className="text-foreground">{name}</span>
      </nav>

      {/* Compact on phones: the products should start on the first screen. */}
      <header className="mb-4 flex items-center gap-4 md:mb-8 md:gap-8">
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold tracking-tight md:text-4xl">{content?.h1Ar ?? name}</h1>
          <p className="mt-1.5 line-clamp-2 max-w-3xl text-sm text-muted-foreground md:mt-3 md:line-clamp-none md:text-base">
            {lead}
          </p>
        </div>
        {picture && (
          // eslint-disable-next-line @next/next/no-img-element -- already sized and compressed
          <img
            src={picture}
            alt={`${name} للمصاعد`}
            width={160}
            height={160}
            fetchPriority="high"
            className="size-24 shrink-0 rounded-lg border border-border bg-photo object-contain md:size-40"
          />
        )}
      </header>

      {parts.length > 0 && <ShelfTiles shelves={parts} title={`قطع ${name}`} />}
      {parts.length === 0 && (
        <div className="mb-4 md:mb-8 md:max-w-xl">
          <PartGuideCard shelf={category.slug} pictured={false} />
        </div>
      )}

      {shelf && <ShelfChoices shelf={shelf.shelf.slug} choices={shelf.facets} className="mb-5 md:mb-8" />}

      {/* Phones: products first, the price snapshot after them (it is a long
          table that pushed the catalogue a full screen down). Desktops have
          the snapshot above the products once it has a price to tell. */}
      <div className="flex flex-col">
        {items.length > 0 && (
          <div className={cn("order-2 mt-6", items.some((i) => (i.finalPrice ?? 0) > 0) && "md:order-1 md:mb-7 md:mt-0")}>
            <CategoryMarketSnapshot items={items} total={total} name={name} />
          </div>
        )}
        <div className="order-1">
          <CatalogBrowser lockedCategoryId={category.id} initialItems={gridItems} initialTotal={total} />
        </div>
      </div>

      {shelf && <ShelfModels shelf={shelf} name={name} />}

      {content && (
        <div className="mt-16 border-t pt-12">
          <CategoryGuide content={content} url={canonical} siblingNames={siblingNames} />
        </div>
      )}
    </PageContainer>
  );
}
