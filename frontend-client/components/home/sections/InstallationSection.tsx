"use client";

import type { ComponentType, SVGProps } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Calculator, ChevronLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Section } from "@/components/ui/section";
import { SectionHeader } from "@/components/ui/section-header";
import {
  BookSurveyArt,
  HandoverArt,
  SiteSurveyArt,
} from "@/components/home/illustrations/ServiceIllustrations";
import { useI18n } from "@/lib/i18n";
import { media } from "@/lib/media";
import { useSiteConfig } from "@/components/providers/site-config-provider";
import { serviceMinFee } from "@/lib/services/labels";
import { formatCurrency, toArabicDigits } from "@/lib/utils";

interface Step {
  art: ComponentType<SVGProps<SVGSVGElement>>;
  title: string;
  hint: string;
}

/**
 * New installation (spec §4.4): a building going up beside the promise, the
 * journey in three steps (small line-art per step), the calculator teaser,
 * and the booking link with the survey fee beside it. The photo is below the
 * fold, lazy, in a fixed aspect box.
 *
 * The full wording of each step lives in `lib/services/installationSteps.ts`
 * on the installation service page; the home page shows the short form.
 */
export function InstallationSection() {
  const { locale } = useI18n();
  const config = useSiteConfig();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const num = (n: number) => (locale === "ar" ? toArabicDigits(n) : String(n));
  const minFee = serviceMinFee(config, "NEW_INSTALLATION");
  const photo = media("install-site", locale);

  const steps: Step[] = [
    {
      art: BookSurveyArt,
      title: L("احجز المعاينة", "Book a survey"),
      hint: L("أونلاين في دقيقة", "Online in a minute"),
    },
    {
      art: SiteSurveyArt,
      title: L("مهندس يقيس ويقدّم عرض سعر", "An engineer measures and quotes"),
      hint: L("سعر ثابت قبل أي تنفيذ", "A fixed price before any work"),
    },
    {
      art: HandoverArt,
      title: L("تركيب وتسليم", "Install and hand over"),
      hint: L("تشغيل بضمان مكتوب", "Running, under a written warranty"),
    },
  ];

  return (
    <Section aria-labelledby="installation-title">
      <div className="grid gap-6 md:grid-cols-2 md:items-center md:gap-10">
        <SectionHeader
          title={<span id="installation-title">{L("مصعد جديد في ٣ خطوات", "A new elevator in 3 steps")}</span>}
          description={L(
            "من أول معاينة لحد أول رحلة — ورسوم المعاينة بتتخصم من التنفيذ.",
            "From the first survey to the first ride — and the survey fee comes off the job.",
          )}
        />
        <div className="relative aspect-[16/9] overflow-hidden rounded-lg bg-navy md:aspect-[3/2]">
          <Image
            src={photo.src}
            alt={photo.alt}
            fill
            sizes="(min-width: 1280px) 600px, (min-width: 768px) 50vw, 92vw"
            className="object-cover"
          />
        </div>
      </div>

      <ol className="mt-8 grid gap-3 md:grid-cols-3 md:gap-5">
        {steps.map(({ art: Art, title, hint }, i) => (
          <li key={title}>
            <Card className="flex h-full items-center gap-4 p-4 md:flex-col md:items-stretch md:p-6">
              <div className="w-24 shrink-0 rounded bg-surface px-2 pt-2 md:w-full md:px-6 md:pt-4" aria-hidden>
                <Art className="mx-auto md:max-w-48" />
              </div>
              <div className="min-w-0">
                <p className="text-caption font-semibold text-primary">
                  {L("خطوة", "Step")} {num(i + 1)}
                </p>
                <h3 className="mt-1 text-body font-semibold text-foreground md:text-h3">{title}</h3>
                <p className="mt-1 text-small text-muted-foreground">{hint}</p>
              </div>
            </Card>
          </li>
        ))}
      </ol>

      <div className="mt-5 grid gap-5 md:mt-6 md:grid-cols-2 md:items-center">
        <Link
          href="/elevator-price-calculator"
          className="group block rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Card className="flex items-center gap-4 p-4 transition-[border-color,box-shadow] group-hover:border-primary/40 group-hover:shadow-md md:p-5">
            <span className="flex size-11 shrink-0 items-center justify-center rounded bg-accent text-primary" aria-hidden>
              <Calculator className="size-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-body font-semibold text-foreground">
                {L("حاسبة سعر المصعد", "Elevator price calculator")}
              </span>
              <span className="block text-small text-muted-foreground">
                {L("اعرف التكلفة التقريبية في دقيقة", "Get a ballpark cost in a minute")}
              </span>
            </span>
            <ChevronLeft className="size-5 shrink-0 text-muted-foreground ltr:rotate-180" aria-hidden />
          </Card>
        </Link>

        <div className="flex flex-col gap-3 sm:flex-row md:justify-end">
          <Button size="touch" asChild className="w-full sm:w-auto">
            <Link href="/services/book?type=NEW_INSTALLATION">
              {L("احجز معاينة", "Book a survey")}
              {minFee != null ? (
                <span className="rounded border border-primary-foreground/40 px-2 py-0.5 text-caption font-semibold tabular-nums">
                  {L("من", "from")} {formatCurrency(minFee)}
                </span>
              ) : null}
              <ArrowRight className="size-4 rtl:rotate-180" aria-hidden />
            </Link>
          </Button>
          <Button size="touch" variant="outline" asChild className="w-full sm:w-auto">
            <Link href="/services/installation">{L("تفاصيل الخدمة", "Service details")}</Link>
          </Button>
        </div>
      </div>
    </Section>
  );
}
