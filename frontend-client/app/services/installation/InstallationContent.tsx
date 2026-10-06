"use client";

import Link from "next/link";
import { CheckCircle2, ArrowRight, ClipboardCheck, BadgePercent, FileCheck2, ShieldCheck } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { PageHero } from "@/components/ui/page-hero";
import { Section } from "@/components/ui/section";
import { SectionHeader } from "@/components/ui/section-header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ServiceSteps } from "@/components/services/ServiceSteps";
import { GuideFaq } from "@/components/guides/GuideFaq";
import { useI18n } from "@/lib/i18n";
import { media } from "@/lib/media";
import { useSiteConfig } from "@/components/providers/site-config-provider";
import { serviceMinFee } from "@/lib/services/labels";
import { getInstallationSteps } from "@/lib/services/installationSteps";
import { formatCurrency } from "@/lib/utils";
import { ServiceHeroActions, ServiceStickyActions } from "../ServiceCtas";

const BOOK_HREF = "/services/book?type=NEW_INSTALLATION";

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
    a: "مدة المعاينة بتختلف حسب حجم المبنى وحالة البئر، والمهندس هيبلغك بالميعاد والمدة المتوقعة لما نأكد الحجز.",
  },
  {
    q: "بتغطوا أنهي محافظات؟",
    a: "المحافظات المتاحة بتظهر لك في خطوة الحجز، ولو محافظتك مش موجودة تقدر تكلمنا مباشرة.",
  },
  {
    q: "إزاي بدفع؟",
    a: "تحويل بنكي أو إنستاباي، وترفع صورة الإيصال على الموقع عشان نأكّد الدفع ونحدد ميعاد المعاينة.",
  },
];

interface Benefit {
  icon: LucideIcon;
  title: string;
  body: string;
}

export function InstallationContent() {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const config = useSiteConfig();
  const minFee = serviceMinFee(config, "NEW_INSTALLATION");
  const steps = getInstallationSteps(L);

  const includes = locale === "ar" ? INCLUDES_AR : INCLUDES_EN;

  const cta = {
    bookHref: BOOK_HREF,
    bookLabel: L("احجز المعاينة", "Book the survey"),
    waMessage: L(
      "السلام عليكم، عايز أستفسر عن تركيب أسانسير جديد.",
      "Hello, I'd like to ask about a new elevator installation."
    ),
  };

  // Every line restates something this page already promised (hero, steps, fee card).
  const benefits: Benefit[] = [
    {
      icon: ClipboardCheck,
      title: L("معاينة قبل أي التزام", "A survey before any commitment"),
      body: L(
        "مهندس يزور موقعك ويقيس البئر قبل ما تلتزم بأي تنفيذ.",
        "An engineer visits and measures the shaft before you commit to any work."
      ),
    },
    {
      icon: FileCheck2,
      title: L("عرض سعر مبني على مبناك", "A quote built on your building"),
      body: L(
        "تقرير فني وعرض سعر أونلاين على واقع موقعك، مش تخمين.",
        "A technical report and an online quote based on your site, not a guess."
      ),
    },
    {
      icon: BadgePercent,
      title: L("رسوم المعاينة مخصومة", "Survey fee deducted"),
      body: L(
        "بتتخصم بالكامل من عرض السعر لو قررت تكمل معانا.",
        "Fully deducted from the quote if you go ahead with us."
      ),
    },
    {
      icon: ShieldCheck,
      title: L("تسليم بضمان مكتوب", "Handover with a written warranty"),
      body: L(
        "من التوريد لحد التشغيل والتسليم، بضمان مكتوب.",
        "From supply through to commissioning and handover, under a written warranty."
      ),
    },
  ];

  return (
    <>
      <PageHero
        variant="photo"
        size="medium"
        image={media("install-site", locale)}
        imageSizes="(min-width: 768px) 100vw, 360px"
        eyebrow={L("تركيب أسانسير جديد", "New elevator installation")}
        title={L("تركيب أسانسير جديد بمعاينة هندسية أولاً", "New elevator installation, starting with an engineering survey")}
        description={L(
          "معاينة دقيقة قبل أي التزام — عشان عرض السعر يبقى مبني على واقع مبناك مش تخمين.",
          "A precise survey before any commitment — so the quote is built on your building, not a guess."
        )}
        actions={<ServiceHeroActions {...cta} />}
      />

      {/* ── BENEFITS ───────────────────────────────────────── */}
      <Section>
        <SectionHeader title={L("ليه تبدأ بالمعاينة؟", "Why start with a survey?")} />
        <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {benefits.map(({ icon: Icon, title, body }) => (
            <li key={title}>
              <Card className="h-full p-5 md:p-6">
                <span className="flex size-11 items-center justify-center rounded bg-accent text-primary">
                  <Icon className="size-5" aria-hidden />
                </span>
                <h3 className="mt-4 text-h3 text-foreground">{title}</h3>
                <p className="mt-2 text-small text-muted-foreground">{body}</p>
              </Card>
            </li>
          ))}
        </ul>
      </Section>

      {/* ── STEPS ──────────────────────────────────────────── */}
      <Section tone="surface">
        <SectionHeader
          title={L("رحلة التركيب", "The installation journey")}
          description={L("من المعاينة للتسليم في ٤ خطوات واضحة", "From survey to handover in 4 clear steps")}
        />
        <ServiceSteps steps={steps} className="mt-8 sm:grid-cols-1 md:grid-cols-2 lg:grid-cols-4" />
      </Section>

      {/* ── SURVEY + STARTS-FROM FEE ───────────────────────── */}
      <Section>
        <div className="grid gap-4 lg:grid-cols-5 lg:gap-6">
          <Card className="p-5 md:p-6 lg:col-span-3">
            <h2 className="text-h3 text-foreground">{L("المعاينة بتشمل", "The survey covers")}</h2>
            <ul className="mt-4 space-y-3">
              {includes.map((item) => (
                <li key={item} className="flex items-start gap-2.5 text-body text-muted-foreground">
                  <CheckCircle2 className="mt-1 size-4 shrink-0 text-success" aria-hidden />
                  {item}
                </li>
              ))}
            </ul>
          </Card>

          <Card className="flex flex-col p-5 md:p-6 lg:col-span-2">
            <h2 className="text-h3 text-foreground">{L("رسوم المعاينة", "Survey fee")}</h2>
            <p className="mt-3 text-h2 text-primary">
              {minFee != null
                ? `${L("من", "From")} ${formatCurrency(minFee)}`
                : L("السعر حسب المحافظة", "Price depends on the governorate")}
            </p>
            <p className="mt-2 text-small text-muted-foreground">
              {L("مخصومة بالكامل من عرض السعر لو قررت تكمل معانا.", "Fully deducted from the quote if you go ahead with us.")}
            </p>
            <div className="mt-auto flex flex-col gap-2 pt-5">
              <Button asChild size="lg">
                <Link href={BOOK_HREF}>
                  {L("احجز المعاينة الآن", "Book the survey now")}
                  <ArrowRight className="rtl:rotate-180" aria-hidden />
                </Link>
              </Button>
              <Button asChild variant="link" className="h-auto min-h-11 whitespace-normal text-center">
                <Link href="/elevator-price-calculator">
                  {L("عايز تعرف السعر التقريبي الأول؟ جرّب حاسبة سعر الأسانسير", "Want a ballpark first? Try the elevator price calculator")}
                </Link>
              </Button>
            </div>
          </Card>
        </div>
      </Section>

      {/* ── FAQ ────────────────────────────────────────────── */}
      <Section tone="surface">
        <div className="mx-auto max-w-3xl">
          <GuideFaq faq={FAQ} />
        </div>
      </Section>

      <ServiceStickyActions {...cta} />
    </>
  );
}
