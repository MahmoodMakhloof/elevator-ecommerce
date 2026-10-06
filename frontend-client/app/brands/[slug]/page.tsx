import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CatalogJsonLd } from "@/components/catalog/CatalogJsonLd";
import { BreadcrumbJsonLd } from "@/components/seo/BreadcrumbJsonLd";
import { JsonLd } from "@/components/seo/JsonLd";
import { PageContainer } from "@/components/layout/PageContainer";
import { ProductGrid } from "@/components/product/ProductGrid";
import { Breadcrumbs } from "@/components/catalog/Breadcrumbs";
import { BrandMark } from "@/components/catalog/BrandMark";
import { PageHeader } from "@/components/ui/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ArrowLeft, ChevronDown, PackageSearch } from "lucide-react";
import { fetchBrandBySlug, fetchBrandItems } from "@/lib/catalog/server";
import { SITE_URL, brandPath, clampDescription } from "@/lib/seo/site";
import { MIN_INDEXABLE_PRODUCTS, countryAr } from "@/lib/seo/brand";
import type { Brand } from "@/lib/types";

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

const canonicalFor = (brand: Brand) => `${SITE_URL}${brandPath(brand)}`;
const arabicName = (brand: Brand) => brand.nameAr || brand.name;

/** "مونتناري (Montanari)" — both spellings are searched. */
function displayName(brand: Brand): string {
  const ar = arabicName(brand);
  return ar === brand.name ? ar : `${ar} (${brand.name})`;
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
  const title = brand.seoTitle?.trim() || `أسعار منتجات ${arabicName(brand)} للمصاعد | مونترا`;
  const description = clampDescription(
    brand.seoDescription?.trim() ||
      `كل منتجات ${displayName(brand)} لقطع غيار المصاعد في مصر: ${brand.productCount} منتج. اطلب عرض سعر من مونترا.`,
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

  const items = await fetchBrandItems(brand.slug);
  const canonical = canonicalFor(brand);
  const name = displayName(brand);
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

      <PageHeader
        breadcrumb={
          <Breadcrumbs
            items={trail.map((t) => ({ name: t.name, href: t.url.replace(SITE_URL, "") || "/" }))}
          />
        }
        title={<>{name} — المنتجات والأسعار</>}
        description={lead}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <BrandMark name={brand.name} logo={brand.logo} className="h-10 w-10" />
            <Badge variant="outline" className="py-1 text-small font-medium">
              {items.length || brand.productCount} منتج
            </Badge>
            {brand.country && (
              <Badge variant="secondary" className="py-1 text-small font-medium">
                المنشأ: {countryAr(brand.country)}
              </Badge>
            )}
          </div>
        }
      />

      {items.length > 0 ? (
        <section aria-label={`منتجات ${name}`}>
          <ProductGrid items={items} priorityCount={2} />
        </section>
      ) : (
        <EmptyState
          icon={<PackageSearch />}
          title="لا توجد منتجات متاحة لهذه الماركة حاليًا."
          action={
            <Button variant="outline" asChild>
              <Link href="/brands">كل ماركات قطع غيار المصاعد</Link>
            </Button>
          }
        />
      )}

      {(body.length > 0 || faq.length > 0) && (
        <article className="mx-auto mt-14 max-w-3xl space-y-10 border-t border-border pt-10 text-body leading-relaxed md:mt-16 md:pt-12">
          {body.length > 0 && (
            <section className="space-y-4">
              <h2 className="text-h2 text-foreground">كيف تختار من منتجات {arabicName(brand)}</h2>
              {body.map((p, i) => (
                <p key={i} className="leading-8 text-foreground/90">{p}</p>
              ))}
            </section>
          )}

          {faq.length > 0 && (
            <section className="space-y-4">
              <h2 className="text-h2 text-foreground">أسئلة شائعة عن {arabicName(brand)}</h2>
              <Card className="divide-y divide-border">
                {faq.map((f) => (
                  <details key={f.q} className="group">
                    <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 p-4 font-semibold marker:hidden [&::-webkit-details-marker]:hidden">
                      {f.q}
                      <ChevronDown aria-hidden className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
                    </summary>
                    <p className="px-4 pb-4 text-foreground/90">{f.a}</p>
                  </details>
                ))}
              </Card>
            </section>
          )}

          <p>
            <Link href="/brands" className="inline-flex min-h-11 items-center gap-1.5 font-medium text-primary hover:underline">
              <ArrowLeft aria-hidden className="h-4 w-4 rtl:rotate-180" />
              كل ماركات قطع غيار المصاعد
            </Link>
          </p>
        </article>
      )}
    </PageContainer>
  );
}
