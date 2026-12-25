"use client";

import Link from "next/link";
import { Building2, CheckCircle2, ArrowRight } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ServiceSteps } from "@/components/services/ServiceSteps";
import { GuideFaq } from "@/components/guides/GuideFaq";
import { useI18n } from "@/lib/i18n";
import { getInstallationSteps } from "@/lib/services/installationSteps";
import { useManagedMarket } from "@/components/providers/site-config-provider";
import { offerRequestHref } from "@/lib/services/offer-request";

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

const FAQ_MANAGED_OVERRIDES: Record<number, string> = {
  0: "لا. مونترا سوق يجمعك بشركات تركيب موثّقة. ترسل طلبًا واحدًا، فتصلك عروض الشركات، وتختار مونترا لك الأنسب وتتابع معك المعاينة والسعر والتنفيذ والضمان.",
  1: "لا. الطلب مجاني. تذكر كل شركة رسوم معاينتها وسعرها في عرضها، وتتابع مونترا الدفع والتنفيذ معك.",
};

const FAQ = [
  {
    q: "هل تركّب مونترا المصعد بنفسها؟",
    a: "لا. مونترا سوق مفتوح يجمعك بشركات تركيب موثّقة. ترسل طلبًا واحدًا، فتصلك عروض الشركات، وتتفق مع الشركة التي تختارها مباشرة على المعاينة والسعر والتنفيذ والضمان.",
  },
  {
    q: "هل أدفع لمونترا أي رسوم؟",
    a: "لا. الطلب مجاني. تذكر كل شركة رسوم معاينتها وسعرها في عرضها، والدفع بينك وبين الشركة التي تختارها.",
  },
  {
    q: "كيف أختار بين العروض؟",
    a: "قارن السعر ومدة التنفيذ والضمان المكتوب في كل عرض، وراجع تقييمات العملاء السابقين والمسافة بينك وبين الشركة. ويمكنك سؤال أكثر من شركة قبل أن تقرر.",
  },
  {
    q: "كم تكلفة تركيب مصعد؟",
    a: "تختلف حسب عدد الأدوار والحمولة ونوع الأبواب والتشطيب. جرّب حاسبة سعر الأسانسير لتعرف مدى تقريبيًا، ثم اطلب عروض الشركات لتعرف السعر الفعلي لمبناك.",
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
  const managed = useManagedMarket();
  const steps = getInstallationSteps(L, managed);
  const faq = managed ? FAQ.map((f, i) => (FAQ_MANAGED_OVERRIDES[i] ? { ...f, a: FAQ_MANAGED_OVERRIDES[i] } : f)) : FAQ;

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
                {L("تركيب مصعد جديد", "New elevator installation")}
              </Badge>
            </div>
            <h1 className="text-3xl font-bold tracking-tight md:text-5xl">
              {L("تركيب أسانسير جديد بعروض من شركات موثّقة", "New elevator installation, with offers from verified companies")}
            </h1>
            <p className="mx-auto max-w-2xl text-lg leading-relaxed text-ink-foreground/75">
              {L(
                managed
                  ? "صف مبناك مرة واحدة، فتعاينه شركات التركيب وترسل عروضها. تختار مونترا لك الأنسب وتتابع التنفيذ معك."
                  : "صف مبناك مرة واحدة، فتعاينه شركات التركيب وترسل عروضها. قارن الأسعار والتقييمات، وتعامل مع الشركة التي تختارها مباشرة.",
                managed
                  ? "Describe your building once; installation companies inspect it and send their offers. Montra picks the best fit for you and follows the work with you."
                  : "Describe your building once; installation companies inspect it and send their offers. Compare prices and ratings, then deal with the company you choose directly."
              )}
            </p>
            <div className="flex justify-center pt-2">
              <Button asChild size="lg" variant="electric">
                <Link href={offerRequestHref("installation")}>
                  {L("اطلب عروض شركات التركيب", "Get offers from installers")}
                  <ArrowRight className="size-4 rtl:rotate-180" aria-hidden />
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
            <h2 className="text-xl font-bold md:text-2xl">{L("كيف تطلب تركيب مصعد على مونترا", "How elevator installation works on Montra")}</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {L("من طلب واحد إلى عروض تقارن بينها في 4 خطوات", "From one request to offers you compare, in 4 steps")}
            </p>
          </div>
          <ServiceSteps steps={steps} />
        </section>

        {/* ── INCLUDES + FEE ─────────────────────────────── */}
        <section className="mx-auto grid grid-cols-1 max-w-6xl gap-4 lg:grid-cols-5">
          <Card className="lg:col-span-3">
            <CardContent className="p-4 md:p-6">
              <h2 className="text-lg font-bold text-foreground">{L("ما تراجعه الشركة في المعاينة", "What the company checks on its visit")}</h2>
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
              <h2 className="text-lg font-bold text-foreground">{L("الأسعار ورسوم المعاينة", "Prices and inspection fees")}</h2>
              <p className="mt-3 text-sm leading-relaxed text-text-muted">
                {L(
                  managed
                    ? "تذكر كل شركة رسوم معاينتها وسعر التنفيذ في عرضها، وتتابع مونترا الدفع والتنفيذ معك. الطلب مجاني، ولا تدفع لمونترا أي رسوم خدمة."
                    : "تذكر كل شركة رسوم معاينتها وسعر التنفيذ في عرضها، والدفع بينك وبينها مباشرة. الطلب مجاني، ولا تدفع لمونترا أي رسوم.",
                  managed
                    ? "Each company states its inspection fee and price in its offer, and Montra follows the payment and the work with you. Asking is free, with no service fee."
                    : "Each company states its inspection fee and price in its offer, and you pay it directly. Asking is free, and you pay Montra nothing.",
                )}
              </p>
              <Button asChild variant="outline" className="mt-5">
                <Link href={offerRequestHref("installation")}>
                  {L("أرسل طلب التركيب", "Send the installation request")}
                  <ArrowRight className="size-4 rtl:rotate-180" aria-hidden />
                </Link>
              </Button>
              <Link
                href="/elevator-price-calculator"
                className="mt-3 text-center text-sm font-medium text-primary hover:underline"
              >
                {L("هل تريد أن تعرف السعر التقريبي أولًا؟ جرّب حاسبة سعر الأسانسير", "Want a ballpark first? Try the elevator price calculator")}
              </Link>
            </CardContent>
          </Card>
        </section>

        {/* ── Cost by building size: links to the price pages ── */}
        <section className="mx-auto max-w-6xl" aria-labelledby="install-cost-title">
          <h2 id="install-cost-title" className="text-xl font-bold text-foreground md:text-2xl">
            {L("تكلفة تركيب المصعد حسب عدد الأدوار", "Installation cost by number of floors")}
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {L(
              "اختر حالة المبنى وشاهد مدى تقريبيًا لسعر التوريد والتركيب من جدول الأسعار الذي تنشره مونترا.",
              "Pick your building and see a ballpark supply-and-install range from the price table Montra publishes.",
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
          <GuideFaq faq={faq} />
        </section>
      </div>
    </div>
  );
}
