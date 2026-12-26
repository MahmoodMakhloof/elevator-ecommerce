import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { choicePath, choicePhrase, type ShelfIndex } from "@/lib/catalog/choices";
import { categoryPath } from "@/lib/seo/site";
import type { Category } from "@/lib/types";

/** Every size, origin and maker the catalogue is asked for by, part by part: for whoever knows exactly what they need. */
export function ChoiceIndex({ shelves, categories }: { shelves: ShelfIndex[]; categories: Category[] }) {
  // In the order of the lift, as the pictures above.
  const rows = categories.flatMap((place) => place.children ?? []).flatMap((c) => {
    const facets = shelves.find((s) => s.shelf === c.slug)?.facets ?? [];
    return c.slug && facets.length ? [{ category: c, slug: c.slug, facets }] : [];
  });
  if (!rows.length) return null;
  return (
    <section aria-labelledby="by-choice" className="mt-10">
      <h2 id="by-choice" className="text-xl font-bold md:text-2xl">
        تعرف المقاس أو الماركة؟
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">اختر القطعة، ثم المقاس أو المنشأ أو الماركة مباشرة.</p>
      <div className="mt-4 grid grid-cols-1 gap-x-8 md:grid-cols-2">
        {rows.map(({ category, slug, facets }) => (
          <details key={slug} className="group border-b border-border">
            <summary className="focus-ring flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 rounded-sm font-semibold marker:hidden">
              {category.nameAr || category.name}
              <ChevronDown className="size-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" strokeWidth={1.75} aria-hidden />
            </summary>
            <ul className="flex flex-wrap gap-2 pb-4">
              {facets.map((f) => (
                <li key={f.slug}>
                  <Link href={choicePath(slug, f)} prefetch={false} className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-md border border-border bg-card px-3 text-sm font-medium transition-colors hover:border-border-strong sm:min-h-10">
                    {choicePhrase({ slug, name: category.name, nameAr: category.nameAr ?? null }, f)}
                    <span className="text-xs tabular-nums text-muted-foreground">{f.count}</span>
                  </Link>
                </li>
              ))}
              <li>
                <Link href={categoryPath(category)} prefetch={false} className="focus-ring inline-flex min-h-11 items-center rounded-md px-3 text-sm font-medium text-action-text hover:underline sm:min-h-10">
                  القسم كاملًا
                </Link>
              </li>
            </ul>
          </details>
        ))}
      </div>
    </section>
  );
}
