"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { resolveBreadcrumbs } from "@/lib/nav/nav-config";
import { cn } from "@/lib/utils";

export function Breadcrumbs() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const crumbs = resolveBreadcrumbs(pathname, search ? `?${search}` : "");
  if (crumbs.length === 0) return null;
  const last = crumbs[crumbs.length - 1];
  return (
    <nav aria-label="مسار التنقل" className="min-w-0">
      <p className="truncate text-sm font-semibold sm:hidden">{last.label}</p>
      <ol className="hidden items-center gap-1.5 text-sm sm:flex">
        {crumbs.map((c, i) => (
          <li
            key={i}
            className={cn(
              "flex items-center gap-1.5",
              i === crumbs.length - 1 ? "font-semibold text-foreground" : "text-muted-foreground",
            )}
          >
            {i > 0 && <ChevronLeft aria-hidden className="size-3.5 text-muted-foreground ltr:rotate-180" />}
            {c.href && i < crumbs.length - 1
              ? <Link href={c.href} className="hover:text-foreground">{c.label}</Link>
              : <span aria-current={i === crumbs.length - 1 ? "page" : undefined}>{c.label}</span>}
          </li>
        ))}
      </ol>
    </nav>
  );
}
