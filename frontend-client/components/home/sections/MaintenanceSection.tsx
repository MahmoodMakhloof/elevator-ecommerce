"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight, BookOpen, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Section } from "@/components/ui/section";
import { SectionHeader } from "@/components/ui/section-header";
import { EmergencyCallout } from "@/components/services/EmergencyCallout";
import { useI18n } from "@/lib/i18n";
import { media, type MediaId } from "@/lib/media";
import { useSiteConfig } from "@/components/providers/site-config-provider";
import { serviceMinFee } from "@/lib/services/labels";
import type { ServiceType } from "@/lib/services/types";
import { formatCurrency } from "@/lib/utils";

interface Choice {
  type: ServiceType;
  /** The photo that says what it is (lib/media). */
  photo: MediaId;
  title: string;
  /** Who this is for, in a few words: the picture says the rest. */
  when: string;
  points: string[];
  cta: string;
  href: string;
  /** Secondary link under the card. */
  more: { label: string; href: string };
}

/**
 * One side of the maintenance choice: a photo that says what it is, the
 * situation it answers, two short facts, and the starting inspection fee
 * beside the booking link. Falls back to "السعر حسب المحافظة" when the type
 * has no governorate coverage yet (`serviceMinFee` is null).
 */
function ChoiceCard({ choice }: { choice: Choice }) {
  const { locale } = useI18n();
  const config = useSiteConfig();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const minFee = serviceMinFee(config, choice.type);
  const photo = media(choice.photo, locale);

  return (
    <Card className="flex h-full flex-col overflow-hidden">
      <div className="relative aspect-[21/9] bg-navy md:aspect-[16/9]">
        <Image src={photo.src} alt={photo.alt} fill sizes="(min-width: 1280px) 600px, (min-width: 768px) 50vw, 92vw" className="object-cover" />
      </div>

      <div className="flex flex-1 flex-col p-5 md:p-6">
        <h3 className="text-h3 text-foreground">{choice.title}</h3>
        <p className="mt-1 text-small text-muted-foreground">{choice.when}</p>

        <ul className="mt-4 flex flex-1 flex-col gap-2">
          {choice.points.map((point) => (
            <li key={point} className="flex items-start gap-2 text-small text-foreground">
              <Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
              {point}
            </li>
          ))}
        </ul>

        <div className="mt-5 flex items-center justify-between gap-4 border-t border-border pt-5">
          {minFee != null ? (
            <p className="flex flex-col">
              <span className="text-caption text-muted-foreground">{L("المعاينة من", "Inspection from")}</span>
              <span className="text-h3 tabular-nums text-foreground">{formatCurrency(minFee)}</span>
            </p>
          ) : (
            <p className="text-small font-medium text-muted-foreground">
              {L("السعر حسب المحافظة", "Price depends on the governorate")}
            </p>
          )}
          <Button asChild size="touch" className="shrink-0">
            <Link href={choice.href}>
              {choice.cta}
              <ArrowRight className="size-4 rtl:rotate-180" aria-hidden />
            </Link>
          </Button>
        </div>
        <Link
          href={choice.more.href}
          className="mt-3 inline-flex min-h-11 items-center self-start text-small font-medium text-primary underline-offset-4 hover:underline"
        >
          {choice.more.label}
        </Link>
      </div>
    </Card>
  );
}

/**
 * Maintenance (spec §4.6): the two real choices side by side — fix a
 * breakdown now, or a monthly contract so it does not break — then the
 * emergency line and the fault guides.
 */
export function MaintenanceSection() {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  const choices: Choice[] = [
    {
      type: "REPAIR",
      photo: "maint-technician",
      title: L("إصلاح عطل الآن", "Fix a breakdown now"),
      when: L("واقف، بيصدر صوت أو بيرعش", "Stopped, noisy or shaking"),
      points: [
        L("مهندس يحدد العطل", "An engineer finds the fault"),
        L("التكلفة قبل الإصلاح", "The cost before the fix"),
      ],
      cta: L("اطلب فني", "Request a technician"),
      href: "/services/book?type=REPAIR",
      more: { label: L("تحديث أسانسير قديم؟", "Modernising an old lift?"), href: "/services/book?type=MODERNIZATION" },
    },
    {
      type: "MAINTENANCE_CONTRACT",
      photo: "maint-machine-room",
      title: L("عقد صيانة شهري", "Monthly maintenance contract"),
      when: L("عشان ميعطلش فجأة", "So it never stops by surprise"),
      points: [
        L("زيارة كل شهر", "A visit every month"),
        L("أمان أعلى وأعطال أقل", "Safer, with fewer breakdowns"),
      ],
      cta: L("اطلب عقد صيانة", "Request a contract"),
      href: "/services/book?type=MAINTENANCE_CONTRACT",
      more: { label: L("تفاصيل عقود الصيانة", "Contract details"), href: "/services/maintenance" },
    },
  ];

  return (
    <Section tone="surface" aria-labelledby="maintenance-title">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <SectionHeader
          title={<span id="maintenance-title">{L("الصيانة: عطل دلوقتي ولا عقد شهري؟", "Maintenance: fix it now, or a monthly contract?")}</span>}
          description={L(
            "مهندس بيعاين وبتعرف التكلفة قبل أي تنفيذ.",
            "An engineer inspects and you know the cost before any work.",
          )}
        />
        <Button asChild variant="ghost" size="touch" className="self-start md:self-auto">
          <Link href="/guides">
            <BookOpen className="size-4" aria-hidden />
            {L("دليل الأعطال الشائعة", "Common fault guides")}
          </Link>
        </Button>
      </div>

      <div className="mt-8 grid gap-5 md:grid-cols-2">
        {choices.map((choice) => (
          <ChoiceCard key={choice.type} choice={choice} />
        ))}
      </div>

      <EmergencyCallout className="mt-5 md:mt-6" />
    </Section>
  );
}
