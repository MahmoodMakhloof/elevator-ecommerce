"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight, FileSpreadsheet, FileText, Truck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Section } from "@/components/ui/section";
import { SectionHeader } from "@/components/ui/section-header";
import { useI18n } from "@/lib/i18n";
import { media } from "@/lib/media";

/**
 * For contractors (spec §4.9): upload a bill of materials, get one quote
 * from Montra. Montra picks the supplier — the customer never sees one.
 * A site photo heads the card (lazy, fixed aspect box).
 */
export function ContractorsSection() {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  const photo = media("contractors-site", locale);

  const points = [
    { icon: FileSpreadsheet, text: L("ارفع قائمة المواد (BOM) أو اكتبها", "Upload or type your bill of materials") },
    { icon: FileText, text: L("عرض سعر واحد لكل البنود", "One quote for every line") },
    { icon: Truck, text: L("توريد وتوصيل للموقع", "Supply and delivery to site") },
  ];

  return (
    <Section tone="surface" aria-labelledby="contractors-title">
      <Card className="overflow-hidden">
        <div className="relative aspect-[16/9] bg-navy sm:aspect-[21/9] md:aspect-[24/7]">
          <Image src={photo.src} alt={photo.alt} fill sizes="(min-width: 1280px) 1216px, 92vw" className="object-cover" />
        </div>
        <div className="grid gap-6 p-5 md:grid-cols-5 md:items-center md:gap-10 md:p-10">
          <div className="md:col-span-3">
            <SectionHeader
              eyebrow={L("للشركات والمقاولين", "For companies and contractors")}
              title={<span id="contractors-title">{L("عندك مشروع؟ ابعت قائمة المواد", "Got a project? Send us your BOM")}</span>}
              description={L(
                "بدل ما تلف على أكتر من مكان، مونترا بتجمّع لك كل البنود في عرض سعر واحد وتتابع التوريد.",
                "Instead of chasing several vendors, Montra bundles every line into one quote and follows the delivery.",
              )}
            />
            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              <Button asChild size="touch" className="w-full sm:w-auto">
                <Link href="/projects/new">
                  {L("اطلب عرض سعر لمشروع", "Request a project quote")}
                  <ArrowRight className="size-4 rtl:rotate-180" aria-hidden />
                </Link>
              </Button>
              <Button asChild size="touch" variant="outline" className="w-full sm:w-auto">
                <Link href="/how-it-works">{L("إزاي بيشتغل مونترا", "How Montra works")}</Link>
              </Button>
            </div>
          </div>
          <ul className="flex flex-col gap-3 md:col-span-2">
            {points.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 rounded border border-border bg-surface p-3 text-small font-medium text-foreground">
                <span className="flex size-10 shrink-0 items-center justify-center rounded bg-accent text-primary" aria-hidden>
                  <Icon className="size-5" />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>
      </Card>
    </Section>
  );
}
