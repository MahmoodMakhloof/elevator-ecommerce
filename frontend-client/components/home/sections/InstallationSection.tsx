"use client";

import Link from "next/link";
import { ArrowRight, Calculator } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { getOfferSteps } from "@/lib/services/installationSteps";
import { offerRequestHref } from "@/lib/services/offer-request";

/**
 * New installation as an open market (owner decision, 2026-12-06): Montra
 * does not install elevators. The customer describes the building once,
 * verified installation companies send offers (each with its own inspection
 * fee and price), and the customer contacts the one they choose directly.
 *
 * Layout: the pitch and the one primary action on the start side; on the end
 * side the four steps as floors on a shaft (the hero of the section: one
 * raised card, shadow-2). On a phone the pitch, then the floors, then the
 * actions in the thumb zone.
 */
export function InstallationSection() {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const steps = getOfferSteps(L, "installation");

  const actions = (
    <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
      <Button size="lg" variant="electric" asChild className="w-full sm:w-auto">
        <Link href={offerRequestHref("installation")}>
          {L("اطلب عروض شركات التركيب", "Get offers from installers")}
          <ArrowRight className="size-4 rtl:rotate-180" aria-hidden />
        </Link>
      </Button>
      <Button size="lg" variant="outline" asChild className="w-full sm:w-auto">
        <Link href="/elevator-price-calculator">
          <Calculator className="size-4" strokeWidth={1.75} aria-hidden />
          {L("احسب السعر التقريبي", "Estimate the price")}
        </Link>
      </Button>
    </div>
  );

  return (
    <section aria-labelledby="installation-title" className="py-12">
      <div className="container mx-auto px-4 lg:px-8">
        <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-12">
          <div className="lg:col-span-5">
            <p className="text-sm font-medium text-action-text">{L("تركيب أسانسير جديد", "New elevator installation")}</p>
            <h2
              id="installation-title"
              className="mt-2 text-2xl font-bold leading-[1.35] text-foreground md:text-[28px]"
            >
              {L("اطلب مرة واحدة، وتتنافس شركات التركيب على مشروعك", "Ask once, and installers compete for your project")}
            </h2>
            <p className="mt-3 max-w-md text-[15px] leading-relaxed text-text-muted">
              {L(
                "صف مبناك في دقيقتين، فتصلك عروض من شركات تركيب موثّقة. تختار الأنسب وتتواصل معها مباشرة.",
                "Describe your building in two minutes and verified installation companies send you offers. Pick the best and contact it directly.",
              )}
            </p>
            <div className="mt-6 hidden lg:block">{actions}</div>
            <p className="mt-3 hidden text-[13px] text-text-muted lg:block">
              {L("الطلب مجاني، ولا تدفع لمونترا أي رسوم.", "Asking is free, and you pay Montra nothing.")}
            </p>
          </div>

          {/* The floors: one shaft line through four numbered stops. */}
          <div className="lg:col-span-7">
            <ol className="relative rounded-xl bg-card p-4 shadow-2 sm:p-6" aria-label={L("كيف يعمل", "How it works")}>
              <span
                aria-hidden
                className="pointer-events-none absolute inset-y-10 start-9 w-px bg-border sm:start-11"
              />
              {steps.map(({ icon: Icon, title, body }, i) => (
                <li
                  key={title}
                  className="v2-rise relative flex items-start gap-4 py-3 first:pt-0 last:pb-0"
                  style={{ ["--i" as string]: i }}
                >
                  <span className="tabular relative z-10 grid size-10 shrink-0 place-items-center rounded-full bg-action-soft text-[15px] font-bold text-action-text ring-4 ring-card">
                    {i + 1}
                  </span>
                  <div className="min-w-0 flex-1 pt-1">
                    <h3 className="text-[15px] font-semibold text-foreground">{title}</h3>
                    <p className="mt-1 text-[13px] leading-relaxed text-text-muted">{body}</p>
                  </div>
                  <Icon aria-hidden strokeWidth={1.75} className="mt-2 hidden size-5 shrink-0 text-text-faint sm:block" />
                </li>
              ))}
            </ol>
          </div>

          <div className="lg:hidden">
            {actions}
            <p className="mt-3 text-[13px] text-text-muted">
              {L("الطلب مجاني، ولا تدفع لمونترا أي رسوم.", "Asking is free, and you pay Montra nothing.")}
            </p>
          </div>
        </div>

        <p className="mt-6 text-center">
          <Link
            href="/services/installation"
            className="focus-ring inline-flex min-h-11 items-center gap-1 rounded-md px-2 text-sm font-medium text-action-text hover:underline"
          >
            {L("تكلفة تركيب الأسانسير وخطواته", "Elevator installation cost and steps")}
            <ArrowRight className="size-4 rtl:rotate-180" aria-hidden />
          </Link>
        </p>
      </div>
    </section>
  );
}
