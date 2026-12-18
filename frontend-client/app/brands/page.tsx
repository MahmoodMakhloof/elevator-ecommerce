import type { Metadata } from "next";
import Link from "next/link";
import { BreadcrumbJsonLd } from "@/components/seo/BreadcrumbJsonLd";
import { JsonLd } from "@/components/seo/JsonLd";
import { PageContainer } from "@/components/layout/PageContainer";
import { EmptyState } from "@/components/ui/empty-state";
import { Tags } from "lucide-react";
import { bundledBrandLogo } from "@/lib/brands/logos";
import { fetchBrands } from "@/lib/catalog/server";
import { absoluteUploadUrl, publicApiBase } from "@/lib/home/home-data";
import { countryAr } from "@/lib/seo/brand";
import { SITE_URL, brandPath } from "@/lib/seo/site";
import { arProducts } from "@/lib/i18n/plural";

/**
 * Every manufacturer the catalogue carries, largest range first. It is the hub
 * the brand pages hang off, so it links each of them with its Arabic name.
 */
export const revalidate = 3600;

const TITLE = "ماركات قطع غيار المصاعد — مونتناري، سيكور، شنايدر وأكثر | مونترا";
const DESCRIPTION =
  "تصفح قطع غيار المصاعد حسب الماركة: ماكينات مونتناري وسيكور وألبرتو ساسي، أبواب فيرماتور وسيلكوم، كونتاكتورات شنايدر وLS وميتسوبيشي. اطلب عرض سعر من مونترا.";
const CANONICAL = `${SITE_URL}/brands`;

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  alternates: { canonical: CANONICAL },
  openGraph: { type: "website", title: TITLE, description: DESCRIPTION, url: CANONICAL },
};

export default async function BrandsPage() {
  const brands = (await fetchBrands()).sort((a, b) => b.productCount - a.productCount);
  const apiBase = publicApiBase({
    NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL,
    API_URL: process.env.API_URL,
  });

  return (
    <PageContainer>
      <BreadcrumbJsonLd
        trail={[
          { name: "الرئيسية", url: SITE_URL },
          { name: "الماركات", url: CANONICAL },
        ]}
      />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "CollectionPage",
          "@id": `${CANONICAL}#collection`,
          name: "ماركات قطع غيار المصاعد",
          inLanguage: "ar",
          url: CANONICAL,
          mainEntity: {
            "@type": "ItemList",
            numberOfItems: brands.length,
            itemListElement: brands.map((b, i) => ({
              "@type": "ListItem",
              position: i + 1,
              name: b.nameAr || b.name,
              url: `${SITE_URL}${brandPath(b)}`,
            })),
          },
        }}
      />

      <header className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight md:text-4xl">ماركات قطع غيار المصاعد</h1>
        <p className="mt-3 max-w-3xl text-muted-foreground">
          كل الماركات المتوفرة في مونترا، من ماكينات الجر الإيطالية والتركية إلى الأبواب ولوحات الكنترول
          والكونتاكتورات. اختر الماركة لتشوف كل منتجاتها وتطلب عرض سعر.
        </p>
      </header>

      {brands.length === 0 ? (
        <EmptyState
          icon={<Tags />}
          title="لا توجد ماركات متاحة حاليًا"
          description="تقدر تتصفح كل المنتجات أو تطلب القطعة اللي محتاجها وتوصلك عروض الأسعار."
          action={
            <Link
              href="/items"
              className="inline-flex min-h-11 items-center rounded-lg bg-primary px-5 font-semibold text-primary-foreground hover:opacity-90"
            >
              تصفح كل المنتجات
            </Link>
          }
        />
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {brands.map((b) => (
            <li key={b.id}>
              <Link
                href={brandPath(b)}
                className="flex h-full flex-col rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary/40"
              >
                <BrandLogo name={b.name} src={absoluteUploadUrl(b.logo, apiBase) ?? bundledBrandLogo(b.slug)} />
                <span className="mt-3 font-semibold text-foreground">{b.nameAr || b.name}</span>
                {b.nameAr && b.nameAr !== b.name && (
                  <span className="text-xs text-muted-foreground" dir="ltr">{b.name}</span>
                )}
                <span className="mt-2 text-xs text-muted-foreground">
                  {arProducts(b.productCount)}{b.country ? ` · ${countryAr(b.country)}` : ""}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </PageContainer>
  );
}

/**
 * A fixed-height logo well so every card lines up. Logos are plain <img>:
 * they are small, already sized, and come from either the API host or this
 * site. A brand with no logo gets its initials instead of an empty box.
 */
function BrandLogo({ name, src }: { name: string; src: string | null }) {
  return (
    <span className="flex h-16 items-center justify-center rounded-lg bg-white px-3 ring-1 ring-border/60">
      {src ? (
        <img src={src} alt={name} loading="lazy" className="max-h-12 w-auto max-w-full object-contain" />
      ) : (
        <span aria-hidden className="text-xl font-bold tracking-wide text-muted-foreground/70" dir="ltr">
          {name
            .split(/[\s-]+/)
            .filter(Boolean)
            .slice(0, 2)
            .map((w) => w[0]!.toUpperCase())
            .join("")}
        </span>
      )}
    </span>
  );
}
