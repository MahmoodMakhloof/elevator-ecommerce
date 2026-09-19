import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CatalogBrowser } from "@/components/catalog/CatalogBrowser";
import { CatalogJsonLd } from "@/components/catalog/CatalogJsonLd";
import { BreadcrumbJsonLd } from "@/components/seo/BreadcrumbJsonLd";
import { PageContainer } from "@/components/layout/PageContainer";
import {
  fetchCatalogPage,
  fetchCategories,
  fetchCategoryBySlug,
} from "@/lib/catalog/server";
import { SITE_URL, clampDescription } from "@/lib/seo/site";

/**
 * Category landing pages.
 *
 * The catalogue had none: browsing by category happened through
 * `/items?categoryId=<uuid>`, which is not indexable, not linkable, carries no
 * canonical and has no heading of its own. Every high-intent Arabic query
 * ("ماكينات مصاعد", "أبواب أسانسير أوتوماتيك") therefore had nowhere to land.
 *
 * One prerendered page per category, each with its own title, description,
 * canonical, breadcrumb and product list.
 */
export const revalidate = 300;

export async function generateStaticParams() {
  const categories = await fetchCategories();
  return categories.map((c) => ({ slug: c.slug }));
}

function categoryName(category: { name: string; nameAr?: string | null }) {
  return category.nameAr || category.name;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const category = await fetchCategoryBySlug(decodeURIComponent(slug));

  if (!category) {
    return { title: "الفئة غير موجودة", robots: { index: false, follow: true } };
  }

  const name = categoryName(category);
  const canonical = `${SITE_URL}/categories/${encodeURIComponent(category.slug)}`;
  const title = `${name} — قطع غيار مصاعد`;
  const description = clampDescription(
    category.descriptionAr ||
      category.description ||
      `${name} للمصاعد والأسانسير في مصر: أسعار عادلة من موردين معتمدين، ضمان، وشحن لكل المحافظات. اطلب من مونترا.`,
  );

  return {
    title,
    description,
    alternates: { canonical },
    openGraph: {
      type: "website",
      title,
      description,
      url: canonical,
      ...(category.image ? { images: [{ url: category.image }] } : {}),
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

  if (!category) notFound();

  const name = categoryName(category);
  const canonical = `${SITE_URL}/categories/${encodeURIComponent(category.slug)}`;
  const description =
    category.descriptionAr ||
    category.description ||
    `${name} للمصاعد والأسانسير بأسعار عادلة من موردين معتمدين.`;

  const { items, total } = await fetchCatalogPage({
    categoryId: category.id,
    limit: 24,
  });

  return (
    <PageContainer>
      <CatalogJsonLd
        items={items}
        url={canonical}
        name={name}
        description={description}
      />
      <BreadcrumbJsonLd
        trail={[
          { name: "الرئيسية", url: SITE_URL },
          { name: "الفئات", url: `${SITE_URL}/categories` },
          { name, url: canonical },
        ]}
      />

      <nav aria-label="مسار التصفح" className="mb-4 text-sm text-muted-foreground">
        <Link href="/" className="hover:underline">
          الرئيسية
        </Link>
        <span className="mx-2">/</span>
        <Link href="/categories" className="hover:underline">
          الفئات
        </Link>
        <span className="mx-2">/</span>
        <span className="text-foreground">{name}</span>
      </nav>

      <header className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight md:text-4xl">{name}</h1>
        <p className="mt-3 max-w-2xl text-muted-foreground">{description}</p>
        {total > 0 && (
          <p className="mt-2 text-sm text-muted-foreground">
            {total} منتج متاح
          </p>
        )}
      </header>

      <CatalogBrowser lockedCategoryId={category.id} initialItems={items} />
    </PageContainer>
  );
}
