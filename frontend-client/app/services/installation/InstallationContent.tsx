"use client";

import Link from "next/link";
import {
  Building2,
  CalendarCheck,
  Ruler,
  FileCheck2,
  Truck,
  CheckCircle2,
  ArrowRight,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ServiceSteps, type ServiceStep } from "@/components/services/ServiceSteps";
import { GuideFaq } from "@/components/guides/GuideFaq";
import { useI18n } from "@/lib/i18n";
import { useSiteConfig } from "@/components/providers/site-config-provider";
import { serviceFee } from "@/lib/services/labels";
import { formatCurrency } from "@/lib/utils";

const INCLUDES_AR = [
  "مقاسات البئر والغرفة",
  "الحمولة والسرعة المناسبة",
  "مصدر الكهرباء",
  "اختيار الماكينة والكنترول",
  "متطلبات الأمان",
];
const INCLUDES_EN = [
  "Shaft and machine room dimensions",
  "The right capacity and speed",
  "The power source",
  "Choosing the machine and controller",
  "Safety requirements",
];

const FAQ = [
  {
    q: "هل رسوم المعاينة بتتخصم؟",
    a: "أيوه، من قيمة التنفيذ — رسوم المعاينة بتتخصم بالكامل من عرض السعر لو قررت تكمل معانا.",
  },
  {
    q: "المعاينة بتاخد قد إيه؟",
    a: "من ٣٠ لـ ٦٠ دقيقة في الموقع حسب حجم المبنى وعدد الأدوار، والتقرير الفني بيوصلك أونلاين بعدها بأيام قليلة.",
  },
  {
    q: "بتغطوا أنهي محافظات؟",
    a: "كل محافظات مصر — الميعاد بيتحدد بعد تأكيد الدفع.",
  },
  {
    q: "إزاي بدفع؟",
    a: "تحويل بنكي أو إنستاباي، وترفع صورة الإيصال على الموقع عشان نأكّد الدفع ونحدد ميعاد المعاينة.",
  },
];

export function InstallationContent() {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const config = useSiteConfig();
  const fee = serviceFee(config, "NEW_INSTALLATION");

  const steps: ServiceStep[] = [
    {
      icon: CalendarCheck,
      title: L("احجز المعاينة وادفع رسومها", "Book the survey and pay its fee"),
      body: L(
        "تحدد نوع الخدمة وتدفع رسوم المعاينة أونلاين.",
        "Choose the service type and pay the inspection fee online."
      ),
    },
    {
      icon: Ruler,
      title: L("مهندس يزور الموقع ويقيس البئر", "An engineer visits and measures the shaft"),
      body: L(
        "زيارة ميدانية لأخذ كل المقاسات والمتطلبات الفنية.",
        "An on-site visit to take every measurement and technical requirement."
      ),
    },
    {
      icon: FileCheck2,
      title: L("تقرير فني وعرض سعر أونلاين", "A technical report and an online quote"),
      body: L(
        "تقرير مفصّل وعرض سعر — رسوم المعاينة مخصومة منه.",
        "A detailed report and a quote — with the inspection fee deducted from it."
      ),
    },
    {
      icon: Truck,
      title: L("توريد وتركيب وتشغيل وتسليم بضمان", "Supply, install, commission and hand over — under warranty"),
      body: L(
        "من التوريد لحد التشغيل والتسليم، بضمان مكتوب.",
        "From supply through to commissioning and handover, under a written warranty."
      ),
    },
  ];

  const includes = locale === "ar" ? INCLUDES_AR : INCLUDES_EN;

  return (
    <div dir={locale === "ar" ? "rtl" : "ltr"} className="min-h-screen pb-20">
      {/* ── HERO ───────────────────────────────────────────── */}
      <section className="relative overflow-hidden bg-ink pb-20 pt-16 text-ink-foreground md:pb-24 md:pt-20">
        <div className="blueprint-grid pointer-events-none absolute inset-0" aria-hidden />
        <div
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-transparent via-ink/40 to-ink"
          aria-hidden
        />
        <div className="container relative z-10 mx-auto px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-3xl space-y-6 text-center">
            <div className="flex justify-center">
              <Badge variant="electric" className="bg-electric/15">
                <Building2 className="size-3.5" />
                {L("تركيب أسانسير جديد", "New elevator installation")}
              </Badge>
            </div>
            <h1 className="text-3xl font-bold tracking-tight md:text-5xl">
              {L("تركيب أسانسير جديد بمعاينة هندسية أولاً", "New elevator installation, starting with an engineering survey")}
            </h1>
            <p className="mx-auto max-w-2xl text-lg leading-relaxed text-ink-foreground/75">
              {L(
                "معاينة دقيقة قبل أي التزام — عشان عرض السعر يبقى مبني على واقع مبناك مش تخمين.",
                "A precise survey before any commitment — so the quote is built on your building, not a guess."
              )}
            </p>
            <div className="flex justify-center pt-2">
              <Button asChild size="lg" variant="electric">
                <Link href="/services/book?type=NEW_INSTALLATION">
                  {L("احجز المعاينة", "Book the survey")}
                  <ArrowRight className="size-4 rtl:rotate-180" />
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </section>

      <div className="container relative z-10 mx-auto -mt-10 space-y-16 px-4 sm:px-6 lg:px-8">
        {/* ── STEPS ──────────────────────────────────────── */}
        <section className="mx-auto max-w-6xl rounded-xl border border-border bg-card p-6 shadow-sm md:p-8">
          <div className="mb-6 text-center">
            <h2 className="text-xl font-bold md:text-2xl">{L("رحلة التركيب", "The installation journey")}</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {L("من المعاينة للتسليم في ٤ خطوات واضحة", "From survey to handover in 4 clear steps")}
            </p>
          </div>
          <ServiceSteps steps={steps} />
        </section>

        {/* ── INCLUDES + FEE ─────────────────────────────── */}
        <section className="mx-auto grid max-w-6xl gap-6 lg:grid-cols-5">
          <Card className="lg:col-span-3">
            <CardContent className="p-6 md:p-8">
              <h2 className="text-lg font-bold text-foreground">{L("المعاينة بتشمل", "The survey covers")}</h2>
              <ul className="mt-4 space-y-3">
                {includes.map((item) => (
                  <li key={item} className="flex items-start gap-2.5 text-sm text-muted-foreground">
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" />
                    {item}
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>

          <Card className="flex flex-col justify-between lg:col-span-2">
            <CardContent className="flex flex-1 flex-col p-6 md:p-8">
              <h2 className="text-lg font-bold text-foreground">{L("رسوم المعاينة", "Survey fee")}</h2>
              <p className="mt-3 text-3xl font-bold text-electric">
                {fee != null ? formatCurrency(fee) : L("السعر بعد المعاينة", "Price after inspection")}
              </p>
              <p className="mt-2 text-sm text-muted-foreground">
                {L("مخصومة بالكامل من عرض السعر لو قررت تكمل معانا.", "Fully deducted from the quote if you go ahead with us.")}
              </p>
              <Button asChild variant="electric" className="mt-5">
                <Link href="/services/book?type=NEW_INSTALLATION">
                  {L("احجز المعاينة الآن", "Book the survey now")}
                  <ArrowRight className="size-4 rtl:rotate-180" />
                </Link>
              </Button>
            </CardContent>
          </Card>
        </section>

        {/* ── FAQ ────────────────────────────────────────── */}
        <section className="mx-auto max-w-6xl">
          <GuideFaq faq={FAQ} />
        </section>
      </div>
    </div>
  );
}
