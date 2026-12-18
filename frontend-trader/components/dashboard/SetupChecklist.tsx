"use client";

import { useCallback } from "react";
import Link from "next/link";
import { Check, ChevronLeft } from "lucide-react";

import { Section } from "@/components/portal";
import { useLoad } from "@/components/dashboard/use-load";
import { apiClient } from "@/lib/api/client";
import { interpolate, useI18n } from "@/lib/i18n";
import { setupSteps, type SetupFacts, type SetupStep } from "@/lib/setup-steps";
import { cn } from "@/lib/utils";

async function loadFacts(isFactory: boolean): Promise<SetupFacts> {
  const [profile, products, wa] = await Promise.all([
    apiClient.getMyTraderProfile().catch(() => null),
    (isFactory
      ? apiClient.getCabinPricing().then((r) => (r ? 1 : 0))
      : apiClient.getListings().then((r: unknown) => (Array.isArray(r) ? r.length : 0))
    ).catch(() => -1),
    apiClient.getWhatsAppStatus().catch(() => null),
  ]);
  return {
    profile,
    products,
    whatsappLinked: wa && wa.available ? wa.linked : null,
  };
}

/**
 * «جهّز حسابك»: the first-run checklist on the dashboard. Ticks come from data the portal
 * already has; the card is hidden once every step is done, and while it loads or if anything
 * needed fails (a half-known list would mislead).
 */
export function SetupChecklist({ isFactory }: { isFactory: boolean }) {
  const { t } = useI18n();
  // useLoad needs a stable loader, or it would refetch on every render.
  const loader = useCallback(() => loadFacts(isFactory), [isFactory]);
  const facts = useLoad<SetupFacts>(loader);
  if (!facts.data || facts.data.products < 0 || !facts.data.profile) return null;

  const steps = setupSteps(facts.data, isFactory);
  const done = steps.filter((s) => s.done).length;
  if (done === steps.length) return null;
  const s = t.dashboard.setup;
  const text = (k: SetupStep["key"]) => (k === "products" ? (isFactory ? s.cabinPrices : s.listings) : s[k]);

  return (
    <Section
      className="mb-6"
      title={s.title}
      description={`${interpolate(s.progress, { done, total: steps.length })} · ${s.intro}`}
    >
      <ol className="flex flex-col gap-2">
        {steps.map((step) => {
          const copy = text(step.key);
          return (
            <li key={step.key}>
              <Link
                href={step.href}
                className={cn(
                  "flex min-h-14 items-center gap-3 rounded-md border border-border px-3 py-2.5 transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  step.done && "bg-muted/50",
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "flex size-7 shrink-0 items-center justify-center rounded-full border",
                    step.done ? "border-success bg-success-soft text-success" : "border-border text-transparent",
                  )}
                >
                  <Check className="size-4" />
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className={cn("text-sm font-semibold text-foreground", step.done && "text-muted-foreground line-through")}>{copy.title}</span>
                  {step.done ? null : <span className="text-xs text-muted-foreground">{copy.hint}</span>}
                </span>
                <span className="sr-only">{step.done ? s.done : s.go}</span>
                {step.done ? null : <ChevronLeft className="size-4 shrink-0 text-muted-foreground rtl:rotate-0 ltr:rotate-180" aria-hidden="true" />}
              </Link>
            </li>
          );
        })}
      </ol>
    </Section>
  );
}
