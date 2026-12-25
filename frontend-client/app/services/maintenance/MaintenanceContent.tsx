"use client";

import Link from "next/link";
import { Wrench, BookOpen, ArrowRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ServiceTypeCard } from "@/components/services/ServiceTypeCard";
import { ServiceSteps } from "@/components/services/ServiceSteps";
import { UrgentRequestCallout } from "@/components/services/UrgentRequestCallout";
import { GuideFaq } from "@/components/guides/GuideFaq";
import { useI18n } from "@/lib/i18n";
import { getOfferSteps } from "@/lib/services/installationSteps";
import { useManagedMarket } from "@/components/providers/site-config-provider";
import { offerRequestHref } from "@/lib/services/offer-request";

const FAQ_MANAGED_OVERRIDES: Record<number, string> = {
  1: "ترسل طلبًا واحدًا تصف فيه المصعد والمشكلة، فيصلك أكثر من عرض من فنيين وشركات صيانة موثّقين. يذكر كل عرض رسوم الزيارة والسعر، وتختار مونترا لك الأنسب وتتابع الموعد والتنفيذ معك.",
  2: "لا. مونترا سوق يجمعك بفنيين وشركات موثّقين، وتتابع معك الاتفاق والدفع والتنفيذ مع من تختاره. الطلب مجاني، ولا تدفع لمونترا أي رسوم خدمة.",
};

const FAQ = [
  {
    q: "عقد الصيانة الدورية يشمل ماذا؟",
    a: "زيارات شهرية منتظمة لفحص وتشحيم الأجزاء الميكانيكية، اختبار أنظمة الأمان، وتقرير حالة بعد كل زيارة — بهدف تقليل الأعطال المفاجئة.",
  },
  {
    q: "كيف أطلب صيانة أو إصلاح عطل؟",
    a: "ترسل طلبًا واحدًا تصف فيه المصعد والمشكلة، فيصلك أكثر من عرض من فنيين وشركات صيانة موثّقين. يذكر كل عرض رسوم الزيارة والسعر، فتقارن بينها وتتواصل مع من تختاره مباشرة.",
  },
  {
    q: "هل تأخذ مونترا رسومًا أو تنفّذ الصيانة بنفسها؟",
    a: "لا. مونترا سوق يجمعك بفنيين وشركات موثّقين، والاتفاق والدفع والتنفيذ بينك وبين من تختاره. الطلب مجاني، ولا تدفع لمونترا أي رسوم.",
  },
  {
    q: "المصعد ما زال في الضمان، فهل أحتاج إلى عقد صيانة؟",
    a: "الضمان يغطي عيوب التصنيع والتركيب، لكن الصيانة الدورية هي التي تحافظ على الأداء وتقلل الأعطال الناتجة عن الاستخدام اليومي.",
  },
  {
    q: "هل يوجد فنيون في منطقتي؟",
    a: "يصل طلبك إلى الفنيين والشركات الموثّقين الذين يعملون في منطقتك. ويمكنك أيضًا تصفح دليل الفنيين والشركات وتقييماتهم قبل أن ترسل الطلب.",
  },
];

export function MaintenanceContent() {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const managed = useManagedMarket();
  const faq = managed ? FAQ.map((f, i) => (FAQ_MANAGED_OVERRIDES[i] ? { ...f, a: FAQ_MANAGED_OVERRIDES[i] } : f)) : FAQ;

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
              {L("صيانة الأسانسير وإصلاح المصاعد", "Elevator maintenance and repair")}
            </h1>
            <p className="mx-auto max-w-2xl text-lg leading-relaxed text-ink-foreground/75">
              {L(
                "من إصلاح عطل مفاجئ إلى عقد صيانة دورية أو تحديث مصعد قديم: اطلب مرة واحدة، فتصلك عروض من فنيين وشركات صيانة موثّقين، وتختار من تتعامل معه.",
                "From a sudden breakdown to a maintenance contract or modernizing an older lift: ask once, verified technicians and maintenance companies send offers, and you choose who to work with."
              )}
            </p>
            <div className="flex justify-center pt-2">
              <Button asChild size="lg" variant="electric">
                <Link href={offerRequestHref("maintenance")}>
                  {L("اطلب عروض شركات الصيانة", "Get offers from maintenance companies")}
                  <ArrowRight className="size-4 rtl:rotate-180" aria-hidden />
                </Link>
              </Button>
            </div>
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

        {/* ── URGENT ─────────────────────────────────────── */}
        <section className="mx-auto max-w-6xl">
          <UrgentRequestCallout />
        </section>

        {/* ── HOW IT WORKS ───────────────────────────────── */}
        <section className="mx-auto max-w-6xl" aria-labelledby="maint-how-title">
          <h2 id="maint-how-title" className="mb-4 text-xl font-bold text-foreground md:text-2xl">
            {L("كيف تطلب صيانة مصاعد على مونترا", "How elevator maintenance works on Montra")}
          </h2>
          <ServiceSteps steps={getOfferSteps(L, "maintenance", managed)} />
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
                  {L("هل تريد أن تشخّص العطل بنفسك أولًا؟", "Want to diagnose the fault yourself first?")}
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
          <GuideFaq faq={faq} />
        </section>
      </div>
    </div>
  );
}
