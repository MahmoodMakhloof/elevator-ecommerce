import Link from "next/link";
import type { ChoiceKind } from "@/content/categories/choices";
import { KIND_AR, modelName, type ShelfModel } from "@/lib/catalog/choices";
import { productPath } from "@/lib/seo/site";
import { cn } from "@/lib/utils";

const SHOWN = 12;
const egp = (n: number) => `${Math.round(n).toLocaleString("en-US")} ج.م`;

/**
 * Every model of a choice side by side, each a link to its page. The first dozen are open; the rest are under one line, in
 * the page all the same. A price stands only where one was announced.
 */
export function ModelsTable({ models, columns, prices, caption }: { models: ShelfModel[]; columns: ChoiceKind[]; prices: Record<string, number>; caption: string }) {
  const priced = models.some((m) => prices[m.id] > 0);
  // Announced prices first: they are what most came for.
  const rows = priced ? [...models].sort((a, b) => Number(prices[b.id] > 0) - Number(prices[a.id] > 0)) : models;
  const head = [...columns.map((k) => KIND_AR[k]), ...(priced ? ["السعر"] : [])];
  const table = (some: ShelfModel[], label: string) => (
    <div className="overflow-x-auto">
      <table className={cn("w-full text-sm", head.length > 2 && "min-w-[30rem]")}>
        <caption className="sr-only">{label}</caption>
        <thead>
          <tr className="border-b text-muted-foreground">
            <th scope="col" className="py-2 pe-3 text-start font-medium">الموديل</th>
            {head.map((h) => (
              <th key={h} scope="col" className="whitespace-nowrap py-2 pe-3 text-start font-medium">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {some.map((m) => (
            <tr key={m.id} className="border-b last:border-0">
              <th scope="row" className="py-1 pe-3 text-start align-middle font-medium">
                <Link href={productPath({ id: m.id, slug: m.slug })} className="inline-flex min-h-11 items-center leading-6 hover:text-primary hover:underline sm:min-h-9">
                  {modelName(m)}
                </Link>
              </th>
              {columns.map((k) => (
                <td key={k} className="whitespace-nowrap py-1 pe-3 align-middle tabular-nums text-foreground/90">{m.facts[k] ?? "—"}</td>
              ))}
              {priced && <td className="whitespace-nowrap py-1 align-middle tabular-nums">{prices[m.id] > 0 ? egp(prices[m.id]) : "اطلب السعر"}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
  const rest = rows.slice(SHOWN);
  return (
    <>
      {table(rows.slice(0, SHOWN), caption)}
      {rest.length > 0 && (
        <details className="group mt-2">
          <summary className="focus-ring flex min-h-11 cursor-pointer list-none items-center rounded-sm text-sm font-medium text-primary marker:hidden hover:underline">
            <span className="group-open:hidden">اعرض باقي الموديلات ({rest.length})</span>
            <span className="hidden group-open:inline">إخفاء باقي الموديلات</span>
          </summary>
          {table(rest, `باقي ${caption}`)}
        </details>
      )}
    </>
  );
}
