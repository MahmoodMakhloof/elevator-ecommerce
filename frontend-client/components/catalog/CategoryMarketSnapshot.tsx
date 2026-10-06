import Link from "next/link";
import type { Item } from "@/lib/types";
import { productPath } from "@/lib/seo/site";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Table, THead, TBody, TR, TH, TD } from "@/components/ui/table";

/**
 * Live facts about a category, computed from the catalogue at render time:
 * how many products, how many in stock, the real price range, and a table of
 * models with their current price. This is the part of a category page that
 * competitors' static articles cannot match — it is never stale, and nothing on
 * it is typed by hand.
 */

const egp = (n: number) => `${Math.round(n).toLocaleString("en-US")} ج.م`;

export function summarizeCategoryMarket(items: Item[]) {
  const priced = items.filter((i) => (i.finalPrice ?? 0) > 0);
  const prices = priced.map((i) => i.finalPrice);
  return {
    total: items.length,
    inStock: items.filter((i) => i.stockAvailability?.isAvailable).length,
    priced: priced.length,
    minPrice: prices.length ? Math.min(...prices) : null,
    maxPrice: prices.length ? Math.max(...prices) : null,
  };
}

/** Priced items first (they answer the searcher's question), then in-stock. */
export function pickTableItems(items: Item[], n = 12): Item[] {
  const score = (i: Item) =>
    ((i.finalPrice ?? 0) > 0 ? 2 : 0) + (i.stockAvailability?.isAvailable ? 1 : 0);
  return [...items].sort((a, b) => score(b) - score(a)).slice(0, n);
}

export function CategoryMarketSnapshot({
  items,
  total,
  name,
}: {
  items: Item[];
  total: number;
  name: string;
}) {
  if (items.length === 0) return null;
  const s = summarizeCategoryMarket(items);
  const rows = pickTableItems(items);
  const year = new Date().getFullYear();
  // Stock and price facts appear only once suppliers have listed some: a tile
  // reading "0 in stock" or a column of "on request" says nothing useful.
  const showStock = s.inStock > 0;

  return (
    <Card className="p-4 md:p-6">
      <section aria-labelledby="market-heading">
        <h2 id="market-heading" className="text-h2 text-foreground">
          أسعار {name} في مصر {year}
        </h2>
        <p className="mt-2 text-small text-muted-foreground">
          الأرقام دي محدّثة تلقائيًا من كتالوج مونترا وقت فتح الصفحة.{" "}
          <Link href="/prices" className="font-medium text-primary hover:underline">
            شوف أسعار كل قطع غيار المصاعد
          </Link>
        </p>

        <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-md bg-surface p-3">
            <dt className="text-caption text-muted-foreground">عدد المنتجات</dt>
            <dd className="mt-1 text-h3 font-bold tabular-nums text-foreground">{Math.max(total, s.total)}</dd>
          </div>
          {showStock && (
            <div className="rounded-md bg-surface p-3">
              <dt className="text-caption text-muted-foreground">متوفر الآن</dt>
              <dd className="mt-1 text-h3 font-bold tabular-nums text-foreground">{s.inStock}</dd>
            </div>
          )}
          {s.minPrice != null && (
            <div className="col-span-2 rounded-md bg-surface p-3">
              <dt className="text-caption text-muted-foreground">نطاق الأسعار المعروضة</dt>
              <dd className="mt-1 text-h3 font-bold tabular-nums text-foreground">
                {s.minPrice === s.maxPrice ? egp(s.minPrice) : `من ${egp(s.minPrice)} إلى ${egp(s.maxPrice!)}`}
              </dd>
            </div>
          )}
        </dl>

        <Table wrapperClassName="mt-5">
          <caption className="sr-only">أشهر موديلات {name} وأسعارها</caption>
          <THead>
            <tr>
              <TH className="px-3 md:px-4">الموديل</TH>
              <TH className="px-3 md:px-4">السعر</TH>
              {showStock && <TH className="px-3 md:px-4">التوفر</TH>}
            </tr>
          </THead>
          <TBody>
            {rows.map((item) => (
              <TR key={item.id}>
                <TD className="px-3 align-top md:px-4">
                  <Link href={productPath(item)} className="font-medium text-foreground hover:text-primary hover:underline">
                    {item.nameAr || item.name}
                  </Link>
                </TD>
                <TD className="whitespace-nowrap px-3 align-top tabular-nums md:px-4">
                  {(item.finalPrice ?? 0) > 0 ? egp(item.finalPrice) : (
                    <Link href={productPath(item)} className="text-primary hover:underline">
                      اطلب السعر
                    </Link>
                  )}
                </TD>
                {showStock && (
                  <TD className="whitespace-nowrap px-3 align-top md:px-4">
                    <Badge variant={item.stockAvailability?.isAvailable ? "success" : "secondary"}>
                      {item.stockAvailability?.isAvailable ? "متوفر" : "حسب الطلب"}
                    </Badge>
                  </TD>
                )}
              </TR>
            ))}
          </TBody>
        </Table>
      </section>
    </Card>
  );
}
