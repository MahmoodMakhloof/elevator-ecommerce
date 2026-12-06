"use client";

import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export type CartNoticeTone = "danger" | "warning" | "info";

export interface CartNoticeRow {
  key: string;
  tone: CartNoticeTone;
  icon: LucideIcon;
  title: ReactNode;
  body?: ReactNode;
  action?: ReactNode;
}

const RANK: Record<CartNoticeTone, number> = { danger: 0, warning: 1, info: 2 };

const SURFACE: Record<CartNoticeTone, string> = {
  danger: "bg-destructive-soft",
  warning: "bg-warning-soft",
  info: "bg-action-soft",
};

const ICON: Record<CartNoticeTone, string> = {
  danger: "text-destructive",
  warning: "text-warning",
  info: "text-action-text",
};

/**
 * One inline notice for everything the cart needs to say (stock, repricing,
 * unpriced parts) instead of a stack of banners: the most urgent message
 * first, the block tinted by it, the others as divider rows inside.
 */
export function CartNotice({ rows, className }: { rows: CartNoticeRow[]; className?: string }) {
  if (rows.length === 0) return null;
  const sorted = [...rows].sort((a, b) => RANK[a.tone] - RANK[b.tone]);
  return (
    <div role="status" className={cn("rounded-lg px-4", SURFACE[sorted[0].tone], className)}>
      <ul className="divide-y divide-foreground/10">
        {sorted.map((row) => {
          const Icon = row.icon;
          return (
            <li key={row.key} className="flex flex-wrap items-start gap-3 py-4">
              <Icon className={cn("mt-0.5 h-5 w-5 shrink-0", ICON[row.tone])} strokeWidth={1.75} aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-medium text-foreground">{row.title}</p>
                {row.body ? <div className="mt-1 text-[13px] leading-relaxed text-muted-foreground">{row.body}</div> : null}
              </div>
              {row.action ? <div className="ms-8 shrink-0 sm:ms-0">{row.action}</div> : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
