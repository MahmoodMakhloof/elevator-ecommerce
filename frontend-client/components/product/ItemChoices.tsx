import Link from "next/link";
import { choicePath, choicePhrase, type Shelf } from "@/lib/catalog/choices";
import { categoryPath } from "@/lib/seo/site";

/** Where a product's own size, origin and maker lead: the pages that hold all like it. */
export function ItemChoices({ itemId, shelf }: { itemId: string; shelf: Shelf | null }) {
  const mine = shelf?.models.find((m) => m.id === itemId)?.facets ?? [];
  if (!shelf) return null;
  const choices = shelf.facets.filter((f) => mine.includes(f.slug));
  return (
    <nav aria-label="تصفح ما يشبهها" className="mt-8">
      <h2 className="mb-3 text-base font-bold text-foreground">تصفح أيضًا</h2>
      <ul className="flex flex-wrap gap-2">
        {choices.map((c) => (
          <li key={c.slug}>
            <Link href={choicePath(shelf.shelf.slug, c)} className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-md border border-border bg-card px-3 text-sm font-medium transition-colors hover:border-border-strong">
              {choicePhrase(shelf.shelf, c)}
              <span className="text-xs tabular-nums text-muted-foreground">{c.count}</span>
            </Link>
          </li>
        ))}
        <li>
          <Link href={categoryPath(shelf.shelf)} className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-md border border-border bg-card px-3 text-sm font-medium transition-colors hover:border-border-strong">
            كل {shelf.shelf.nameAr || shelf.shelf.name}
            <span className="text-xs tabular-nums text-muted-foreground">{shelf.total}</span>
          </Link>
        </li>
      </ul>
    </nav>
  );
}
