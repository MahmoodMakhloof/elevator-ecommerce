"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export interface PageHeaderProps
  extends Omit<React.HTMLAttributes<HTMLDivElement>, "title"> {
  /** Already-translated page title (rendered as an h1). */
  title: React.ReactNode;
  /** Already-translated supporting description. */
  description?: React.ReactNode;
  /**
   * Optional status line (badges, chips) rendered under the title. Keep badges
   * here, not in `title`, so the h1's accessible name is only the title text.
   */
  meta?: React.ReactNode;
  /** Optional breadcrumb node, rendered above the title. */
  breadcrumb?: React.ReactNode;
  /** Optional actions (e.g. Buttons), end-aligned on wide screens. */
  actions?: React.ReactNode;
  /** "page" = h1 type scale (default); "detail" = h2 for detail pages. */
  size?: "page" | "detail";
}

const PageHeader = React.forwardRef<HTMLDivElement, PageHeaderProps>(
  ({ title, description, meta, breadcrumb, actions, size = "page", className, ...props }, ref) => {
    return (
      <div
        ref={ref}
        className={cn("mb-6 border-b border-border pb-5 md:mb-8 md:pb-6", className)}
        {...props}
      >
        {breadcrumb ? <div className="mb-3">{breadcrumb}</div> : null}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex flex-col gap-2">
            <h1 className={size === "detail" ? "text-h2 text-foreground" : "text-h1 text-foreground"}>
              {title}
            </h1>
            {meta ? <div className="flex flex-wrap items-center gap-2">{meta}</div> : null}
            {description ? (
              <p className="text-body text-muted-foreground max-w-2xl">
                {description}
              </p>
            ) : null}
          </div>
          {actions ? (
            <div className="flex flex-shrink-0 flex-wrap items-center gap-2">{actions}</div>
          ) : null}
        </div>
      </div>
    );
  }
);
PageHeader.displayName = "PageHeader";

export { PageHeader };
