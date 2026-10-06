"use client";

import Link from "next/link";
import {
  BookOpen,
  ArrowRight,
  CalendarCheck,
  Search,
  FileCheck2,
  Wrench,
  Stethoscope,
  ClipboardList,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { PageHero } from "@/components/ui/page-hero";
import { Section } from "@/components/ui/section";
import { SectionHeader } from "@/components/ui/section-header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ServiceSteps, type ServiceStep } from "@/components/services/ServiceSteps";
import { EmergencyCallout } from "@/components/services/EmergencyCallout";
import { GuideFaq } from "@/components/guides/GuideFaq";
import { useI18n } from "@/lib/i18n";
import { media } from "@/lib/media";
import { useSiteConfig } from "@/components/providers/site-config-provider";
import { SERVICE_TYPE_META, serviceMinFee } from "@/lib/services/labels";
import type { ServiceType } from "@/lib/services/types";
import { formatCurrency } from "@/lib/utils";
import { ServiceHeroActions, ServiceStickyActions } from "../ServiceCtas";

const SERVICE_TYPES: ServiceType[] = ["REPAIR", "MAINTENANCE_CONTRACT", "MODERNIZATION"];

const FAQ = [
  {
    q: "عقد الصيانة الدورية بيشمل إيه؟",
    a: "زيارات شهرية منتظمة لفحص وتشحيم الأجزاء الميكانيكية، اختبار أنظمة الأمان، وتقرير حالة بعد كل زيارة — بهدف تقليل الأعطال المفاجئة.",
  },
  {
    q: "إزاي أطلب صيانة أو إصلاح عطل؟",
    a: "تحجز معاينة من الموقع، مهندس يعاين الأسانسير ويحدد العطل، وبعدها تستلم عرض سعر للإصلاح قبل أي التزام.",
  },
  {
    q: "الأسانسير لسه في الضمان، هل محتاج عقد صيانة؟",
    a: "الضمان بيغطي عيوب التصنيع والتركيب، لكن الصيانة الدورية هي اللي بتحافظ على الأداء وتقلل الأعطال الناتجة عن الاستخدام اليومي.",
  },
  {
    q: "بتغطوا أنهي محافظات؟",
    a: "المحافظات المتاحة بتظهر لك في خطوة الحجز، ولو محافظتك مش موجودة تقدر تكلمنا مباشرة.",
  },
];

interface Benefit {
  icon: LucideIcon;
  title: string;
  body: string;
}

export function MaintenanceContent() {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const config = useSiteConfig();

  const cta = {
    bookHref: "/services/book",
    bookLabel: L("احجز معاينة", "Book inspection"),
    waMessage: L(
      "السلام عليكم، عايز أستفسر عن صيانة الأسانسير.",
      "Hello, I'd like to ask about elevator maintenance."
    ),
  };

  // Every line restates something this page already said (hero, FAQ). The emergency
  // line is the EmergencyCallout right under these cards.
  const benefits: Benefit[] = [
    {
      icon: Stethoscope,
      title: L("مهندس يعاين الأول", "An engineer inspects first"),
      body: L(
        "مهندس يعاين الأسانسير ويحدد العطل قبل أي تكلفة إصلاح.",
        "An engineer inspects the lift and pins down the fault before any repair cost."
      ),
    },
    {
      icon: FileCheck2,
      title: L("عرض سعر قبل أي التزام", "A quote before any commitment"),
      body: L(
        "بتستلم عرض سعر الإصلاح وتقرر بعدها.",
        "You receive the repair quote and decide after that."
      ),
    },
    {
      icon: ClipboardList,
      title: L("زيارات دورية بتقرير", "Regular visits with a report"),
      body: L(
        "عقد الصيانة: زيارات شهرية منتظمة وتقرير حالة بعد كل زيارة.",
        "Maintenance contract: regular monthly visits and a status report after each one."
      ),
    },
  ];

  const steps: ServiceStep[] = [
    {
      icon: CalendarCheck,
      title: L("احجز المعاينة وادفع رسومها", "Book the inspection and pay its fee"),
      body: L(
        "تحدد نوع الخدمة وتدفع رسوم المعاينة أونلاين.",
        "Choose the service type and pay the inspection fee online."
      ),
    },
    {
      icon: Search,
      title: L("مهندس يعاين ويحدد العطل", "An engineer inspects and diagnoses"),
      body: L(
        "زيارة للأسانسير لتحديد العطل أو احتياجات الصيانة.",
        "A visit to the lift to find the fault or what it needs."
      ),
    },
    {
      icon: FileCheck2,
      title: L("عرض سعر قبل أي التزام", "A quote before any commitment"),
      body: L(
        "بتستلم عرض السعر وتقرر تكمل ولا لأ.",
        "You receive the quote and decide whether to go ahead."
      ),
    },
    {
      icon: Wrench,
      title: L("التنفيذ", "The work"),
      body: L(
        "بعد موافقتك على العرض بنبدأ الإصلاح أو التحديث أو عقد الصيانة.",
        "Once you accept the quote, the repair, modernization or contract begins."
      ),
    },
  ];

  return (
    <>
      <PageHero
        variant="photo"
        size="medium"
        image={media("maint-technician", locale)}
        imageSizes="(min-width: 768px) 100vw, 360px"
        eyebrow={L("الصيانة والإصلاح", "Maintenance & repair")}
        title={L("صيانة وإصلاح الأسانسيرات", "Elevator maintenance and repair")}
        description={L(
          "من إصلاح عطل مفاجئ لعقد صيانة دورية أو تحديث أسانسير قديم — مهندس يعاين الأول، وبعدين عرض السعر.",
          "From a sudden breakdown to a periodic maintenance contract or modernizing an older lift — an engineer surveys first, then you get a quote."
        )}
        actions={<ServiceHeroActions {...cta} />}
      />

      {/* ── BENEFITS + EMERGENCY ───────────────────────────── */}
      <Section>
        <SectionHeader title={L("ليه تصين مع مونترا؟", "Why maintain with Montra?")} />
        <ul className="mt-8 grid gap-4 md:grid-cols-3">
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
        <EmergencyCallout className="mt-6" />
      </Section>

      {/* ── STEPS ──────────────────────────────────────────── */}
      <Section tone="surface">
        <SectionHeader
          title={L("إزاي بنشتغل", "How it works")}
          description={L("من الحجز للتنفيذ في ٤ خطوات واضحة", "From booking to the work in 4 clear steps")}
        />
        <ServiceSteps steps={steps} className="mt-8 sm:grid-cols-1 md:grid-cols-2 lg:grid-cols-4" />
      </Section>

      {/* ── SERVICE TYPES + STARTS-FROM FEES ───────────────── */}
      <Section>
        <SectionHeader
          title={L("اختار الخدمة", "Choose the service")}
          description={L(
            "رسوم المعاينة بتختلف حسب المحافظة، وبتعرف الرسوم النهائية في خطوة الحجز.",
            "The inspection fee depends on the governorate; you see the final fee when you book."
          )}
        />
        <ul className="mt-8 grid gap-4 md:grid-cols-3">
          {SERVICE_TYPES.map((type) => {
            const meta = SERVICE_TYPE_META[type];
            const Icon = meta.icon;
            const minFee = serviceMinFee(config, type);
            return (
              <li key={type}>
                <Card className="flex h-full flex-col p-5 md:p-6">
                  <span className="flex size-11 items-center justify-center rounded bg-accent text-primary">
                    <Icon className="size-5" aria-hidden />
                  </span>
                  <h3 className="mt-4 text-h3 text-foreground">{L(meta.ar, meta.en)}</h3>
                  <p className="mt-2 flex-1 text-small text-muted-foreground">{L(meta.descAr, meta.descEn)}</p>
                  <p className="mt-4 text-body font-semibold text-primary">
                    {minFee != null
                      ? L(`المعاينة من ${formatCurrency(minFee)}`, `Inspection from ${formatCurrency(minFee)}`)
                      : L("السعر حسب المحافظة", "Price depends on the governorate")}
                  </p>
                  <Button asChild variant="outline" size="lg" className="mt-4 w-full">
                    <Link href={`/services/book?type=${type}`}>
                      {L("احجز معاينة", "Book inspection")}
                      <ArrowRight className="rtl:rotate-180" aria-hidden />
                    </Link>
                  </Button>
                </Card>
              </li>
            );
          })}
        </ul>
      </Section>

      {/* ── GUIDES ─────────────────────────────────────────── */}
      <Section tone="surface">
        <Card className="flex flex-col gap-5 p-5 md:flex-row md:items-center md:justify-between md:p-6">
          <div className="flex items-start gap-4">
            <span className="flex size-11 shrink-0 items-center justify-center rounded bg-accent text-primary">
              <BookOpen className="size-5" aria-hidden />
            </span>
            <div>
              <h2 className="text-h3 text-foreground">
                {L("عايز تشخّص العطل بنفسك الأول؟", "Want to diagnose the fault yourself first?")}
              </h2>
              <p className="mt-1 max-w-xl text-small text-muted-foreground">
                {L(
                  "دليل صيانة المصاعد فيه تشخيص وإصلاح خطوة بخطوة لكل الأعطال الشائعة.",
                  "The maintenance guide walks through step-by-step diagnosis and repair for every common fault."
                )}
              </p>
            </div>
          </div>
          <Button asChild variant="outline" size="lg" className="shrink-0">
            <Link href="/guides">
              {L("دليل الصيانة", "Maintenance guides")}
              <ArrowRight className="rtl:rotate-180" aria-hidden />
            </Link>
          </Button>
        </Card>
      </Section>

      {/* ── FAQ ────────────────────────────────────────────── */}
      <Section>
        <div className="mx-auto max-w-3xl">
          <GuideFaq faq={FAQ} />
        </div>
      </Section>

      <ServiceStickyActions {...cta} />
    </>
  );
}
