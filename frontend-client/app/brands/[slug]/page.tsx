import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CatalogJsonLd } from "@/components/catalog/CatalogJsonLd";
import { BreadcrumbJsonLd } from "@/components/seo/BreadcrumbJsonLd";
import { JsonLd } from "@/components/seo/JsonLd";
import { PageContainer } from "@/components/layout/PageContainer";
import { ModelsTable } from "@/components/category/ModelsTable";
import { ProductCard } from "@/components/product/ProductCard";
import { choicePath, choicePhrase, columnsOf, countOf, modelsOf } from "@/lib/catalog/choices";
import { fetchBrandBySlug, fetchBrandItems, fetchShelf, fetchShelves } from "@/lib/catalog/server";
import { SITE_URL, brandPath, categoryPath, clampDescription } from "@/lib/seo/site";
import { MIN_INDEXABLE_PRODUCTS, countryAr } from "@/lib/seo/brand";
import { thisYear } from "@/lib/seo/this-year";
import type { Brand, Item } from "@/lib/types";
import { arProducts } from "@/lib/i18n/plural";

/**
 * Manufacturer landing pages (/brands/montanari …).
 *
 * Search Console showed the site ranking ~3 for "ماكينة مونتناري 10 حصان" but
 * nowhere for the head term "ماكينة مونتناري": every Montanari product page
 * answered one size, and no page answered the brand. This page is that answer —
 * the whole range in one place, written copy on how to choose within it, and
 * links down to every product so each one gains from the brand page's weight.
 *
 * A brand with only one or two products cannot make a page worth ranking, so
 * those render for visitors but stay out of the index (and the sitemap).
 */
export const revalidate = 300;

/**
 * Rendered on first request, then cached (ISR), instead of all at build time:
 * a build that fetched every page in one burst hit API rate limits, and a
 * page that failed there shipped as a 404. On demand, a failure is a one-off
 * 500 that the next request retries.
 */
export async function generateStaticParams() {
  return [];
}

const MACHINES: Record<string, string> = { "geared-machines": "جير", "gearless-machines": "جيرلس" };

const canonicalFor = (brand: Brand) => `${SITE_URL}${brandPath(brand)}`;
const arabicName = (brand: Brand) => brand.nameAr || brand.name;

/** "مونتناري (Montanari)" — both spellings are searched. */
function displayName(brand: Brand): string {
  const ar = arabicName(brand);
  return ar === brand.name ? ar : `${ar} (${brand.name})`;
}

/** The shelves a maker's products stand on, the fullest first. */
function shelvesOf(items: Item[]): { slug: string; name: string; count: number }[] {
  const seen = new Map<string, { slug: string; name: string; count: number }>();
  for (const { category } of items)
    if (category?.slug) seen.set(category.slug, { slug: category.slug, name: category.nameAr || category.name, count: (seen.get(category.slug)?.count ?? 0) + 1 });
  return [...seen.values()].sort((a, b) => b.count - a.count);
}

function paragraphs(text?: string | null): string[] {
  return (text ?? "")
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const brand = await fetchBrandBySlug(decodeURIComponent(slug));
  if (!brand) return { title: "الماركة غير موجودة", robots: { index: false, follow: true } };

  const canonical = canonicalFor(brand);
  const title = thisYear(brand.seoTitle?.trim() ?? "") || `أسعار منتجات ${arabicName(brand)} للمصاعد | مونترا`;
  const description = clampDescription(
    thisYear(brand.seoDescription?.trim() ?? "") ||
      `كل منتجات ${displayName(brand)} لقطع غيار المصاعد في مصر: ${arProducts(brand.productCount)}. اشترِ من المتجر أو اطلب عروض أسعار من تجار موثّقين.`,
    160,
  );

  return {
    title: { absolute: title },
    description,
    alternates: { canonical },
    robots:
      brand.productCount >= MIN_INDEXABLE_PRODUCTS
        ? undefined
        : { index: false, follow: true },
    openGraph: {
      type: "website",
      title,
      description,
      url: canonical,
      ...(brand.logo ? { images: [{ url: brand.logo }] } : {}),
    },
  };
}

export default async function BrandPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const brand = await fetchBrandBySlug(decodeURIComponent(slug));
  if (!brand) notFound();

  const [found, shelves] = await Promise.all([fetchBrandItems(brand.slug), fetchShelves()]);
  const canonical = canonicalFor(brand);
  const name = displayName(brand);
  const ranges = shelvesOf(found);
  // What the maker is known for first: Sicor's machines before its one sheave.
  const place = new Map(ranges.map((r, i) => [r.slug, i]));
  const items = [...found].sort((a, b) => (place.get(a.category?.slug ?? "") ?? ranges.length) - (place.get(b.category?.slug ?? "") ?? ranges.length));
  // Nearly all of it on one shelf: this page is that shelf's page for the maker (backend shelf-facets.ts), so it is called
  // what people type, «ماكينة أسانسير مونتناري», and its models stand side by side.
  const main = ranges[0] ? await fetchShelf(ranges[0].slug).catch(() => null) : null;
  const own = main?.facets.find((f) => f.slug === brand.slug && f.brandPage);
  const models = main && own ? modelsOf(main, own) : [];
  // A maker of both kinds of machine: «ماكينة مصعد سيكور (Sicor): جير وجيرلس», not a list of shelves.
  const machines = ranges.filter((r) => MACHINES[r.slug]);
  const machineMaker = machines.length > 1 && machines.reduce((sum, r) => sum + r.count, 0) >= items.length * 0.6;
  const heading = main && own ? `${choicePhrase(main.shelf, own)}${brand.nameAr && brand.nameAr !== brand.name ? ` (${brand.name})` : ""}` : machineMaker ? `ماكينة مصعد ${name}: ${machines.map((r) => MACHINES[r.slug]).join(" و")}` : ranges.length ? `منتجات ${name}: ${ranges.slice(0, 3).map((r) => r.name).join(" و")}` : `منتجات ${name} للمصاعد`;
  const prices = Object.fromEntries(items.filter((i) => (i.finalPrice ?? 0) > 0).map((i) => [i.id, i.finalPrice]));
  // Its shelves: the page of this maker on each where there is one, else the shelf; and the sizes of its main one.
  const choicesOf = (slug: string) => shelves.find((x) => x.shelf === slug)?.facets ?? [];
  const links = [
    ...ranges.map((r) => {
      const page = choicesOf(r.slug).find((f) => f.slug === brand.slug && !f.brandPage);
      return { href: page ? choicePath(r.slug, page) : categoryPath({ slug: r.slug, id: r.slug }), label: page ? choicePhrase({ slug: r.slug, name: r.name, nameAr: r.name }, page) : `كل ${r.name}`, count: page?.count };
    }),
    ...(main && own ? main.facets.filter((f) => f.kind !== "brand" && models.some((m) => m.facets.includes(f.slug))).map((f) => ({ href: choicePath(main.shelf.slug, f), label: choicePhrase(main.shelf, f), count: f.count })) : []),
  ];
  const [lead, ...body] = paragraphs(brand.descriptionAr);
  const faq = Array.isArray(brand.faq) ? brand.faq.filter((f) => f?.q && f?.a) : [];

  const trail = [
    { name: "الرئيسية", url: SITE_URL },
    { name: "الماركات", url: `${SITE_URL}/brands` },
    { name: arabicName(brand), url: canonical },
  ];

  return (
    <PageContainer>
      <CatalogJsonLd
        items={items}
        url={canonical}
        name={`منتجات ${name}`}
        description={lead ?? `منتجات ${name} لقطع غيار المصاعد`}
      />
      <BreadcrumbJsonLd trail={trail} />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Brand",
          "@id": `${canonical}#brand`,
          name: brand.name,
          alternateName: [brand.nameAr, ...(brand.aliases ?? [])].filter(Boolean),
          url: canonical,
          ...(brand.logo ? { logo: brand.logo } : {}),
        }}
      />
      {faq.length > 0 && (
        <JsonLd
          data={{
            "@context": "https://schema.org",
            "@type": "FAQPage",
            "@id": `${canonical}#faq`,
            inLanguage: "ar",
            mainEntity: faq.map((f) => ({
              "@type": "Question",
              name: f.q,
              acceptedAnswer: { "@type": "Answer", text: f.a },
            })),
          }}
        />
      )}

      <nav aria-label="مسار التصفح" className="mb-4 text-sm text-muted-foreground">
        <Link href="/" className="inline-block py-1 hover:underline">الرئيسية</Link>
        <span className="mx-2">/</span>
        <Link href="/brands" className="inline-block py-1 hover:underline">الماركات</Link>
        <span className="mx-2">/</span>
        <span className="text-foreground">{arabicName(brand)}</span>
      </nav>

      <header className="mb-4 md:mb-6">
        <h1 className="text-2xl font-bold tracking-tight md:text-4xl">
          {heading}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {arProducts(items.length || brand.productCount)}
          {brand.country ? ` · المنشأ: ${countryAr(brand.country)}` : ""}
        </p>
        {lead && <p className="mt-3 line-clamp-2 max-w-3xl leading-7 text-foreground/90 md:mt-4 md:line-clamp-none md:leading-8">{lead}</p>}
      </header>

      {links.length > 0 && (
        <nav aria-label={`أقسام ${name}`} className="mb-6">
          <h2 className="mb-2 text-sm font-medium text-muted-foreground">تصفح حسب القسم والمقاس</h2>
          {/* One line swiped sideways on a phone, so the products stay near (as ShelfChoices). */}
          <ul className="-mx-4 flex gap-2 overflow-x-auto px-4 scrollbar-hide sm:mx-0 sm:flex-wrap sm:px-0">
            {links.map((l) => (
              <li key={l.href} className="shrink-0">
                <Link href={l.href} className="focus-ring inline-flex min-h-11 items-center gap-2 whitespace-nowrap rounded-md border border-border bg-card px-3 text-sm font-medium transition-colors hover:border-border-strong">
                  {l.label}
                  {l.count ? <span className="text-xs tabular-nums text-muted-foreground">{l.count}</span> : null}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}

      {items.length > 0 ? (
        <section aria-label={`منتجات ${name}`} className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
          {items.map((item, i) => (
            <ProductCard
              key={item.id}
              item={item}
              priority={i < 2}
              sizes="(max-width: 768px) 50vw, (max-width: 1024px) 33vw, 25vw"
            />
          ))}
        </section>
      ) : (
        <p className="text-muted-foreground">لا توجد منتجات متاحة لهذه الماركة حاليًا.</p>
      )}

      {main && own && models.length > 2 && (
        <section aria-labelledby="compare" className="mt-10 rounded-xl border bg-card p-5 md:p-6">
          <h2 id="compare" className="mb-3 text-xl font-bold md:text-2xl">
            قارن {countOf(main.shelf.slug, models.length)} من {arabicName(brand)}
          </h2>
          <ModelsTable models={models} columns={columnsOf(main, models, "brand")} prices={prices} caption={`موديلات ${heading}`} />
        </section>
      )}

      {(body.length > 0 || faq.length > 0) && (
        <article className="mx-auto mt-16 max-w-3xl space-y-4 border-t pt-12 leading-relaxed">
          {body.length > 0 && (
            <section className="space-y-4">
              <h2 className="text-xl font-bold md:text-2xl">كيف تختار من منتجات {arabicName(brand)}</h2>
              {body.map((p, i) => (
                <p key={i} className="leading-8 text-foreground/90">{p}</p>
              ))}
            </section>
          )}

          {faq.length > 0 && (
            <section className="space-y-4">
              <h2 className="text-xl font-bold md:text-2xl">أسئلة شائعة عن {arabicName(brand)}</h2>
              <div className="divide-y rounded-lg border">
                {faq.map((f) => (
                  <details key={f.q} className="group p-4">
                    <summary className="cursor-pointer list-none font-semibold marker:hidden">{f.q}</summary>
                    <p className="mt-2 text-foreground/90">{f.a}</p>
                  </details>
                ))}
              </div>
            </section>
          )}

          <p>
            <Link href="/brands" className="font-medium text-primary hover:underline">
              ← كل ماركات قطع غيار المصاعد
            </Link>
          </p>
        </article>
      )}
    </PageContainer>
  );
}
