import type { Metadata } from "next";
import Link from "next/link";
import { BreadcrumbJsonLd } from "@/components/seo/BreadcrumbJsonLd";
import { JsonLd } from "@/components/seo/JsonLd";
import { PageContainer } from "@/components/layout/PageContainer";
import { Breadcrumbs } from "@/components/catalog/Breadcrumbs";
import { BrandMark } from "@/components/catalog/BrandMark";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Tags } from "lucide-react";
import { fetchBrands } from "@/lib/catalog/server";
import { countryAr } from "@/lib/seo/brand";
import { SITE_URL, brandPath } from "@/lib/seo/site";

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

      <PageHeader
        breadcrumb={
          <Breadcrumbs
            items={[
              { name: "الرئيسية", href: "/" },
              { name: "الماركات", href: "/brands" },
            ]}
          />
        }
        title="ماركات قطع غيار المصاعد"
        description="كل الماركات المتوفرة في مونترا، من ماكينات الجر الإيطالية والتركية إلى الأبواب ولوحات الكنترول والكونتاكتورات. اختر الماركة لتشوف كل منتجاتها وتطلب عرض سعر."
      />

      {brands.length === 0 ? (
        <EmptyState
          icon={<Tags />}
          title="لا توجد ماركات متاحة حاليًا."
          action={
            <Button variant="outline" asChild>
              <Link href="/items">تصفح كل المنتجات</Link>
            </Button>
          }
        />
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:gap-5 lg:grid-cols-4">
          {brands.map((b) => (
            <li key={b.id} className="min-w-0">
              <Link href={brandPath(b)} className="group block h-full rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <Card className="flex h-full flex-col gap-3 p-4 transition-shadow group-hover:border-primary/40 group-hover:shadow-md md:p-5">
                  <BrandMark name={b.name} logo={b.logo} />
                  <div className="flex min-w-0 flex-1 flex-col">
                    <span className="line-clamp-2 text-body font-semibold text-foreground group-hover:text-primary">
                      {b.nameAr || b.name}
                    </span>
                    {b.nameAr && b.nameAr !== b.name && (
                      <span className="truncate text-caption text-muted-foreground"><bdi>{b.name}</bdi></span>
                    )}
                  </div>
                  <span className="text-caption text-muted-foreground">
                    {b.productCount} منتج{b.country ? ` · ${countryAr(b.country)}` : ""}
                  </span>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </PageContainer>
  );
}
