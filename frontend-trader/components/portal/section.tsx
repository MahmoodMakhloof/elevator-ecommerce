"use client";

import * as React from "react";
import { ChevronDown } from "lucide-react";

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
  /** The heading toggles the body (long settings pages). The body stays mounted, so form state survives. */
  collapsible?: boolean;
  /** Initial state when `collapsible` (default open). */
  defaultOpen?: boolean;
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
  collapsible = false,
  defaultOpen = true,
  children,
  ...props
}: SectionProps) {
  const [open, setOpen] = React.useState(defaultOpen);
  const bodyId = React.useId();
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
        <header
          className={cn(
            "flex flex-wrap items-start justify-between gap-3 px-4 py-4 sm:px-5",
            (!collapsible || open) && "border-b border-divider"
          )}
        >
          <div
            className={cn("flex min-w-0 items-start gap-2", collapsible && "flex-1 cursor-pointer")}
            {...(collapsible ? { onClick: () => setOpen((o) => !o) } : {})}
          >
            {icon ? (
              <span className="mt-0.5 text-muted-foreground [&_svg]:size-4" aria-hidden="true">
                {icon}
              </span>
            ) : null}
            <div className="flex min-w-0 flex-col gap-1">
              {title ? (
                <h2 className="text-base font-bold leading-snug">
                  {collapsible ? (
                    <button
                      type="button"
                      aria-expanded={open}
                      aria-controls={bodyId}
                      onClick={(e) => {
                        e.stopPropagation();
                        setOpen((o) => !o);
                      }}
                      className="inline-flex min-h-8 items-center gap-1.5 text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {title}
                      <ChevronDown
                        className={cn("size-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")}
                        aria-hidden="true"
                      />
                    </button>
                  ) : (
                    title
                  )}
                </h2>
              ) : null}
              {description ? (
                <p className="text-[13px] leading-relaxed text-text-muted">{description}</p>
              ) : null}
            </div>
          </div>
          {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
        </header>
      ) : null}
      <div id={bodyId} hidden={collapsible && !open} className={cn(!flush && "p-4 sm:p-5", contentClassName)}>
        {children}
      </div>
    </section>
  );
}
