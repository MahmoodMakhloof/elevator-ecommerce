import Link from "next/link";
import { makersOf, modelName, type Shelf, type ShelfModel } from "@/lib/catalog/choices";
import { arProducts } from "@/lib/i18n/plural";
import { brandPath, productPath } from "@/lib/seo/site";

function Models({ models }: { models: ShelfModel[] }) {
  return (
    <ul className="grid grid-cols-1 gap-x-6 sm:grid-cols-2 lg:grid-cols-3">
      {models.map((m) => (
        <li key={m.id}>
          <Link href={productPath({ id: m.id, slug: m.slug })} className="flex min-h-11 items-center py-1 text-sm leading-6 text-foreground/90 hover:text-primary hover:underline sm:min-h-9">
            {modelName(m)}
          </Link>
        </li>
      ))}
    </ul>
  );
}

/**
 * The whole shelf by name, maker by maker: whoever knows the model finds it here in one look, and every product of the
 * shelf has a way in from it (the list above loads the rest with a button, which is not a link).
 */
export function ShelfModels({ shelf, name }: { shelf: Shelf; name: string }) {
  if (shelf.total < 2) return null;
  const makers = makersOf(shelf.models);
  const other = shelf.models.filter((m) => !m.brand);
  const groups = [
    ...makers.map((b) => ({ key: b.slug, title: b.name, href: brandPath(b), models: shelf.models.filter((m) => m.brand?.slug === b.slug) })),
    ...(other.length ? [{ key: "-", title: makers.length ? "موديلات بدون ماركة مكتوبة" : name, href: null as string | null, models: other }] : []),
  ];
  return (
    <section aria-labelledby="all-models" className="mt-10 rounded-xl border bg-card p-5 md:p-6">
      <h2 id="all-models" className="text-xl font-bold md:text-2xl">
        كل موديلات {name}
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">{arProducts(shelf.total)} بالاسم. اختر الماركة، ثم افتح الموديل.</p>
      {groups.length === 1 && shelf.total <= 40 ? (
        <div className="mt-3">
          <Models models={groups[0].models} />
        </div>
      ) : (
        <div className="mt-3 divide-y">
          {groups.map((g) => (
            <details key={g.key} className="group">
              <summary className="focus-ring flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 rounded-sm font-semibold marker:hidden">
                <span>{g.title}</span>
                <span className="text-sm font-normal text-muted-foreground tabular-nums">{arProducts(g.models.length)}</span>
              </summary>
              <div className="pb-4">
                {g.href && (
                  <Link href={g.href} className="mb-1 inline-flex min-h-11 items-center text-sm font-medium text-primary hover:underline sm:min-h-9">
                    صفحة {g.title} كاملة
                  </Link>
                )}
                <Models models={g.models} />
              </div>
            </details>
          ))}
        </div>
      )}
    </section>
  );
}
