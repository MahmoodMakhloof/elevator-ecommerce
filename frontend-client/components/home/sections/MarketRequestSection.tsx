"use client";

import Link from "next/link";
import { Camera, Store, Zap } from "lucide-react";
import { Card } from "@/components/ui/card";
import { PartRequestForm } from "@/components/market/PartRequestForm";
import { useMarket } from "@/components/market/shared";

/**
 * The first thing on the homepage: ask for a part. Most visitors come with a
 * specific part in mind, and the market answers faster than browsing does.
 */
export function MarketRequestSection() {
  const { L } = useMarket();
  return (
    <section className="border-b bg-gradient-to-b from-electric/5 to-transparent">
      <div className="mx-auto grid max-w-6xl gap-6 px-4 py-8 lg:grid-cols-[1fr_1.2fr] lg:items-center lg:py-12">
        <div className="space-y-4">
          <h2 className="text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
            {L("تحتاج قطعة مصاعد؟ اطلبها ويرسل لك التجار أسعارهم", "Need an elevator part? Ask once, traders send their prices")}
          </h2>
          <ul className="space-y-2 text-muted-foreground">
            <li className="flex items-center gap-2">
              <Camera className="size-4 text-electric" />
              {L("صوّر القطعة أو سجّل رسالة صوتية", "Snap the part or record a voice note")}
            </li>
            <li className="flex items-center gap-2">
              <Store className="size-4 text-electric" />
              {L("يصل طلبك لكل التجار المتخصصين في بلدك", "It reaches every specialised trader in your country")}
            </li>
            <li className="flex items-center gap-2">
              <Zap className="size-4 text-electric" />
              {L("قارن العروض واختر الأنسب — مجاناً", "Compare offers and pick the best — free")}
            </li>
          </ul>
          <Link href="/market" className="inline-block text-sm font-semibold text-primary underline-offset-4 hover:underline">
            {L("كيف يعمل السوق المفتوح؟", "How does the open market work?")}
          </Link>
        </div>
        <Card className="p-4 sm:p-5">
          <PartRequestForm compact />
        </Card>
      </div>
    </section>
  );
}
