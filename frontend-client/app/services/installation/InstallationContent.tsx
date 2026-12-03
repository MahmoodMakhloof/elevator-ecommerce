"use client";

import Link from "next/link";
import { Building2, CheckCircle2, ArrowRight } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ServiceSteps } from "@/components/services/ServiceSteps";
import { GuideFaq } from "@/components/guides/GuideFaq";
import { useI18n } from "@/lib/i18n";
import { useSiteConfig } from "@/components/providers/site-config-provider";
import { serviceMinFee } from "@/lib/services/labels";
import { getInstallationSteps } from "@/lib/services/installationSteps";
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
    q: "هل تُخصم رسوم المعاينة؟",
    a: "نعم، من قيمة التنفيذ — رسوم المعاينة تُخصم بالكامل من عرض السعر إذا قررت المتابعة معنا.",
  },
  {
    q: "المعاينة تأخذ قد ماذا؟",
    a: "مدة المعاينة تختلف حسب حجم المبنى وحالة البئر، وسيبلغك المهندس بالموعد والمدة المتوقعة عند تأكيد الحجز.",
  },
  {
    q: "ما المحافظات التي تغطّونها؟",
    a: "المحافظات المتاحة تظهر لك في خطوة الحجز، وإن لم تكن محافظتك موجودة يمكنك التواصل معنا مباشرة.",
  },
  {
    q: "كيف بدفع؟",
    a: "تحويل بنكي أو إنستاباي، وترفع صورة الإيصال على الموقع لنؤكّد الدفع ونحدد موعد المعاينة.",
  },
];

export function InstallationContent({
  costLinks,
}: {
  /** The price pages ("سعر أسانسير عمارة 6 أدوار"…), built on the server. */
  costLinks: { href: string; label: string }[];
}) {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const config = useSiteConfig();
  const minFee = serviceMinFee(config, "NEW_INSTALLATION");
  const steps = getInstallationSteps(L);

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
        <div className="container relative z-10 mx-auto px-3 sm:px-5 lg:px-8">
          <div className="mx-auto max-w-3xl space-y-4 text-center">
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
                "معاينة دقيقة قبل أي التزام — ليكون عرض السعر مبنيًا على واقع مبناك لا على التخمين.",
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

      <div className="container relative z-10 mx-auto -mt-10 space-y-16 px-3 sm:px-5 lg:px-8">
        {/* ── STEPS ──────────────────────────────────────── */}
        <section className="mx-auto max-w-6xl rounded-xl border border-border bg-card p-4 shadow-sm md:p-6">
          <div className="mb-6 text-center">
            <h2 className="text-xl font-bold md:text-2xl">{L("رحلة التركيب", "The installation journey")}</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {L("من المعاينة للتسليم في ٤ خطوات واضحة", "From survey to handover in 4 clear steps")}
            </p>
          </div>
          <ServiceSteps steps={steps} />
        </section>

        {/* ── INCLUDES + FEE ─────────────────────────────── */}
        <section className="mx-auto grid grid-cols-1 max-w-6xl gap-4 lg:grid-cols-5">
          <Card className="lg:col-span-3">
            <CardContent className="p-4 md:p-6">
              <h2 className="text-lg font-bold text-foreground">{L("المعاينة تشمل", "The survey covers")}</h2>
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
            <CardContent className="flex flex-1 flex-col p-4 md:p-6">
              <h2 className="text-lg font-bold text-foreground">{L("رسوم المعاينة", "Survey fee")}</h2>
              <p className="mt-3 text-3xl font-bold text-electric">
                {minFee != null
                  ? `${L("من", "From")} ${formatCurrency(minFee)}`
                  : L("السعر حسب المحافظة", "Price depends on the governorate")}
              </p>
              <p className="mt-2 text-sm text-muted-foreground">
                {L("مخصومة بالكامل من عرض السعر إذا قررت المتابعة معنا.", "Fully deducted from the quote if you go ahead with us.")}
              </p>
              <Button asChild variant="electric" className="mt-5">
                <Link href="/services/book?type=NEW_INSTALLATION">
                  {L("احجز المعاينة الآن", "Book the survey now")}
                  <ArrowRight className="size-4 rtl:rotate-180" />
                </Link>
              </Button>
              <Link
                href="/elevator-price-calculator"
                className="mt-3 text-center text-sm font-medium text-primary hover:underline"
              >
                {L("هل تريد أن تعرف السعر التقريبي الأول؟ جرّب حاسبة سعر الأسانسير", "Want a ballpark first? Try the elevator price calculator")}
              </Link>
            </CardContent>
          </Card>
        </section>

        {/* ── Cost by building size: links to the price pages ── */}
        <section className="mx-auto max-w-6xl" aria-labelledby="install-cost-title">
          <h2 id="install-cost-title" className="text-xl font-bold text-foreground md:text-2xl">
            {L("تكلفة تركيب الأسانسير حسب عدد الأدوار", "Installation cost by number of floors")}
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {L(
              "اختر حالة المبنى وشاهد مدى سعر التوريد والتركيب محسوبًا من أسعارنا الحالية.",
              "Pick your building and see the supply-and-install price range from our current rates.",
            )}
          </p>
          <ul className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
            {[
              { href: "/elevator-price-calculator", label: L("حاسبة تكلفة التركيب", "Installation cost calculator") },
              ...costLinks,
            ].map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  className="flex h-full items-center rounded-lg border border-border bg-card px-3 py-2.5 text-sm font-medium text-foreground transition-colors hover:border-electric/50 hover:text-electric"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </section>

        {/* ── FAQ ────────────────────────────────────────── */}
        <section className="mx-auto max-w-6xl">
          <GuideFaq faq={FAQ} />
        </section>
      </div>
    </div>
  );
}
