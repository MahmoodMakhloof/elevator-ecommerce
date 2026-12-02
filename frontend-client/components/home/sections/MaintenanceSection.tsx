"use client";

import type { ComponentType, SVGProps } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmergencyCallout } from "@/components/services/EmergencyCallout";
import {
  ContractArt,
  ModernizeArt,
  RepairArt,
} from "@/components/home/illustrations/ServiceIllustrations";
import { useI18n } from "@/lib/i18n";
import { useSiteConfig } from "@/components/providers/site-config-provider";
import { serviceMinFee } from "@/lib/services/labels";
import type { ServiceType } from "@/lib/services/types";
import { formatCurrency } from "@/lib/utils";

interface Service {
  type: ServiceType;
  art: ComponentType<SVGProps<SVGSVGElement>>;
  title: string;
  /** Who this is for, in a few words: the picture says the rest. */
  when: string;
  points: string[];
}

/**
 * One service on the home board: a picture that says what it is, the
 * situation it answers, two short facts, and the starting inspection fee
 * beside the booking link. Falls back to "السعر حسب المحافظة" when the type
 * has no governorate coverage yet (`serviceMinFee` is null).
 */
function ServiceCard({ service }: { service: Service }) {
  const { locale } = useI18n();
  const config = useSiteConfig();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const minFee = serviceMinFee(config, service.type);
  const Art = service.art;

  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-card transition-[border-color,box-shadow] hover:border-electric/40 hover:shadow-md">
      {/* From md up the picture is a band on top; on a phone it is a small
          tile beside the title, so three cards do not fill three screens. */}
      <div className="hidden border-b border-border bg-background/60 px-8 pb-2 pt-6 md:block">
        <Art className="mx-auto max-w-[12rem] transition-transform duration-300 motion-safe:group-hover:-translate-y-1" />
      </div>

      <div className="flex flex-1 flex-col p-4 md:p-6">
        <div className="flex items-center gap-3">
          <div className="grid size-16 shrink-0 place-items-center rounded-xl border border-border bg-background/60 p-1.5 md:hidden">
            <Art className="size-full" />
          </div>
          <div className="min-w-0">
            <h3 className="text-lg font-bold text-foreground md:text-xl">{service.title}</h3>
            <p className="mt-0.5 text-sm text-muted-foreground md:mt-1">{service.when}</p>
          </div>
        </div>

        <ul className="mt-3 flex flex-1 flex-col gap-1.5 md:mt-4 md:gap-2">
          {service.points.map((point) => (
            <li
              key={point}
              className="flex items-start gap-2 text-sm text-foreground"
            >
              <Check
                className="mt-0.5 size-4 shrink-0 text-success"
                aria-hidden
              />
              {point}
            </li>
          ))}
        </ul>

        <div className="mt-4 flex items-center justify-between gap-4 border-t border-border pt-3 md:mt-6 md:pt-5">
          {minFee != null ? (
            <p className="flex flex-col">
              <span className="text-xs text-muted-foreground">
                {L("المعاينة من", "Inspection from")}
              </span>
              <span className="text-lg font-bold tabular-nums text-foreground">
                {formatCurrency(minFee)}
              </span>
            </p>
          ) : (
            <p className="text-sm font-medium text-muted-foreground">
              {L("السعر حسب المحافظة", "Price depends on the governorate")}
            </p>
          )}
          {/* The stretched link makes the whole card the booking target. */}
          <Button asChild variant="electric" size="sm" className="shrink-0">
            <Link
              href={`/services/book?type=${service.type}`}
              className="after:absolute after:inset-0 after:rounded-2xl after:content-['']"
            >
              {L("احجز", "Book")}
              <ArrowRight className="size-4 rtl:rotate-180" aria-hidden />
            </Link>
          </Button>
        </div>
      </div>
    </article>
  );
}

/**
 * Maintenance & repair pitch: the three non-installation service types as
 * illustrated cards, an emergency callout for urgent breakdowns, and a link
 * into the fault guides.
 */
export function MaintenanceSection() {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  const services: Service[] = [
    {
      type: "REPAIR",
      art: RepairArt,
      title: L("إصلاح عطل", "Breakdown repair"),
      when: L("متوقف، أو يصدر صوتًا أو يهتز", "Stopped, noisy or shaking"),
      points: [
        L("مهندس يحدد العطل", "An engineer finds the fault"),
        L("التكلفة قبل الإصلاح", "The cost before the fix"),
      ],
    },
    {
      type: "MAINTENANCE_CONTRACT",
      art: ContractArt,
      title: L("عقد صيانة دورية", "Maintenance contract"),
      when: L("لكي لا يتعطّل فجأة", "So it never stops by surprise"),
      points: [
        L("زيارة كل شهر", "A visit every month"),
        L("أمان أعلى وأعطال أقل", "Safer, with fewer breakdowns"),
      ],
    },
    {
      type: "MODERNIZATION",
      art: ModernizeArt,
      title: L("تحديث وتجديد", "Modernization"),
      when: L(
        "أسانسير قديم؟ جدّده بدلًا من استبداله",
        "Old lift? Renew it, don't replace it",
      ),
      points: [
        L("كنترول أو كابينة أو أبواب", "Controller, cabin or doors"),
        L("أوفر من تركيب جديد", "Costs less than a new one"),
      ],
    },
  ];

  return (
    <section
      aria-labelledby="maintenance-title"
      className="border-y border-border bg-surface py-9 md:py-14"
    >
      <div className="container mx-auto px-3 sm:px-5 lg:px-8">
        <div className="mb-6 flex flex-col gap-3 md:mb-7 md:flex-row md:items-end md:justify-between md:gap-4">
          <div className="max-w-2xl">
            <h2
              id="maintenance-title"
              className="text-2xl font-bold leading-tight tracking-tight text-foreground sm:text-3xl md:text-4xl"
            >
              {L("صيانة وإصلاح", "Maintenance and repair")}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground md:mt-3 md:text-base">
              {L(
                "اختر ما تحتاجه — مهندس يعاين وبتعرف التكلفة قبل أي تنفيذ.",
                "Pick what you need — an engineer inspects and you know the cost before any work.",
              )}
            </p>
          </div>
          <Button asChild variant="ghost" className="self-start md:self-auto">
            <Link href="/guides">
              <BookOpen className="size-4" aria-hidden />
              {L("دليل الأعطال الشائعة", "Common fault guides")}
            </Link>
          </Button>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3 md:gap-5">
          {services.map((service) => (
            <ServiceCard key={service.type} service={service} />
          ))}
        </div>

        <EmergencyCallout className="mt-6" />
      </div>
    </section>
  );
}
