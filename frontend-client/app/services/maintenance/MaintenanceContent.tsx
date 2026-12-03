"use client";

import Link from "next/link";
import { Wrench, BookOpen, ArrowRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ServiceTypeCard } from "@/components/services/ServiceTypeCard";
import { EmergencyCallout } from "@/components/services/EmergencyCallout";
import { GuideFaq } from "@/components/guides/GuideFaq";
import { useI18n } from "@/lib/i18n";

const FAQ = [
  {
    q: "عقد الصيانة الدورية يشمل ماذا؟",
    a: "زيارات شهرية منتظمة لفحص وتشحيم الأجزاء الميكانيكية، اختبار أنظمة الأمان، وتقرير حالة بعد كل زيارة — بهدف تقليل الأعطال المفاجئة.",
  },
  {
    q: "كيف أطلب صيانة أو إصلاح عطل؟",
    a: "تحجز معاينة من الموقع، مهندس يعاين الأسانسير ويحدد العطل، وبعدها تستلم عرض سعر للإصلاح قبل أي التزام.",
  },
  {
    q: "الأسانسير لا يزال في الضمان، هل محتاج عقد صيانة؟",
    a: "الضمان يغطي عيوب التصنيع والتركيب، لكن الصيانة الدورية هي التي تحافظ على الأداء وتقلل الأعطال الناتجة عن الاستخدام اليومي.",
  },
  {
    q: "ما المحافظات التي تغطّونها؟",
    a: "المحافظات المتاحة تظهر لك في خطوة الحجز، وإن لم تكن محافظتك موجودة يمكنك التواصل معنا مباشرة.",
  },
];

export function MaintenanceContent() {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  return (
    <div dir={locale === "ar" ? "rtl" : "ltr"} className="min-h-screen pb-20">
      {/* ── HERO ───────────────────────────────────────────── */}
      <section className="relative overflow-hidden bg-ink pb-20 pt-16 text-ink-foreground md:pb-24 md:pt-20">
        <div className="blueprint-grid pointer-events-none absolute inset-0" aria-hidden />
        <div
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-transparent via-ink/40 to-ink"
          aria-hidden
        />
        <div className="container relative z-10 mx-auto px-3 sm:px-5 lg:px-8">
          <div className="mx-auto max-w-3xl space-y-4 text-center">
            <div className="flex justify-center">
              <Badge variant="electric" className="bg-electric/15">
                <Wrench className="size-3.5" />
                {L("الصيانة والإصلاح", "Maintenance & repair")}
              </Badge>
            </div>
            <h1 className="text-3xl font-bold tracking-tight md:text-5xl">
              {L("صيانة وإصلاح الأسانسيرات", "Elevator maintenance and repair")}
            </h1>
            <p className="mx-auto max-w-2xl text-lg leading-relaxed text-ink-foreground/75">
              {L(
                "من إصلاح عطل مفاجئ لعقد صيانة دورية أو تحديث أسانسير قديم — مهندس يعاين الأول، وبعدين عرض السعر.",
                "From a sudden breakdown to a periodic maintenance contract or modernizing an older lift — an engineer surveys first, then you get a quote."
              )}
            </p>
          </div>
        </div>
      </section>

      <div className="container relative z-10 mx-auto -mt-10 space-y-16 px-3 sm:px-5 lg:px-8">
        {/* ── SERVICE TYPES ──────────────────────────────── */}
        <section className="mx-auto max-w-6xl">
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            <ServiceTypeCard type="REPAIR" />
            <ServiceTypeCard type="MAINTENANCE_CONTRACT" />
            <ServiceTypeCard type="MODERNIZATION" />
          </div>
        </section>

        {/* ── EMERGENCY ──────────────────────────────────── */}
        <section className="mx-auto max-w-6xl">
          <EmergencyCallout />
        </section>

        {/* ── GUIDES CTA ─────────────────────────────────── */}
        <section className="mx-auto max-w-6xl">
          <div className="relative overflow-hidden rounded-xl border border-border bg-gradient-to-br from-primary/5 via-card to-card p-5 md:p-7">
            <div className="relative z-10 flex flex-col items-center gap-5 text-center md:flex-row md:items-center md:justify-between md:text-start">
              <div>
                <span className="inline-flex items-center gap-2 rounded-md bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
                  <BookOpen className="size-3.5" />
                  {L("دليل الصيانة", "Maintenance guides")}
                </span>
                <h2 className="mt-3 text-xl font-bold text-foreground md:text-2xl">
                  {L("هل تريد أن تشخّص العطل بنفسك الأول؟", "Want to diagnose the fault yourself first?")}
                </h2>
                <p className="mt-1 max-w-xl text-muted-foreground">
                  {L(
                    "دليل صيانة المصاعد يتضمن تشخيص وإصلاح خطوة بخطوة لكل الأعطال الشائعة.",
                    "The maintenance guide walks through step-by-step diagnosis and repair for every common fault."
                  )}
                </p>
              </div>
              <Link
                href="/guides"
                className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-border-strong bg-card px-5 py-2.5 text-sm font-semibold text-foreground shadow-xs transition-all hover:bg-surface hover:border-primary/40 active:translate-y-px"
              >
                {L("دليل الصيانة", "Maintenance guides")}
                <ArrowRight className="size-4 rtl:rotate-180" />
              </Link>
            </div>
          </div>
        </section>

        {/* ── FAQ ────────────────────────────────────────── */}
        <section className="mx-auto max-w-6xl">
          <GuideFaq faq={FAQ} />
        </section>
      </div>
    </div>
  );
}
