import Link from "next/link";
import type { Item } from "@/lib/types";
import { productPath } from "@/lib/seo/site";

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
    <section aria-labelledby="market-heading" className="rounded-xl border bg-card p-5 md:p-6">
      <h2 id="market-heading" className="text-xl font-bold md:text-2xl">
        أسعار {name} في مصر {year}
      </h2>
      <p className="mt-2 text-sm text-muted-foreground">
        {s.priced > 0
          ? "هذه الأرقام محدّثة تلقائيًا من كتالوج مونترا وقت فتح الصفحة."
          : "السعر يتغير مع الموديل والكمية وسعر العملة. افتح الموديل واطلب سعره، ويصلك الرد من تجار موثّقين."}{" "}
        <Link href="/prices" className="text-primary hover:underline">
          شاهد أسعار كل قطع غيار المصاعد
        </Link>
      </p>

      <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg bg-muted/50 p-3">
          <dt className="text-xs text-muted-foreground">عدد المنتجات</dt>
          <dd className="mt-1 text-lg font-bold tabular-nums">{Math.max(total, s.total)}</dd>
        </div>
        {showStock && (
          <div className="rounded-lg bg-muted/50 p-3">
            <dt className="text-xs text-muted-foreground">متوفر الآن</dt>
            <dd className="mt-1 text-lg font-bold tabular-nums">{s.inStock}</dd>
          </div>
        )}
        {s.minPrice != null && (
          <div className="col-span-2 rounded-lg bg-muted/50 p-3">
            <dt className="text-xs text-muted-foreground">نطاق الأسعار المعروضة</dt>
            <dd className="mt-1 text-lg font-bold tabular-nums">
              {s.minPrice === s.maxPrice ? egp(s.minPrice) : `من ${egp(s.minPrice)} إلى ${egp(s.maxPrice!)}`}
            </dd>
          </div>
        )}
      </dl>

      <div className="mt-5">
        <table className="w-full text-sm">
          <caption className="sr-only">أشهر موديلات {name} وأسعارها</caption>
          <thead>
            <tr className="border-b text-muted-foreground">
              <th scope="col" className="py-2 text-start font-medium">الموديل</th>
              <th scope="col" className="py-2 text-start font-medium">السعر</th>
              {showStock && <th scope="col" className="py-2 text-start font-medium">التوفر</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((item) => (
              <tr key={item.id} className="border-b last:border-0">
                <td className="py-2 pe-3 align-top">
                  <Link href={productPath(item)} className="font-medium hover:underline">
                    {item.nameAr || item.name}
                  </Link>
                </td>
                <td className="whitespace-nowrap py-2 pe-3 align-top tabular-nums">
                  {(item.finalPrice ?? 0) > 0 ? egp(item.finalPrice) : (
                    <Link href={productPath(item)} className="text-primary hover:underline">
                      اطلب السعر
                    </Link>
                  )}
                </td>
                {showStock && (
                  <td className="whitespace-nowrap py-2 align-top">
                    {item.stockAvailability?.isAvailable ? "متوفر" : "حسب الطلب"}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
