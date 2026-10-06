import type { Metadata } from "next";
import Link from "next/link";
import { CategoryGuide } from "@/components/catalog/CategoryGuide";
import { summarizeCategoryMarket } from "@/components/catalog/CategoryMarketSnapshot";
import { BreadcrumbJsonLd } from "@/components/seo/BreadcrumbJsonLd";
import { PageContainer } from "@/components/layout/PageContainer";
import { Breadcrumbs } from "@/components/catalog/Breadcrumbs";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, THead, TBody, TR, TH, TD } from "@/components/ui/table";
import { Clock } from "lucide-react";
import { withYear } from "@/content/categories/types";
import { pricesHub } from "@/content/pages/prices-hub.data";
import { fetchAllCategories, fetchAllItems } from "@/lib/catalog/server";
import { SITE_URL, productPath } from "@/lib/seo/site";
import type { Category, Item } from "@/lib/types";

/**
 * "أسعار قطع غيار المصاعد في مصر" — the price hub.
 *
 * Every figure is computed from the live catalogue on each revalidation, with
 * the update time printed on the page. It links every category, so it is also
 * the internal-linking hub of the catalogue.
 */
export const revalidate = 300;

const URL_PATH = "/prices";
const CANONICAL = `${SITE_URL}${URL_PATH}`;

const egp = (n: number) => `${Math.round(n).toLocaleString("en-US")} ج.م`;
const nameOf = (c: { name: string; nameAr?: string | null }) => c.nameAr || c.name;

export async function generateMetadata(): Promise<Metadata> {
  const title = withYear(pricesHub.metaTitleAr);
  return {
    title: { absolute: title },
    description: pricesHub.metaDescriptionAr,
    alternates: { canonical: CANONICAL },
    openGraph: { type: "website", title, description: pricesHub.metaDescriptionAr, url: CANONICAL },
  };
}

interface Group {
  parent: Category;
  rows: Array<{ category: Category; items: Item[] }>;
}

/** Top-level categories in catalogue order, each with its subcategories' items. */
function groupByCategory(categories: Category[], items: Item[]): Group[] {
  const byCategory = new Map<string, Item[]>();
  for (const item of items) {
    const id = item.category?.id;
    if (!id) continue;
    byCategory.set(id, [...(byCategory.get(id) ?? []), item]);
  }
  return categories
    .filter((c) => !c.parentId)
    .map((parent) => {
      const children = categories.filter((c) => c.parentId === parent.id);
      const members = children.length ? children : [parent];
      return {
        parent,
        rows: members
          .map((category) => ({ category, items: byCategory.get(category.id) ?? [] }))
          .filter((r) => r.items.length > 0),
      };
    })
    .filter((g) => g.rows.length > 0);
}

export default async function PricesPage() {
  const [categories, items] = await Promise.all([fetchAllCategories(), fetchAllItems()]);
  const groups = groupByCategory(categories, items);
  const priced = items
    .filter((i) => (i.finalPrice ?? 0) > 0)
    .sort((a, b) => b.finalPrice - a.finalPrice)
    .slice(0, 20);
  const siblingNames = Object.fromEntries(categories.map((c) => [c.slug, nameOf(c)]));
  const updated = new Intl.DateTimeFormat("ar-EG", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: "Africa/Cairo",
  }).format(new Date());
  const year = new Date().getFullYear();

  return (
    <PageContainer>
      <BreadcrumbJsonLd
        trail={[
          { name: "الرئيسية", url: SITE_URL },
          { name: "أسعار قطع غيار المصاعد", url: CANONICAL },
        ]}
      />

      <PageHeader
        breadcrumb={
          <Breadcrumbs
            items={[
              { name: "الرئيسية", href: "/" },
              { name: "أسعار قطع غيار المصاعد", href: URL_PATH },
            ]}
          />
        }
        title={<>{pricesHub.h1Ar} {year}</>}
        description={pricesHub.leadAr}
        className="mb-4 md:mb-5"
      />

      <div className="mb-8 flex flex-col gap-2 text-small md:mb-10 md:flex-row md:items-center md:justify-between md:gap-6">
        <p className="flex items-start gap-2 text-muted-foreground">
          <Clock aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            آخر تحديث: <time dateTime={new Date().toISOString()}>{updated}</time> · {items.length} منتج في{" "}
            {groups.reduce((n, g) => n + g.rows.length, 0)} قسم
          </span>
        </p>
        <p className="text-foreground">
          بتسأل عن سعر أسانسير كامل بالتركيب؟{" "}
          <Link href="/elevator-price-calculator" className="font-semibold text-primary hover:underline">
            جرّب حاسبة سعر الأسانسير
          </Link>
        </p>
      </div>

      <div className="grid gap-8 lg:grid-cols-2 lg:gap-x-6 lg:gap-y-10">
        {groups.map((g) => (
          <section key={g.parent.id} aria-labelledby={`g-${g.parent.slug}`} className="min-w-0">
            <h2 id={`g-${g.parent.slug}`} className="mb-3 text-h3 text-foreground">
              <Link href={`/categories/${encodeURIComponent(g.parent.slug)}`} className="hover:text-primary hover:underline">
                أسعار {nameOf(g.parent)}
              </Link>
            </h2>
            <Table>
              <THead>
                <tr>
                  <TH className="px-3 md:px-4">القسم</TH>
                  {/* On phones the count moves under the section name, leaving room for the price range. */}
                  <TH className="hidden px-3 md:table-cell md:px-4">المنتجات</TH>
                  <TH className="px-3 md:px-4">الأسعار</TH>
                </tr>
              </THead>
              <TBody>
                {g.rows.map(({ category, items: rowItems }) => {
                  const s = summarizeCategoryMarket(rowItems);
                  return (
                    <TR key={category.id}>
                      <TH scope="row" className="px-3 align-top md:px-4">
                        <Link href={`/categories/${encodeURIComponent(category.slug)}`} className="text-foreground hover:text-primary hover:underline">
                          {nameOf(category)}
                        </Link>
                        <span className="mt-0.5 block text-caption font-normal text-muted-foreground md:hidden">
                          {s.total} منتج
                        </span>
                      </TH>
                      <TD className="hidden px-3 align-top tabular-nums md:table-cell md:px-4">{s.total}</TD>
                      <TD className="px-3 align-top tabular-nums md:px-4">
                        {s.minPrice == null ? (
                          <Link href={`/categories/${encodeURIComponent(category.slug)}`} className="text-primary hover:underline">
                            اطلب السعر
                          </Link>
                        ) : s.minPrice === s.maxPrice ? (
                          <span className="whitespace-nowrap">{egp(s.minPrice)}</span>
                        ) : (
                          <>
                            <span className="whitespace-nowrap">{egp(s.minPrice)}</span>
                            {" – "}
                            <span className="whitespace-nowrap">{egp(s.maxPrice!)}</span>
                          </>
                        )}
                      </TD>
                    </TR>
                  );
                })}
              </TBody>
            </Table>
          </section>
        ))}
      </div>

      {priced.length > 0 && (
        <section aria-labelledby="priced-heading" className="mt-12">
          <h2 id="priced-heading" className="mb-3 text-h2 text-foreground">منتجات بأسعار معروضة</h2>
          <Card>
            <ul className="divide-y divide-border text-small">
              {priced.map((i) => (
                <li key={i.id} className="flex min-h-11 items-center justify-between gap-3 px-4 py-2.5">
                  <Link href={productPath(i)} className="min-w-0 text-foreground hover:text-primary hover:underline">
                    {i.nameAr || i.name}
                  </Link>
                  <span className="shrink-0 font-semibold tabular-nums">{egp(i.finalPrice)}</span>
                </li>
              ))}
            </ul>
          </Card>
        </section>
      )}

      <div className="mt-14 border-t border-border pt-10 md:mt-16 md:pt-12">
        <CategoryGuide content={pricesHub} url={CANONICAL} siblingNames={siblingNames} />
        <div className="mx-auto mt-8 max-w-3xl">
          <Button asChild size="touch" className="h-auto min-h-11 w-full whitespace-normal py-2 text-center sm:w-auto">
            <Link href="/projects/new">ارفع قائمة مواد مشروعك واطلب عرض سعر</Link>
          </Button>
        </div>
      </div>
    </PageContainer>
  );
}
