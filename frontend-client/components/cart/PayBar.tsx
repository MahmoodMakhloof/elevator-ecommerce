"use client";

import type { ReactNode } from "react";
import { Price } from "@/components/v2/Price";
import { cn } from "@/lib/utils";

/**
 * Phones: what is paid, always in sight, beside the one button that moves on (the app's
 * PayBar). On wide screens the summary beside the page does this; `className` says from
 * which width the bar steps aside.
 */
export function PayBar({ label, amount, currency, className, children }: { label: string; amount: number; currency: string; className?: string; children: ReactNode }) {
  return (
    <div data-page-bar className={cn("fixed inset-x-0 bottom-[var(--bottom-nav-h)] z-40 bg-card px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-2", className)}>
      <div className="mx-auto flex max-w-2xl items-center gap-4">
        <div className="flex shrink-0 flex-col">
          <span className="text-xs text-muted-foreground">{label}</span>
          <Price amount={amount} currency={currency} size="md" />
        </div>
        <div className="min-w-0 flex-1">{children}</div>
      </div>
    </div>
  );
}
