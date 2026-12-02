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
      className={`flex flex-col gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 sm:flex-row sm:items-center sm:justify-between dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100 ${className}`}
    >
      <p className="flex items-start gap-2 font-medium">
        <Store className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        {L(
          "المتجر متاح حاليًا في مصر فقط — اطلب القطعة من السوق المفتوح",
          "The store is currently available in Egypt only — request the part on the open market",
        )}
      </p>
      <Link
        href="/market"
        className="inline-flex shrink-0 items-center justify-center rounded-lg bg-amber-900 px-4 py-2 font-semibold text-white hover:bg-amber-800 dark:bg-amber-200 dark:text-amber-950"
      >
        {L("اطلب من السوق المفتوح", "Request on the open market")}
      </Link>
    </div>
  );
}
