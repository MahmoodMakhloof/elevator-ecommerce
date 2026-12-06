"use client";

/**
 * «قارن بأسعار تجار آخرين» under a PRICED store item (COMPLETE-MARKET store
 * link): opens the open-market request form prefilled with the item (name,
 * linked brand, category, main photo). Quote-only items do not show it: their
 * own primary action is already «اطلب عروض أسعار لهذه القطعة» (owner
 * decision 2026-12-07).
 */

import Link from "next/link";
import { Tags } from "lucide-react";
import { Button } from "@/components/ui/button";
import { storeItemRequestHref } from "@/lib/market/item-request";
import type { Item } from "@/lib/types";
import { useMarket } from "./shared";

export function AskTradersLink({ item }: { item: Pick<Item, "name" | "nameAr" | "brandRef" | "category" | "images"> }) {
  const { L } = useMarket();
  return (
    <div className="mx-auto max-w-6xl px-4 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4">
        <p className="text-sm text-muted-foreground">
          {L("تريد مقارنة الأسعار؟ اطلب عروضًا من تجار السوق المفتوح مجانًا.", "Want to compare prices? Ask open-market traders for offers, free.")}
        </p>
        <Button asChild variant="outline">
          <Link href={storeItemRequestHref(item)}>
            <Tags className="size-4" />
            {L("قارن بأسعار تجار آخرين", "Compare other traders' prices")}
          </Link>
        </Button>
      </div>
    </div>
  );
}
