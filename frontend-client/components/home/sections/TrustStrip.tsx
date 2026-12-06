"use client";

import Link from "next/link";
import { Headset, ShieldCheck, Truck } from "lucide-react";
import { useI18n } from "@/lib/i18n";

/** Common searches, straight to results. Bilingual, routes only. */
const POPULAR_SEARCHES: { ar: string; en: string; q: string }[] = [
  { ar: "موتور", en: "Motor", q: "موتور" },
  { ar: "حبال جر", en: "Ropes", q: "حبال" },
  { ar: "أبواب", en: "Doors", q: "باب" },
  { ar: "لوحة تحكم", en: "Controller", q: "لوحة" },
  { ar: "فرامل", en: "Brakes", q: "فرامل" },
];

/**
 * Thin band under the hero: the three trust promises and the popular
 * searches, which used to sit inside the hero. On phones the row scrolls
 * sideways from the start edge; from `sm` it wraps and centres.
 */
export function TrustStrip() {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  const trust = [
    { icon: ShieldCheck, label: L("ضمان مونترا على طلبات المتجر", "Montra guarantee on store orders") },
    { icon: Truck, label: L("توصيل لكل محافظات مصر", "Delivery across Egypt") },
    { icon: Headset, label: L("دعم سريع على واتساب", "Fast support on WhatsApp") },
  ];

  return (
    <section aria-label={L("لماذا مونترا", "Why Montra")} className="border-b border-border bg-surface">
      <div className="container mx-auto px-3 sm:px-5 lg:px-8">
        <div className="flex items-center gap-x-5 overflow-x-auto py-3 scrollbar-hide sm:flex-wrap sm:justify-center sm:gap-y-2 sm:py-3.5">
          {trust.map(({ icon: Icon, label }) => (
            <span
              key={label}
              className="flex shrink-0 items-center gap-2 whitespace-nowrap text-[13px] font-medium text-muted-foreground"
            >
              <Icon className="h-4 w-4 shrink-0 text-electric" />
              {label}
            </span>
          ))}
          <span aria-hidden className="h-5 w-px shrink-0 bg-border max-sm:mx-1" />
          <span className="shrink-0 text-xs text-muted-foreground">{L("بحث شائع:", "Popular:")}</span>
          {POPULAR_SEARCHES.map((p) => (
            <Link
              key={p.q}
              href={`/items?search=${encodeURIComponent(p.q)}`}
              className="shrink-0 whitespace-nowrap rounded-md border border-border bg-card px-3 py-1 text-xs font-medium text-foreground transition-colors hover:border-electric/60 hover:text-electric"
            >
              {L(p.ar, p.en)}
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
