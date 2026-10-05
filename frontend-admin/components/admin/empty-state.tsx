import * as React from "react";

import { cn } from "@/lib/utils";

export interface EmptyStateProps {
  /** lucide icon element. */
  icon?: React.ReactNode;
  /** Translated heading. */
  title: React.ReactNode;
  /** Translated explanation of what will appear here / what to do. */
  description?: React.ReactNode;
  /** CTA, usually a <Button>. */
  action?: React.ReactNode;
  /** Smaller padding for use inside a card/section. */
  compact?: boolean;
  className?: string;
}

/** "Nothing here yet" block. Every list needs one. */
export function EmptyState({
  icon,
  title,
  description,
  action,
  compact = false,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-3 rounded-md border border-dashed border-border bg-card px-4 text-center",
        compact ? "py-8" : "py-12 sm:py-14",
        className
      )}
    >
      {icon ? (
        <div
          className={cn(
            "flex items-center justify-center rounded-full bg-accent text-accent-foreground",
            compact ? "size-11 [&_svg]:size-5" : "size-14 [&_svg]:size-6"
          )}
          aria-hidden="true"
        >
          {icon}
        </div>
      ) : null}
      <div className="flex max-w-md flex-col gap-1">
        <h3 className="text-base font-semibold tracking-tight text-foreground">{title}</h3>
        {description ? (
          <p className="text-sm leading-relaxed text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {action ? <div className="mt-1 flex flex-wrap items-center justify-center gap-2">{action}</div> : null}
    </div>
  );
}
