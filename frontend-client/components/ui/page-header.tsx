"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export interface PageHeaderProps
  extends Omit<React.HTMLAttributes<HTMLDivElement>, "title"> {
  /** Already-translated page title (rendered as an h1). */
  title: React.ReactNode;
  /** Already-translated supporting description. */
  description?: React.ReactNode;
  /** Optional breadcrumb node, rendered above the title. */
  breadcrumb?: React.ReactNode;
  /** Optional actions (e.g. Buttons), end-aligned on wide screens. */
  actions?: React.ReactNode;
}

const PageHeader = React.forwardRef<HTMLDivElement, PageHeaderProps>(
  ({ title, description, breadcrumb, actions, className, ...props }, ref) => {
    return (
      <div
        ref={ref}
        className={cn("mb-8 border-b border-border pb-6", className)}
        {...props}
      >
        {breadcrumb ? <div className="mb-3">{breadcrumb}</div> : null}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex flex-col gap-2">
            <h1 className="text-3xl font-bold tracking-tight text-foreground md:text-4xl">
              {title}
            </h1>
            {description ? (
              <p className="max-w-2xl text-base leading-relaxed text-muted-foreground">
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
