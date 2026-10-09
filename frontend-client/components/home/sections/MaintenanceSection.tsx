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
      <div className="border-b border-border bg-background/60 px-8 pb-2 pt-6">
        <Art className="mx-auto max-w-[12rem] transition-transform duration-300 motion-safe:group-hover:-translate-y-1" />
      </div>

      <div className="flex flex-1 flex-col p-6">
        <h3 className="text-xl font-bold text-foreground">{service.title}</h3>
        <p className="mt-1 text-sm text-muted-foreground">{service.when}</p>

        <ul className="mt-4 flex flex-1 flex-col gap-2">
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

        <div className="mt-6 flex items-center justify-between gap-4 border-t border-border pt-5">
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
      when: L("واقف، بيصدر صوت أو بيرعش", "Stopped, noisy or shaking"),
      points: [
        L("مهندس يحدد العطل", "An engineer finds the fault"),
        L("التكلفة قبل الإصلاح", "The cost before the fix"),
      ],
    },
    {
      type: "MAINTENANCE_CONTRACT",
      art: ContractArt,
      title: L("عقد صيانة دورية", "Maintenance contract"),
      when: L("عشان ميعطلش فجأة", "So it never stops by surprise"),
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
        "أسانسير قديم؟ جدّده بدل ما تغيّره",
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
      className="border-y border-border bg-surface py-12 md:py-20"
    >
      <div className="container mx-auto px-4 sm:px-6 lg:px-8">
        <div className="mb-10 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="max-w-2xl">
            <h2
              id="maintenance-title"
              className="text-3xl font-bold leading-tight tracking-tight text-foreground md:text-4xl"
            >
              {L("صيانة وإصلاح", "Maintenance and repair")}
            </h2>
            <p className="mt-3 text-base leading-relaxed text-muted-foreground">
              {L(
                "اختار اللي محتاجه — مهندس بيعاين وبتعرف التكلفة قبل أي تنفيذ.",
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

        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          {services.map((service) => (
            <ServiceCard key={service.type} service={service} />
          ))}
        </div>

        <EmergencyCallout className="mt-6" />
      </div>
    </section>
  );
}
