"use client";

import type { ComponentType, SVGProps } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  ContractArt,
  ModernizeArt,
  RepairArt,
} from "@/components/home/illustrations/ServiceIllustrations";
import { UrgentRequestCallout } from "@/components/services/UrgentRequestCallout";
import { useI18n } from "@/lib/i18n";
import { offerRequestHref, type OfferService } from "@/lib/services/offer-request";

interface Service {
  slug: OfferService;
  art: ComponentType<SVGProps<SVGSVGElement>>;
  title: string;
  /** Who this is for, in a few words: the picture says the rest. */
  when: string;
  points: string[];
}

/**
 * One kind of work on the home board: a picture, the situation it answers,
 * two short facts, and «اطلب عروضًا» into the offers request with the
 * category pre-selected. The whole card is the link (stretched), so the
 * target is the card; the label is a text action, not a second primary.
 */
function ServiceCard({ service, cta }: { service: Service; cta: string }) {
  const Art = service.art;
  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-lg bg-card shadow-1 transition-shadow duration-200 hover:shadow-2">
      {/* From md up the picture is a band on top; on a phone a tile beside the title. */}
      <div className="hidden bg-background px-8 pb-2 pt-6 md:block">
        <Art className="mx-auto max-w-[12rem] transition-transform duration-300 motion-safe:group-hover:-translate-y-1" />
      </div>
      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-center gap-3">
          <div className="grid size-16 shrink-0 place-items-center rounded-sm bg-background p-1 md:hidden">
            <Art className="size-full" />
          </div>
          <div className="min-w-0">
            <h3 className="text-lg font-bold text-foreground">{service.title}</h3>
            <p className="mt-1 text-[13px] text-text-muted">{service.when}</p>
          </div>
        </div>
        <ul className="mt-3 flex flex-1 flex-col gap-2">
          {service.points.map((point) => (
            <li key={point} className="flex items-start gap-2 text-sm text-foreground">
              <Check className="mt-0.5 size-4 shrink-0 text-success" strokeWidth={1.75} aria-hidden />
              {point}
            </li>
          ))}
        </ul>
        <div className="mt-4 border-t border-divider pt-3">
          <Link
            href={offerRequestHref(service.slug)}
            className="focus-ring inline-flex min-h-11 items-center gap-1 rounded-md text-[15px] font-semibold text-action-text after:absolute after:inset-0 after:rounded-lg after:content-['']"
          >
            {cta}
            <span className="sr-only">: {service.title}</span>
            <ArrowRight className="size-4 transition-transform duration-200 rtl:rotate-180 motion-safe:group-hover:translate-x-1 motion-safe:rtl:group-hover:-translate-x-1" aria-hidden />
          </Link>
        </div>
      </div>
    </article>
  );
}

/**
 * Maintenance, repair and modernization as an open market (owner decision,
 * 2026-12-06): the customer posts what is wrong, verified technicians and
 * maintenance companies send offers (each with its visit fee and price), and
 * the customer deals with them directly. Montra takes no fee and does not do
 * the work. Urgent breakdowns go to the same request, flagged urgent.
 */
export function MaintenanceSection() {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  const services: Service[] = [
    {
      slug: "repair",
      art: RepairArt,
      title: L("إصلاح عطل", "Breakdown repair"),
      when: L("متوقف، أو يصدر صوتًا، أو يهتز", "Stopped, noisy or shaking"),
      points: [
        L("فنيون قريبون منك يرون طلبك", "Technicians near you see your request"),
        L("كل عرض يذكر رسوم الزيارة", "Every offer states its visit fee"),
      ],
    },
    {
      slug: "maintenance",
      art: ContractArt,
      title: L("عقد صيانة دورية", "Maintenance contract"),
      when: L("لكي لا يتعطّل فجأة", "So it never stops by surprise"),
      points: [
        L("قارن أسعار العقود والتقييمات", "Compare contract prices and ratings"),
        L("تعاقد مع الشركة التي تختارها", "Sign with the company you choose"),
      ],
    },
    {
      slug: "modernization",
      art: ModernizeArt,
      title: L("تحديث وتجديد", "Modernization"),
      when: L("مصعد قديم؟ جدّده بدلًا من استبداله", "Old lift? Renew it, don't replace it"),
      points: [
        L("لوحة تحكم أو كابينة أو أبواب", "Controller, cabin or doors"),
        L("غالبًا أقل تكلفة من تركيب جديد", "Usually costs less than a new one"),
      ],
    },
  ];

  return (
    <section aria-labelledby="maintenance-title" className="bg-surface py-12">
      <div className="container mx-auto px-4 lg:px-8">
        <div className="mb-6 flex flex-col gap-3 md:flex-row md:items-end md:justify-between md:gap-4">
          <div className="max-w-2xl">
            <p className="text-sm font-medium text-action-text">{L("صيانة وإصلاح", "Maintenance and repair")}</p>
            <h2
              id="maintenance-title"
              className="mt-2 text-2xl font-bold leading-[1.35] text-foreground md:text-[28px]"
            >
              {L("فنيون وشركات صيانة موثّقون، وأنت تختار", "Verified technicians and maintenance companies. You choose")}
            </h2>
            <p className="mt-3 text-[15px] leading-relaxed text-text-muted">
              {L(
                "اختر ما تحتاجه، فيصلك أكثر من عرض. قارن السعر والتقييمات، وتواصل مع من تختاره مباشرة.",
                "Pick what you need and several offers arrive. Compare price and ratings, then contact the one you choose directly.",
              )}
            </p>
          </div>
          <Button asChild variant="ghost" className="self-start md:self-auto">
            <Link href="/guides">
              <BookOpen className="size-4" strokeWidth={1.75} aria-hidden />
              {L("دليل الأعطال الشائعة", "Common fault guides")}
            </Link>
          </Button>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {services.map((service) => (
            <ServiceCard key={service.slug} service={service} cta={L("اطلب عروضًا", "Get offers")} />
          ))}
        </div>

        <UrgentRequestCallout className="mt-6" />
      </div>
    </section>
  );
}
