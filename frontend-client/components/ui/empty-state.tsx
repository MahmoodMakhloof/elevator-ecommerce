"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export interface EmptyStateProps
  extends Omit<React.HTMLAttributes<HTMLDivElement>, "title"> {
  /** Optional illustrative icon. */
  icon?: React.ReactNode;
  /** Already-translated title. */
  title: React.ReactNode;
  /** Already-translated description. */
  description?: React.ReactNode;
  /** Optional CTA (e.g. a Button). */
  action?: React.ReactNode;
}

const EmptyState = React.forwardRef<HTMLDivElement, EmptyStateProps>(
  ({ icon, title, description, action, className, ...props }, ref) => {
    return (
      <div
        ref={ref}
        className={cn(
          "flex flex-col items-center justify-center gap-4 rounded-md border border-dashed border-border bg-card px-6 py-14 text-center",
          className
        )}
        {...props}
      >
        {icon ? (
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-accent text-accent-foreground [&_svg]:size-7">
            {icon}
          </div>
        ) : null}
        <div className="flex flex-col gap-1.5">
          <h3 className="text-lg font-semibold tracking-tight text-foreground">{title}</h3>
          {description ? (
            <p className="mx-auto max-w-md text-sm leading-relaxed text-muted-foreground">
              {description}
            </p>
          ) : null}
        </div>
        {action ? <div className="mt-1 flex items-center gap-2">{action}</div> : null}
      </div>
    );
  }
);
EmptyState.displayName = "EmptyState";

export { EmptyState };
