import Link from "next/link";
import { ChevronRight } from "lucide-react";

export interface BreadcrumbItem {
  name: string;
  /** Site-relative href. The last item is the current page and is not linked. */
  href: string;
}

/**
 * The visible breadcrumb trail shared by the catalog pages (categories,
 * brands, prices). Pass it to `PageHeader`'s `breadcrumb` slot; the matching
 * structured data stays in `BreadcrumbJsonLd`.
 */
export function Breadcrumbs({
  items,
  label = "مسار التصفح",
}: {
  items: BreadcrumbItem[];
  /** Accessible name of the nav landmark. */
  label?: string;
}) {
  if (items.length === 0) return null;
  const current = items[items.length - 1];

  return (
    <nav aria-label={label} className="text-small text-muted-foreground">
      <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
        {items.slice(0, -1).map((item) => (
          <li key={item.href} className="flex items-center gap-1.5">
            <Link
              href={item.href}
              className="transition-colors hover:text-foreground hover:underline"
            >
              {item.name}
            </Link>
            <ChevronRight aria-hidden className="h-3.5 w-3.5 shrink-0 rtl:rotate-180" />
          </li>
        ))}
        <li aria-current="page" className="min-w-0 truncate text-foreground">
          {current.name}
        </li>
      </ol>
    </nav>
  );
}
