"use client";

import Link from "next/link";
import { Store } from "lucide-react";
import { useMarket } from "@/components/market/shared";

/**
 * Shown instead of purchase actions where the store does not ship
 * (lib/store/store-availability.ts): points to the open market, which works
 * in every Montra country.
 */
export function StoreAvailabilityBanner({ className = "" }: { className?: string }) {
  const { L } = useMarket();
  return (
    <div
      role="status"
      className={`flex flex-col gap-3 rounded bg-signal-soft p-4 text-[15px] text-signal-soft-foreground sm:flex-row sm:items-center sm:justify-between ${className}`}
    >
      <p className="flex items-start gap-2 font-medium leading-relaxed">
        <Store className="mt-1 h-5 w-5 shrink-0" strokeWidth={1.75} aria-hidden />
        {L(
          "المتجر متاح حاليًا في مصر فقط — اطلب القطعة من السوق المفتوح",
          "The store is currently available in Egypt only — request the part on the open market",
        )}
      </p>
      <Link
        href="/market"
        className="focus-ring inline-flex h-11 shrink-0 items-center justify-center rounded border-[1.5px] border-border-strong bg-card px-4 text-sm font-medium text-foreground hover:bg-surface"
      >
        {L("اطلب من السوق المفتوح", "Request on the open market")}
      </Link>
    </div>
  );
}
