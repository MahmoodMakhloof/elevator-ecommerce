"use client";

/**
 * «اطلب عروض أسعار من تجار آخرين» on a store item (COMPLETE-MARKET store link):
 * opens the open-market request form prefilled with the item name and brand.
 */

import Link from "next/link";
import { Tags } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useMarket } from "./shared";

export function AskTradersLink({ name, brand }: { name: string; brand?: string | null }) {
  const { L } = useMarket();
  const q = new URLSearchParams({ title: name.slice(0, 200), ...(brand ? { brand: brand.slice(0, 100) } : {}) });
  return (
    <div>
      <div className="flex flex-col gap-3 rounded-lg bg-card p-4 shadow-1 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-[13px] leading-relaxed text-muted-foreground">
          {L("تريد مقارنة الأسعار؟ اطلب عروضًا من تجار السوق المفتوح مجانًا.", "Want to compare prices? Ask open-market traders for offers, free.")}
        </p>
        <Button asChild variant="outline">
          <Link href={`/market?${q.toString()}`}>
            <Tags className="size-4" />
            {L("اطلب عروض أسعار من تجار آخرين", "Ask other traders for prices")}
          </Link>
        </Button>
      </div>
    </div>
  );
}
