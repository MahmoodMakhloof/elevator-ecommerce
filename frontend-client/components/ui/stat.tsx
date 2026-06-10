"use client";

import * as React from "react";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";

export interface StatProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Already-formatted metric value. */
  value: React.ReactNode;
  /** Already-translated metric label. */
  label: React.ReactNode;
  /** Optional delta string (e.g. "+12%"). */
  delta?: React.ReactNode;
  /** Whether the delta is a positive movement (drives color + arrow). */
  deltaPositive?: boolean;
  /** Optional leading icon. */
  icon?: React.ReactNode;
}

const Stat = React.forwardRef<HTMLDivElement, StatProps>(
  ({ value, label, delta, deltaPositive = true, icon, className, ...props }, ref) => {
    return (
      <div
        ref={ref}
        className={cn(
          "flex flex-col gap-1.5 rounded-md border border-border bg-card p-5 text-start shadow-sm",
          className
        )}
        {...props}
      >
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm font-medium text-muted-foreground">{label}</span>
          {icon ? (
            <span className="flex h-9 w-9 items-center justify-center rounded-md bg-accent text-accent-foreground [&_svg]:size-4">
              {icon}
            </span>
          ) : null}
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <span className="text-3xl font-bold leading-none tracking-tight text-foreground">
            {value}
          </span>
          {delta != null ? (
            <span
              className={cn(
                "inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-xs font-semibold [&_svg]:size-3",
                deltaPositive
                  ? "bg-success-soft text-success"
                  : "bg-destructive-soft text-destructive"
              )}
            >
              {deltaPositive ? <ArrowUpRight /> : <ArrowDownRight />}
              {delta}
            </span>
          ) : null}
        </div>
      </div>
    );
  }
);
Stat.displayName = "Stat";

export { Stat };
