"use client";

import type { ComponentType, SVGProps } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BadgePercent,
  FileSignature,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  BookSurveyArt,
  HandoverArt,
  QuoteArt,
  SiteSurveyArt,
} from "@/components/home/illustrations/ServiceIllustrations";
import { useI18n } from "@/lib/i18n";
import { useSiteConfig } from "@/components/providers/site-config-provider";
import { serviceMinFee } from "@/lib/services/labels";
import { formatCurrency, toArabicDigits } from "@/lib/utils";

interface Step {
  art: ComponentType<SVGProps<SVGSVGElement>>;
  title: string;
  hint: string;
}

/**
 * New-installation pitch built to be understood from the pictures alone: the
 * four-step journey as illustrated stations on one track, three short
 * guarantees, and the survey fee next to the booking button.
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

  const steps: Step[] = [
    {
      art: BookSurveyArt,
      title: L("احجز المعاينة", "Book a survey"),
      hint: L("أونلاين في دقيقة", "Online in a minute"),
    },
    {
      art: SiteSurveyArt,
      title: L("مهندس يقيس البئر", "An engineer measures"),
      hint: L("زيارة في موقعك", "A visit to your site"),
    },
    {
      art: QuoteArt,
      title: L("تقرير وعرض سعر", "Report and quote"),
      hint: L("واضح قبل أي تنفيذ", "Clear before any work"),
    },
    {
      art: HandoverArt,
      title: L("تركيب وتسليم", "Install and hand over"),
      hint: L("تشغيل بضمان مكتوب", "Running, under warranty"),
    },
  ];

  const promises = [
    {
      icon: BadgePercent,
      text: L(
        "رسوم المعاينة بتتخصم من التنفيذ",
        "Survey fee comes off the job",
      ),
    },
    {
      icon: FileSignature,
      text: L("سعر ثابت في عقد", "A fixed price in a contract"),
    },
    { icon: ShieldCheck, text: L("ضمان مكتوب", "Written warranty") },
  ];

  return (
    <section
      aria-labelledby="installation-title"
      className="border-y border-border bg-surface py-16 md:py-24"
    >
      <div className="container mx-auto px-4 sm:px-6 lg:px-8">
        <div className="mx-auto mb-12 max-w-2xl text-center">
          <h2
            id="installation-title"
            className="text-balance text-3xl font-bold leading-tight tracking-tight text-foreground md:text-4xl"
          >
            {L("أسانسير جديد في ٤ خطوات", "A new elevator in 4 steps")}
          </h2>
          <p className="mt-3 text-base leading-relaxed text-muted-foreground">
            {L(
              "من أول معاينة لحد ما تركب أول رحلة.",
              "From the first survey to your first ride.",
            )}
          </p>
        </div>

        {/* The track: one line through every station, numbered because it is a sequence. */}
        <ol className="relative grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-4 md:gap-x-6">
          <span
            aria-hidden
            className="pointer-events-none absolute inset-x-[12.5%] top-4 hidden h-px bg-gradient-to-r from-electric/0 via-electric/50 to-electric/0 md:block"
          />
          {steps.map(({ art: Art, title, hint }, i) => (
            <li
              key={title}
              className="relative flex flex-col items-center text-center"
            >
              <span className="relative z-10 mb-4 grid size-8 place-items-center rounded-full bg-electric text-sm font-bold text-electric-foreground ring-4 ring-surface">
                {num(i + 1)}
              </span>
              <div className="w-full rounded-2xl border border-border bg-card px-3 pb-2 pt-4 shadow-xs">
                <Art className="mx-auto max-w-[13.5rem]" />
              </div>
              <h3 className="mt-4 text-base font-bold text-foreground md:text-lg">
                {title}
              </h3>
              <p className="mt-1 text-sm text-muted-foreground">{hint}</p>
            </li>
          ))}
        </ol>

        <ul className="mx-auto mt-12 flex max-w-3xl flex-wrap items-center justify-center gap-x-8 gap-y-3">
          {promises.map(({ icon: Icon, text }) => (
            <li
              key={text}
              className="flex items-center gap-2 text-sm font-semibold text-foreground"
            >
              <Icon className="size-5 text-success" aria-hidden />
              {text}
            </li>
          ))}
        </ul>

        <div className="mt-10 flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
          <Button
            size="lg"
            variant="electric"
            asChild
            className="w-full sm:w-auto"
          >
            <Link href="/services/book?type=NEW_INSTALLATION">
              {L("احجز معاينة", "Book a survey")}
              {minFee != null ? (
                <span className="rounded-md bg-electric-foreground/15 px-2 py-0.5 text-xs font-semibold tabular-nums">
                  {L("من", "from")} {formatCurrency(minFee)}
                </span>
              ) : null}
              <ArrowRight className="size-4 rtl:rotate-180" aria-hidden />
            </Link>
          </Button>
          <Button
            size="lg"
            variant="ghost"
            asChild
            className="w-full sm:w-auto"
          >
            <Link href="/services/installation">
              {L("تفاصيل الخدمة", "Service details")}
            </Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
