"use client";

import { useCallback } from "react";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";

import { Section } from "@/components/portal";
import { useLoad } from "@/components/dashboard/use-load";
import { apiClient } from "@/lib/api/client";
import { interpolate, useI18n } from "@/lib/i18n";
import { setupSteps, type SetupFacts, type SetupStep } from "@/lib/setup-steps";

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
 * «جهّز حسابك»: the first-run checklist on the dashboard: how far along, then only the steps
 * that are left, one row each. Ticks come from data the portal already has; the card is hidden
 * once every step is done, and while it loads or if anything needed fails (a half-known list
 * would mislead).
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

  const left = steps.filter((step) => !step.done);

  return (
    <Section
      className="mb-4 md:mb-6"
      title={
        <>
          {s.title} <span className="ms-1 text-sm font-semibold tabular text-muted-foreground">{interpolate(s.progress, { done, total: steps.length })}</span>
        </>
      }
      description={s.intro}
      flush
    >
      <div
        role="progressbar"
        aria-label={s.title}
        aria-valuemin={0}
        aria-valuemax={steps.length}
        aria-valuenow={done}
        className="h-1 bg-muted"
      >
        <div className="h-full bg-success" style={{ width: `${(done / steps.length) * 100}%` }} />
      </div>
      <ol className="divide-y divide-divider">
        {left.map((step) => {
          const copy = text(step.key);
          return (
            <li key={step.key}>
              <Link
                href={step.href}
                className="flex min-h-14 items-center gap-3 px-4 py-3 transition-colors hover:bg-surface focus-visible:bg-surface focus-visible:outline-none sm:px-5"
              >
                <span aria-hidden="true" className="size-5 shrink-0 rounded-full border-2 border-border-strong!" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-sm font-semibold text-foreground">{copy.title}</span>
                  <span className="text-xs text-muted-foreground">{copy.hint}</span>
                </span>
                <span className="sr-only">{s.go}</span>
                <ChevronLeft className="size-4 shrink-0 text-muted-foreground rtl:rotate-0 ltr:rotate-180" aria-hidden="true" />
              </Link>
            </li>
          );
        })}
      </ol>
    </Section>
  );
}
