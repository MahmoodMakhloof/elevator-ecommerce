"use client";

import Link from "next/link";
import { Package, Building2, Wrench, Boxes, Calculator, FileText, ArrowRight } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { PageHero } from "@/components/ui/page-hero";
import { Section } from "@/components/ui/section";
import { SectionHeader } from "@/components/ui/section-header";
import { Card } from "@/components/ui/card";
import { useI18n } from "@/lib/i18n";
import { PRIMARY_CTA, pick } from "@/lib/navigation/site-nav";
import { ServiceHeroActions, ServiceStickyActions } from "./ServiceCtas";

interface Intent {
  icon: LucideIcon;
  titleAr: string;
  titleEn: string;
  descAr: string;
  descEn: string;
  ctaAr: string;
  ctaEn: string;
  href: string;
}

/** The three core services first, then the tools that lead into them. */
const INTENTS: Intent[] = [
  {
    icon: Building2,
    titleAr: "تركيب أسانسير جديد",
    titleEn: "New elevator installation",
    descAr: "معاينة هندسية، تصميم، توريد وتركيب حتى التشغيل والتسليم بضمان.",
    descEn: "Engineering survey, design, supply and installation through to handover, under warranty.",
    ctaAr: "اعرف أكتر",
    ctaEn: "Learn more",
    href: "/services/installation",
  },
  {
    icon: Wrench,
    titleAr: "الصيانة والإصلاح",
    titleEn: "Maintenance & repair",
    descAr: "إصلاح أعطال، عقود صيانة دورية، وتحديث الأسانسيرات القديمة.",
    descEn: "Breakdown repair, periodic maintenance contracts, and modernization of older lifts.",
    ctaAr: "اعرف أكتر",
    ctaEn: "Learn more",
    href: "/services/maintenance",
  },
  {
    icon: Package,
    titleAr: "توريد قطع الغيار",
    titleEn: "Spare parts supply",
    descAr: "قطع غيار أصلية وبديلة لكل الماركات، من مصادر بتعتمدها مونترا وبأسعار واضحة.",
    descEn: "Genuine and compatible parts for every brand, from sources Montra approves, at clear prices.",
    ctaAr: "تصفّح القطع",
    ctaEn: "Browse parts",
    href: "/items",
  },
  {
    icon: Calculator,
    titleAr: "حاسبة سعر الأسانسير",
    titleEn: "Elevator price calculator",
    descAr: "اعرف التكلفة التقريبية في دقيقة قبل ما تحجز المعاينة.",
    descEn: "Get a ballpark cost in a minute before you book the survey.",
    ctaAr: "احسب السعر",
    ctaEn: "Estimate the price",
    href: "/elevator-price-calculator",
  },
  {
    icon: Boxes,
    titleAr: "استوديو الكبائن",
    titleEn: "Cabin Studio",
    descAr: "اختار المقاسات والخامات وشوف السعر أونلاين، واحنا بندوّر على المصنع المناسب وننفّذ.",
    descEn: "Choose the size and finishes and see the price online — we find the right factory and get it built.",
    ctaAr: "صمّم كابينتك",
    ctaEn: "Design your cabin",
    href: "/studio",
  },
  {
    icon: FileText,
    titleAr: "عرض سعر لمشروع",
    titleEn: "Project quote",
    descAr: "ارفع قائمة المواد واستلم عرض سعر واحد لمشروعك.",
    descEn: "Upload your bill of materials and get one quote for your project.",
    ctaAr: "اطلب عرض سعر",
    ctaEn: "Request a quote",
    href: "/projects/new",
  },
];

export function ServicesContent() {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  const cta = {
    bookHref: PRIMARY_CTA.href,
    bookLabel: pick(PRIMARY_CTA.label, locale),
    waMessage: L(
      "السلام عليكم، عايز أستفسر عن خدمات مونترا.",
      "Hello, I'd like to ask about Montra's services."
    ),
  };

  return (
    <>
      <PageHero
        variant="navy"
        eyebrow={L("خدمات مونترا", "Montra services")}
        title={L(
          "توريد · تركيب · صيانة — كل اللي الأسانسير محتاجه في مكان واحد",
          "Supply · installation · maintenance — everything your elevator needs, in one place"
        )}
        description={L(
          "من قطعة غيار لأسانسير كامل بضمان، مونترا بترتّب لك التوريد والتركيب مع فريق معتمد وتتابع معاك من الأول للتسليم.",
          "From a single spare part to a complete elevator under warranty — Montra arranges supply and installation with a vetted team and follows through to handover."
        )}
        actions={<ServiceHeroActions {...cta} />}
      />

      <Section>
        <SectionHeader
          title={L("ابدأ من اللي محتاجه", "Start with what you need")}
          description={L(
            "اختار الخدمة، وإحنا نكمّل معاك لحد التسليم.",
            "Pick a service and we take it from there to handover."
          )}
        />
        <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {INTENTS.map((intent) => {
            const Icon = intent.icon;
            return (
              <li key={intent.href}>
                <Link
                  href={intent.href}
                  className="group block h-full rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                >
                  {/* Phones: icon beside the text so six tiles stay scannable; sm+: stacked tile. */}
                  <Card className="flex h-full gap-4 p-5 transition-shadow group-hover:shadow-md sm:flex-col sm:gap-0 md:p-6">
                    <span className="flex size-11 shrink-0 items-center justify-center rounded bg-accent text-primary">
                      <Icon className="size-5" aria-hidden />
                    </span>
                    <div className="flex flex-1 flex-col">
                      <h3 className="text-h3 text-foreground sm:mt-4">{L(intent.titleAr, intent.titleEn)}</h3>
                      <p className="mt-1.5 flex-1 text-small text-muted-foreground sm:mt-2">
                        {L(intent.descAr, intent.descEn)}
                      </p>
                      <span className="mt-1 inline-flex min-h-11 items-center gap-1.5 text-small font-semibold text-primary sm:mt-3">
                        {L(intent.ctaAr, intent.ctaEn)}
                        <ArrowRight className="size-4 rtl:rotate-180" aria-hidden />
                      </span>
                    </div>
                  </Card>
                </Link>
              </li>
            );
          })}
        </ul>
      </Section>

      <ServiceStickyActions {...cta} />
    </>
  );
}
