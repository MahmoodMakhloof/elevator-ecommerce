import * as React from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export type TocEntry = { id: string; label: string };

/**
 * Editorial template body (MONTRA_DESIGN_SYSTEM §6): a 68ch reading column with
 * a sticky table of contents beside it on desktop. Phones get the column only.
 */
export function EditorialBody({
  toc,
  tocLabel,
  children,
  className,
}: {
  toc: TocEntry[];
  tocLabel: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-16", className)}>
      <aside className="hidden lg:block">
        <nav aria-label={tocLabel} className="sticky top-[calc(var(--header-h)+1.5rem)]">
          <p className="mb-3 text-caption font-semibold text-muted-foreground">{tocLabel}</p>
          <ol className="space-y-1 border-s border-border">
            {toc.map((entry) => (
              <li key={entry.id}>
                <a
                  href={`#${entry.id}`}
                  className="-ms-px block border-s-2 border-transparent py-1.5 ps-4 text-small text-muted-foreground transition-colors hover:border-primary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {entry.label}
                </a>
              </li>
            ))}
          </ol>
        </nav>
      </aside>
      <div className="min-w-0 max-w-[68ch]">{children}</div>
    </div>
  );
}

/** One titled band of the reading column; its id is the TOC anchor. */
export function EditorialSection({
  id,
  title,
  icon: Icon,
  children,
  className,
}: {
  id: string;
  title: React.ReactNode;
  icon?: LucideIcon;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      id={id}
      className={cn(
        "scroll-mt-[calc(var(--header-h)+1.5rem)] border-t border-border pt-8 first:border-t-0 first:pt-0",
        className
      )}
    >
      <h2 className="flex items-center gap-3 text-h3 text-foreground">
        {Icon ? (
          <span className="flex size-9 shrink-0 items-center justify-center rounded bg-accent text-primary">
            <Icon className="size-5" aria-hidden />
          </span>
        ) : null}
        <span>{title}</span>
      </h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}
