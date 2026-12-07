import * as React from "react";

import { cn } from "@/lib/utils";

export interface SectionProps extends Omit<React.HTMLAttributes<HTMLElement>, "title"> {
  /** Translated section heading (h2). Omit for a plain card. */
  title?: React.ReactNode;
  description?: React.ReactNode;
  /** lucide icon before the title. */
  icon?: React.ReactNode;
  /** Buttons/links at the header's inline end. */
  actions?: React.ReactNode;
  /** Remove body padding (for full-bleed tables/lists). */
  flush?: boolean;
  contentClassName?: string;
}

/**
 * Card with a header row: the standard block for detail pages and dashboard
 * panels.
 *
 *   <Section title={t.orders.customerInfo} icon={<User />} actions={<Button size="sm">…</Button>}>
 *     <InfoList>…</InfoList>
 *   </Section>
 */
export function Section({
  title,
  description,
  icon,
  actions,
  flush = false,
  className,
  contentClassName,
  children,
  ...props
}: SectionProps) {
  const hasHeader = Boolean(title || description || actions);
  return (
    <section
      className={cn(
        // Premium depth (docs/DESIGN_PREMIUM.md ق٢): a card is a surface with
        // shadow-1 and no visible border; the transparent border keeps an
        // explicit border colour (e.g. border-warning/40) working.
        "overflow-hidden rounded-lg border border-transparent bg-card text-card-foreground shadow-1",
        className
      )}
      {...props}
    >
      {hasHeader ? (
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-divider px-4 py-4 sm:px-5">
          <div className="flex min-w-0 items-start gap-2">
            {icon ? (
              <span className="mt-0.5 text-muted-foreground [&_svg]:size-4" aria-hidden="true">
                {icon}
              </span>
            ) : null}
            <div className="flex min-w-0 flex-col gap-1">
              {title ? (
                <h2 className="text-base font-bold leading-snug">{title}</h2>
              ) : null}
              {description ? (
                <p className="text-[13px] leading-relaxed text-text-muted">{description}</p>
              ) : null}
            </div>
          </div>
          {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
        </header>
      ) : null}
      <div className={cn(!flush && "p-4 sm:p-5", contentClassName)}>{children}</div>
    </section>
  );
}
