"use client";

import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { useJoinFormat } from "./shared";

/** Compact vertical status timeline for the demo order/offer cards. */
export function StatusTimeline({ items, current }: { items: string[]; current: number }) {
  const { num } = useJoinFormat();
  return (
    <ol className="space-y-0">
      {items.map((label, i) => {
        const done = i < current;
        const active = i === current;
        return (
          <li key={i} className="relative flex items-center gap-3 pb-3 last:pb-0">
            {i < items.length - 1 && (
              <span
                aria-hidden
                className={cn(
                  "absolute start-[11px] top-6 h-[calc(100%-1.5rem)] w-0.5",
                  done ? "bg-success" : "bg-border"
                )}
              />
            )}
            <span
              className={cn(
                "relative grid size-6 shrink-0 place-items-center rounded-full border text-[11px] font-bold",
                done && "border-success bg-success text-success-foreground",
                active && "border-primary bg-primary text-primary-foreground",
                !done && !active && "border-border-strong bg-card text-muted-foreground"
              )}
            >
              {done ? <Check className="size-3.5" aria-hidden /> : num(i + 1)}
            </span>
            <span
              className={cn(
                "text-sm",
                active ? "font-semibold text-foreground" : done ? "text-foreground" : "text-muted-foreground"
              )}
              aria-current={active ? "step" : undefined}
            >
              {label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
