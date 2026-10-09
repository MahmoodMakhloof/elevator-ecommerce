"use client";

import Link from "next/link";
import { Package, Building2, Wrench, Boxes, ArrowRight } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useI18n } from "@/lib/i18n";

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
    descAr: "قطع غيار أصلية وبديلة لكل الماركات، من مصادر بتعتمدها مونترا وبأسعار واضحة.",
    descEn: "Genuine and compatible parts for every brand, from sources Montra approves, at clear prices.",
    href: "/items",
  },
  {
    icon: Building2,
    titleAr: "تركيب أسانسير جديد",
    titleEn: "New elevator installation",
    descAr: "معاينة هندسية، تصميم، توريد وتركيب حتى التشغيل والتسليم بضمان.",
    descEn: "Engineering survey, design, supply and installation through to handover, under warranty.",
    href: "/services/installation",
  },
  {
    icon: Wrench,
    titleAr: "الصيانة والإصلاح",
    titleEn: "Maintenance & repair",
    descAr: "إصلاح أعطال، عقود صيانة دورية، وتحديث الأسانسيرات القديمة.",
    descEn: "Breakdown repair, periodic maintenance contracts, and modernization of older lifts.",
    href: "/services/maintenance",
  },
];

export function ServicesContent() {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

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
        <div className="container relative z-10 mx-auto px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-3xl space-y-6 text-center">
            <div className="flex justify-center">
              <Badge variant="electric" className="bg-electric/15">
                <Wrench className="size-3.5" />
                {L("خدمات مونترا", "Montra services")}
              </Badge>
            </div>
            <h1 className="text-3xl font-bold tracking-tight md:text-5xl lg:text-6xl">
              {L(
                "توريد · تركيب · صيانة — كل اللي الأسانسير محتاجه في مكان واحد",
                "Supply · installation · maintenance — everything your elevator needs, in one place"
              )}
            </h1>
            <p className="mx-auto max-w-2xl text-lg leading-relaxed text-ink-foreground/75">
              {L(
                "من قطعة غيار لأسانسير كامل بضمان، مونترا بترتّب لك التوريد والتركيب مع فريق معتمد وتتابع معاك من الأول للتسليم.",
                "From a single spare part to a complete elevator under warranty — Montra arranges supply and installation with a vetted team and follows through to handover."
              )}
            </p>
          </div>
        </div>
      </section>

      <div className="container relative z-10 mx-auto -mt-12 space-y-16 px-4 sm:px-6 lg:px-8">
        {/* ── THREE PILLARS ──────────────────────────────── */}
        <section className="mx-auto max-w-6xl">
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {PILLARS.map((pillar) => {
              const Icon = pillar.icon;
              return (
                <Card key={pillar.href} className="flex h-full flex-col overflow-hidden transition-shadow hover:shadow-md">
                  <CardContent className="flex flex-1 flex-col p-6">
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
                      {L("اعرف أكتر", "Learn more")}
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
          <div className="relative overflow-hidden rounded-xl border border-border bg-gradient-to-br from-primary/5 via-card to-card p-8 md:p-10">
            <div className="relative z-10 flex flex-col items-center gap-5 text-center md:flex-row md:items-center md:justify-between md:text-start">
              <div>
                <span className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
                  <Boxes className="size-3.5" />
                  {L("صمّم كابينتك", "Design your cabin")}
                </span>
                <h2 className="mt-3 text-xl font-bold text-foreground md:text-2xl">
                  {L("عايز تصمّم كابينة مصعدك بنفسك؟", "Want to design your own elevator cabin?")}
                </h2>
                <p className="mt-1 max-w-xl text-muted-foreground">
                  {L(
                    "اختار المقاسات والخامات وشوف السعر أونلاين، واحنا بندوّر على المصنع المناسب وننفّذ.",
                    "Choose the size and finishes and see the price online — we find the right factory and get it built."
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
