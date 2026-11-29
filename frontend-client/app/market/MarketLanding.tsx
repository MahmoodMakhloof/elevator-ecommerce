"use client";

import Link from "next/link";
import { BadgeCheck, Camera, ListChecks, MessagesSquare, Store } from "lucide-react";
import { Card } from "@/components/ui/card";
import { PartRequestForm } from "@/components/market/PartRequestForm";
import { useMarket } from "@/components/market/shared";
import { useAuthStore } from "@/lib/store/auth.store";

/** The open market's front door: the request form first, the explanation after. */
export function MarketLanding() {
  const { L } = useMarket();
  const user = useAuthStore((s) => s.user);

  const steps = [
    { icon: Camera, title: L("صوّر أو سجّل", "Snap or record"), body: L("صورة القطعة أو لوحة بياناتها، أو رسالة صوتية.", "A photo of the part or its nameplate, or a voice note.") },
    { icon: Store, title: L("التجار يرسلون أسعارهم", "Traders send prices"), body: L("نرسل طلبك للتجار المتخصصين في بلدك فوراً.", "We send it to specialised traders in your country right away.") },
    { icon: ListChecks, title: L("قارن واختر", "Compare and choose"), body: L("العروض مرتبة من الأرخص، مع الضمان والمنشأ ومدة التسليم.", "Offers sorted by price, with warranty, origin and delivery time.") },
    { icon: MessagesSquare, title: L("تواصل مباشرة", "Contact directly"), body: L("اتصل بالتاجر أو راسله على واتساب وأكمل الصفقة.", "Call the trader or message them on WhatsApp and close the deal.") },
  ];

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:py-12">
      <div className="grid gap-8 lg:grid-cols-[1fr_1.1fr] lg:items-start">
        <div className="space-y-5 lg:sticky lg:top-24">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-electric/10 px-3 py-1 text-xs font-semibold text-electric">
            {L("السوق المفتوح للمصاعد", "The open elevator market")}
          </span>
          <h1 className="text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
            {L("اطلب أي قطعة مصاعد، والتجار يتنافسون على السعر", "Ask for any elevator part — traders compete on price")}
          </h1>
          <p className="text-lg text-muted-foreground">
            {L(
              "بدلاً من التنقل بين التجار وسؤال كل واحد: اطلب مرة واحدة من مكانك، وتصلك العروض خلال دقائق.",
              "Instead of calling trader after trader, ask once from where you are and get offers within minutes.",
            )}
          </p>
          <ol className="grid gap-3 sm:grid-cols-2">
            {steps.map((s, i) => (
              <li key={s.title} className="flex gap-3 rounded-md border bg-card p-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-electric/10 text-electric">
                  <s.icon className="size-4" />
                </span>
                <span>
                  <span className="block text-sm font-semibold">
                    {i + 1}. {s.title}
                  </span>
                  <span className="text-xs text-muted-foreground">{s.body}</span>
                </span>
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap gap-4 text-sm">
            {user && (
              <Link href="/market/requests" className="font-semibold text-primary underline-offset-4 hover:underline">
                {L("طلباتي وعروضها ←", "My requests & offers →")}
              </Link>
            )}
            {user && !user.proType && (
              <Link href="/profile/verification" className="inline-flex items-center gap-1 font-semibold text-primary underline-offset-4 hover:underline">
                <BadgeCheck className="size-4" />
                {L("فني أو شركة؟ وثّق حسابك لأسعار أفضل", "Technician or company? Get verified for better prices")}
              </Link>
            )}
          </div>
        </div>

        <Card className="p-4 sm:p-6">
          <h2 className="mb-4 text-lg font-bold">{L("طلب قطعة جديد", "New part request")}</h2>
          <PartRequestForm />
        </Card>
      </div>
    </div>
  );
}
