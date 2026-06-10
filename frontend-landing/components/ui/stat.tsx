"use client";

import * as React from "react";
import { ArrowDownRight, ArrowUpRight, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export interface StatProps extends React.HTMLAttributes<HTMLDivElement> {
  value: React.ReactNode;
  label: React.ReactNode;
  delta?: React.ReactNode;
  deltaPositive?: boolean;
  icon?: LucideIcon;
}

const Stat = React.forwardRef<HTMLDivElement, StatProps>(
  (
    { className, value, label, delta, deltaPositive = true, icon: Icon, ...props },
    ref
  ) => (
    <div
      ref={ref}
      className={cn(
        "flex flex-col gap-2 rounded-md border border-border bg-card p-5 text-start shadow-sm",
        className
      )}
      {...props}
    >
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-medium text-muted-foreground">{label}</span>
        {Icon ? (
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground">
            <Icon className="size-4" />
          </span>
        ) : null}
      </div>
      <div className="flex items-end gap-2">
        <span className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">
          {value}
        </span>
        {delta != null ? (
          <span
            className={cn(
              "mb-1 inline-flex items-center gap-0.5 text-xs font-semibold",
              deltaPositive ? "text-success" : "text-destructive"
            )}
          >
            {deltaPositive ? (
              <ArrowUpRight className="size-3" />
            ) : (
              <ArrowDownRight className="size-3" />
            )}
            {delta}
          </span>
        ) : null}
      </div>
    </div>
  )
);
Stat.displayName = "Stat";

export { Stat };
