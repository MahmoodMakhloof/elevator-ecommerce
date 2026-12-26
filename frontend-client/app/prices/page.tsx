import type { Metadata } from "next";
import Link from "next/link";
import { CategoryGuide } from "@/components/catalog/CategoryGuide";
import { summarizeCategoryMarket } from "@/components/catalog/CategoryMarketSnapshot";
import { BreadcrumbJsonLd } from "@/components/seo/BreadcrumbJsonLd";
import { PageContainer } from "@/components/layout/PageContainer";
import { withYear } from "@/content/categories/types";
import { pricesHub } from "@/content/pages/prices-hub.data";
import { choiceName, choicePath, choicePhrase, type Choice } from "@/lib/catalog/choices";
import { fetchAllCategories, fetchAllItems, fetchShelves } from "@/lib/catalog/server";
import { SITE_URL, productPath } from "@/lib/seo/site";
import type { Category, Item } from "@/lib/types";
import { arProducts } from "@/lib/i18n/plural";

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

const MOST_LINKS = 10;
/**
 * The pages a price is asked for within a group, by origin, maker and size: its shelves in turn, each starting with what
 * people search for in words of their own, then origins, then its fullest choices.
 */
function choicesOf(rows: Group["rows"], choices: Map<string, Choice[]>): { href: string; label: string }[] {
  const lists = rows.map(({ category }) => {
    const shelf = { slug: category.slug, name: category.name, nameAr: category.nameAr ?? null };
    const rank = (c: Choice) => (choiceName(shelf, c) !== choicePhrase(shelf, c) ? 0 : c.kind === "origin" ? 1 : 2);
    return [...(choices.get(category.slug) ?? [])]
      .sort((a, b) => rank(a) - rank(b) || b.count - a.count)
      .map((c) => ({ href: choicePath(category.slug, c), label: choiceName(shelf, c) }));
  });
  const out: { href: string; label: string }[] = [];
  for (let i = 0; out.length < MOST_LINKS && lists.some((l) => l[i]); i++) for (const l of lists) if (l[i] && out.length < MOST_LINKS) out.push(l[i]);
  return out;
}

export default async function PricesPage() {
  const [categories, items, shelves] = await Promise.all([fetchAllCategories(), fetchAllItems(), fetchShelves()]);
  const groups = groupByCategory(categories, items);
  const priced = items
    .filter((i) => (i.finalPrice ?? 0) > 0)
    .sort((a, b) => b.finalPrice - a.finalPrice)
    .slice(0, 20);
  const siblingNames = Object.fromEntries(categories.map((c) => [c.slug, nameOf(c)]));
  const choices = new Map(shelves.map((s) => [s.shelf, s.facets as Choice[]]));
  const updated = new Intl.DateTimeFormat("ar-EG-u-nu-latn", {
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

      <header className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight md:text-4xl">
          {pricesHub.h1Ar} {year}
        </h1>
        <p className="mt-3 max-w-3xl text-muted-foreground">{pricesHub.leadAr}</p>
        <p className="mt-2 max-w-3xl text-sm">
          تسأل عن سعر أسانسير كامل بالتركيب؟{" "}
          <Link href="/elevator-price-calculator" className="font-semibold text-primary hover:underline">
            جرّب حاسبة سعر الأسانسير
          </Link>
        </p>
        <p className="mt-2 text-sm text-muted-foreground">
          آخر تحديث: <time dateTime={new Date().toISOString()}>{updated}</time> · {arProducts(items.length)} في{" "}
          {groups.reduce((n, g) => n + g.rows.length, 0)} قسم
        </p>
      </header>

      <div className="space-y-5">
        {groups.map((g) => (
          <section key={g.parent.id} aria-labelledby={`g-${g.parent.slug}`} className="rounded-xl border bg-card p-5 md:p-6">
            <h2 id={`g-${g.parent.slug}`} className="text-xl font-bold">
              <Link href={`/categories/${encodeURIComponent(g.parent.slug)}`} className="hover:underline">
                أسعار {nameOf(g.parent)}
              </Link>
            </h2>
            <table className="mt-4 w-full text-sm">
              <thead>
                <tr className="border-b text-muted-foreground">
                  <th scope="col" className="py-2 pe-3 text-start font-medium">القسم</th>
                  <th scope="col" className="w-px whitespace-nowrap py-2 pe-4 text-start font-medium">المنتجات</th>
                  <th scope="col" className="py-2 text-start font-medium">الأسعار</th>
                </tr>
              </thead>
              <tbody>
                {g.rows.map(({ category, items: rowItems }) => {
                  const s = summarizeCategoryMarket(rowItems);
                  return (
                    <tr key={category.id} className="border-b last:border-0">
                      <th scope="row" className="py-0.5 pe-3 text-start font-medium">
                        <Link href={`/categories/${encodeURIComponent(category.slug)}`} className="inline-flex min-h-11 items-center hover:text-primary hover:underline">
                          {nameOf(category)}
                        </Link>
                      </th>
                      <td className="py-0.5 pe-4 tabular-nums">{s.total}</td>
                      <td className="py-0.5 tabular-nums">
                        {s.minPrice == null ? (
                          <Link href={`/categories/${encodeURIComponent(category.slug)}`} className="inline-flex min-h-11 items-center whitespace-nowrap text-primary hover:underline">
                            اطلب السعر
                          </Link>
                        ) : s.minPrice === s.maxPrice ? (
                          <span className="whitespace-nowrap">{egp(s.minPrice)}</span>
                        ) : (
                          // One currency label for the range keeps it on one
                          // line on a phone: «18,375 – 43,935 ج.م».
                          <span className="whitespace-nowrap">
                            {Math.round(s.minPrice).toLocaleString("en-US")} – {egp(s.maxPrice!)}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <ByChoice links={choicesOf(g.rows, choices)} />
          </section>
        ))}
      </div>

      {priced.length > 0 && (
        <section aria-labelledby="priced-heading" className="mt-6 rounded-xl border bg-card p-5 md:p-6">
          <h2 id="priced-heading" className="text-xl font-bold">منتجات بأسعار معروضة</h2>
          <ul className="mt-4 divide-y text-sm">
            {priced.map((i) => (
              <li key={i.id} className="flex items-center justify-between gap-3">
                <Link href={productPath(i)} className="flex min-h-11 flex-1 items-center hover:text-primary hover:underline">{i.nameAr || i.name}</Link>
                <span className="shrink-0 whitespace-nowrap font-medium tabular-nums">{egp(i.finalPrice)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="mt-16 border-t pt-12">
        <CategoryGuide content={pricesHub} url={CANONICAL} siblingNames={siblingNames} />
        <div className="mx-auto mt-8 max-w-3xl">
          <Link
            href="/projects/new"
            className="inline-flex items-center rounded-lg bg-primary px-5 py-3 font-semibold text-primary-foreground hover:opacity-90"
          >
            ارفع قائمة مواد مشروعك واطلب عرض سعر
          </Link>
        </div>
      </div>
    </PageContainer>
  );
}

function ByChoice({ links }: { links: { href: string; label: string }[] }) {
  if (!links.length) return null;
  return (
    <div className="mt-4">
      <h3 className="text-sm font-medium text-muted-foreground">حسب المنشأ والماركة والمقاس</h3>
      <ul className="mt-2 flex flex-wrap gap-2">
        {links.map((l) => (
          <li key={l.href}>
            <Link href={l.href} className="focus-ring inline-flex min-h-11 items-center rounded-md border border-border-strong px-3 text-sm font-medium hover:border-action/50 hover:text-primary">
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
