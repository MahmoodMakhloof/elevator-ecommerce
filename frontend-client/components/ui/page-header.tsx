"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * PageHeader v2 — the one header system of the storefront
 * (docs/DESIGN_PREMIUM.md rules 1 and 5): title 24/700, an optional 13px
 * muted subtitle, and at most one trailing action. No rule underneath; the
 * space (24) separates it from the content.
 */
export interface PageHeaderProps
  extends Omit<React.HTMLAttributes<HTMLDivElement>, "title"> {
  /** Already-translated page title (rendered as an h1). */
  title: React.ReactNode;
  /** Already-translated one-line subtitle (13 muted). */
  subtitle?: React.ReactNode;
  /** @deprecated alias of `subtitle`. */
  description?: React.ReactNode;
  /** Optional back link / breadcrumb node, rendered above the title. */
  breadcrumb?: React.ReactNode;
  /** One trailing action (a Button). */
  action?: React.ReactNode;
  /** @deprecated alias of `action`; pass a single action. */
  actions?: React.ReactNode;
}

const PageHeader = React.forwardRef<HTMLDivElement, PageHeaderProps>(
  ({ title, subtitle, description, breadcrumb, action, actions, className, ...props }, ref) => {
    const sub = subtitle ?? description;
    const trailing = action ?? actions;
    return (
      <div ref={ref} className={cn("mb-6", className)} {...props}>
        {breadcrumb ? <div className="mb-2">{breadcrumb}</div> : null}
        <div className="flex flex-wrap items-start justify-between gap-4">
          {/* basis-64: on a phone the title keeps its line and the actions wrap below it,
              instead of the subtitle shrinking to one word per line (owner, 2026-12-20). */}
          <div className="flex min-w-0 flex-1 basis-64 flex-col gap-1">
            <h1 className="text-2xl font-bold leading-[1.35] text-foreground">{title}</h1>
            {sub ? <p className="max-w-2xl text-[13px] leading-relaxed text-muted-foreground">{sub}</p> : null}
          </div>
          {trailing ? <div className="flex max-w-full flex-wrap items-center gap-2">{trailing}</div> : null}
        </div>
      </div>
    );
  }
);
PageHeader.displayName = "PageHeader";

export { PageHeader };
