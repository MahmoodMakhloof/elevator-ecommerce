"use client";

import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SectionHeader } from "@/components/ui/section-header";
import { CalculatorArt, ProjectQuoteArt } from "@/components/home/illustrations/CoreServiceArt";
import { useI18n } from "@/lib/i18n";

/**
 * "Know your elevator price": the two ways to a number, side by side. The
 * calculator gives an instant estimate; the free BOM tool (/projects/tool)
 * builds the bill of materials to export or turn into a tender. Both are strong calls to action that
 * would crowd the hero, so they get their own section right after the
 * categories.
 */
export function PriceToolsSection() {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  const tools = [
    {
      art: CalculatorArt,
      title: L("حاسبة الأسعار", "Price calculator"),
      lead: L("تقدير فوري في دقيقة", "An instant estimate in a minute"),
      points: [
        L("اختار نوع الأسانسير وعدد الأدوار", "Pick the elevator type and floors"),
        L("اختار التشطيب", "Choose the finish"),
        L("تشوف سعر تقريبي على طول", "See a ballpark price right away"),
      ],
      href: "/elevator-price-calculator",
      cta: L("احسب دلوقتي", "Calculate now"),
      variant: "electric" as const,
    },
    {
      // The free BOM tool (Montra no longer collects offers for projects): specs →
      // bill of materials → Excel, or «حوّلها لمناقصة» to get bids from companies.
      art: ProjectQuoteArt,
      title: L("أداة قائمة المواد", "Bill-of-materials tool"),
      lead: L("مجانية، ودون تسجيل دخول", "Free, no sign-in needed"),
      points: [
        L("أدخل مواصفات المبنى والمصعد", "Enter the building and elevator specs"),
        L("تتولّد قائمة المواد تلقائيًا، وعدّلها كما تريد", "The bill of materials is generated; edit it freely"),
        L("صدّرها إلى Excel أو حوّلها إلى مناقصة", "Export it to Excel or turn it into a tender"),
      ],
      href: "/projects/tool",
      cta: L("افتح الأداة", "Open the tool"),
      variant: "default" as const,
    },
  ];

  return (
    <section
      className="border-y border-border bg-surface py-9 md:py-14"
    >
      <div className="container mx-auto px-3 sm:px-5 lg:px-8">
        <SectionHeader
          align="center"
          eyebrow={L("الأسعار", "Prices")}
          eyebrowVariant="electric"
          title={L("اعرف سعر أسانسيرك", "Know your elevator price")}
          description={L(
            "تقدير فوري الآن، أو قائمة مواد كاملة لمشروعك تصدّرها أو تطرحها مناقصة.",
            "An instant estimate now, or a full bill of materials to export or put out to tender.",
          )}
          className="mx-auto mb-5 max-w-2xl md:mb-7"
        />

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-6">
          {tools.map((tool) => {
            const Art = tool.art;
            return (
              <Card key={tool.href} className="flex flex-col gap-3 p-4 sm:gap-4 sm:p-5">
                <div className="flex items-center gap-3 sm:items-start sm:gap-4">
                  <Art className="h-14 w-auto shrink-0 text-foreground sm:h-24" />
                  <div className="min-w-0">
                    <h3 className="text-lg font-bold tracking-tight text-foreground sm:text-2xl">
                      {tool.title}
                    </h3>
                    <p className="mt-0.5 text-sm text-muted-foreground sm:mt-1 sm:text-base">{tool.lead}</p>
                  </div>
                </div>
                {/* The steps are detail: on a phone the title, the promise and the button say enough. */}
                <ul className="hidden flex-col gap-2 sm:flex">
                  {tool.points.map((point) => (
                    <li key={point} className="flex items-center gap-2.5 text-sm text-foreground/85">
                      <span className="grid size-5 shrink-0 place-items-center rounded-full bg-electric/15 text-electric">
                        <Check className="size-3.5" aria-hidden />
                      </span>
                      {point}
                    </li>
                  ))}
                </ul>
                <Button size="lg" variant={tool.variant} asChild className="mt-auto w-full sm:w-fit">
                  <Link href={tool.href}>
                    {tool.cta}
                    <ArrowRight className="size-4 rtl:rotate-180" aria-hidden />
                  </Link>
                </Button>
              </Card>
            );
          })}
        </div>
      </div>
    </section>
  );
}
