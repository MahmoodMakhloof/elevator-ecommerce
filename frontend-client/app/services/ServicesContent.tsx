"use client";

import Link from "next/link";
import { Package, Building2, Wrench, Boxes, ArrowRight } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useI18n } from "@/lib/i18n";
import { useManagedMarket } from "@/components/providers/site-config-provider";

interface Pillar {
  icon: LucideIcon;
  titleAr: string;
  titleEn: string;
  descAr: string;
  descEn: string;
  href: string;
}

const PILLARS: Pillar[] = [
  {
    icon: Package,
    titleAr: "توريد قطع الغيار",
    titleEn: "Spare parts supply",
    descAr: "قطع غيار مصاعد لمختلف الماركات من موردين موثّقين، وبأسعار واضحة.",
    descEn: "Elevator spare parts for many brands from verified suppliers, at clear prices.",
    href: "/items",
  },
  {
    icon: Building2,
    titleAr: "تركيب مصعد جديد",
    titleEn: "New elevator installation",
    descAr: "اطلب مرة واحدة، فتصلك عروض من شركات تركيب موثّقة تقارن بينها.",
    descEn: "Ask once and compare offers from verified installation companies.",
    href: "/services/installation",
  },
  {
    icon: Wrench,
    titleAr: "الصيانة والإصلاح",
    titleEn: "Maintenance & repair",
    descAr: "إصلاح أعطال وعقود صيانة دورية وتحديث، بعروض من فنيين وشركات موثّقين.",
    descEn: "Repairs, maintenance contracts and modernization, with offers from verified technicians and companies.",
    href: "/services/maintenance",
  },
];

export function ServicesContent() {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const managed = useManagedMarket();

  return (
    <div dir={locale === "ar" ? "rtl" : "ltr"} className="min-h-screen pb-20">
      {/* ── HERO ───────────────────────────────────────────── */}
      <section className="relative overflow-hidden bg-ink pb-24 pt-20 text-ink-foreground md:pb-28 md:pt-24">
        <div className="blueprint-grid pointer-events-none absolute inset-0" aria-hidden />
        <div
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-transparent via-ink/40 to-ink"
          aria-hidden
        />
        <div
          className="pointer-events-none absolute -top-32 left-1/2 size-[34rem] -translate-x-1/2 rounded-full bg-electric/15 blur-3xl"
          aria-hidden
        />
        <div className="container relative z-10 mx-auto px-3 sm:px-5 lg:px-8">
          <div className="mx-auto max-w-3xl space-y-4 text-center">
            <div className="flex justify-center">
              <Badge variant="electric" className="bg-electric/15">
                <Wrench className="size-3.5" />
                {L("سوق خدمات المصاعد", "The elevator services market")}
              </Badge>
            </div>
            <h1 className="text-3xl font-bold tracking-tight md:text-5xl lg:text-6xl">
              {L(
                "قطع غيار وتركيب وصيانة: كل ما يحتاجه المصعد في سوق واحد",
                "Parts, installation and maintenance: everything your elevator needs, in one market"
              )}
            </h1>
            <p className="mx-auto max-w-2xl text-lg leading-relaxed text-ink-foreground/75">
              {L(
                managed
                  ? "من قطعة غيار إلى مصعد كامل: اطلب مرة واحدة، فتصلك عروض من تجار وفنيين وشركات موثّقين، وتختار مونترا لك الأنسب وتتابع طلبك حتى التسليم. مونترا لا تأخذ منك أي رسوم خدمة."
                  : "من قطعة غيار إلى مصعد كامل: اطلب مرة واحدة، فتصلك عروض من تجار وفنيين وشركات موثّقين، وتتعامل مع من تختاره مباشرة. مونترا لا تأخذ منك أي رسوم.",
                managed
                  ? "From a spare part to a complete elevator: ask once, verified traders, technicians and companies send offers, and Montra picks the best fit and follows your order until delivery. No service fee."
                  : "From a spare part to a complete elevator: ask once, verified traders, technicians and companies send offers, and you deal with the one you choose directly. Montra charges you nothing."
              )}
            </p>
          </div>
        </div>
      </section>

      <div className="container relative z-10 mx-auto -mt-12 space-y-16 px-3 sm:px-5 lg:px-8">
        {/* ── THREE PILLARS ──────────────────────────────── */}
        <section className="mx-auto max-w-6xl">
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {PILLARS.map((pillar) => {
              const Icon = pillar.icon;
              return (
                <Card key={pillar.href} className="flex h-full flex-col overflow-hidden transition-shadow hover:shadow-md">
                  <CardContent className="flex flex-1 flex-col p-4">
                    <span className="mb-4 flex size-11 items-center justify-center rounded-lg bg-electric/10 text-electric">
                      <Icon className="size-5" />
                    </span>
                    <h2 className="text-lg font-bold text-foreground">{L(pillar.titleAr, pillar.titleEn)}</h2>
                    <p className="mt-2 flex-1 text-sm leading-6 text-muted-foreground">
                      {L(pillar.descAr, pillar.descEn)}
                    </p>
                    <Link
                      href={pillar.href}
                      className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-electric transition-colors hover:text-electric-hover"
                    >
                      {L("اعرف المزيد", "Learn more")}
                      <ArrowRight className="size-4 rtl:rotate-180" />
                    </Link>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </section>

        {/* ── DESIGN-CABIN CTA ──────────────────────────── */}
        <section className="mx-auto max-w-6xl">
          <div className="relative overflow-hidden rounded-xl border border-border bg-gradient-to-br from-primary/5 via-card to-card p-5 md:p-7">
            <div className="relative z-10 flex flex-col items-center gap-5 text-center md:flex-row md:items-center md:justify-between md:text-start">
              <div>
                <span className="inline-flex items-center gap-2 rounded-md bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
                  <Boxes className="size-3.5" />
                  {L("صمّم كابينتك", "Design your cabin")}
                </span>
                <h2 className="mt-3 text-xl font-bold text-foreground md:text-2xl">
                  {L("هل تريد أن تصمّم كابينة مصعدك بنفسك؟", "Want to design your own elevator cabin?")}
                </h2>
                <p className="mt-1 max-w-xl text-muted-foreground">
                  {L(
                    "اختر المقاسات والخامات وشاهد السعر مباشرة، ثم اطلبها من مصنع كبائن موثّق يصنّعها ويشحنها إليك، ويركّبها فنيّك.",
                    "Choose the size and finishes and see the price live, then order from a verified cabin factory that builds and ships it; your technician installs it."
                  )}
                </p>
              </div>
              <Link
                href="/studio"
                className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-electric px-5 py-2.5 text-sm font-semibold text-electric-foreground shadow-electric transition-all hover:bg-electric-hover active:translate-y-px"
              >
                {L("صمّم كابينتك", "Design your cabin")}
                <ArrowRight className="size-4 rtl:rotate-180" />
              </Link>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
