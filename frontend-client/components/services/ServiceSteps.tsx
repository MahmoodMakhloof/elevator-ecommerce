"use client";

import type { LucideIcon } from "lucide-react";
import { toArabicDigits, cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";

export interface ServiceStep {
  title: string;
  body: string;
  icon: LucideIcon;
}

/**
 * Numbered horizontal stepper: stacks vertically on mobile (grid collapses to
 * one column), lays out horizontally from `sm` up. Mirrors the 5-step method
 * grid on `app/guides/page.tsx` but generic over any step list.
 */
export function ServiceSteps({ steps, className }: { steps: ServiceStep[]; className?: string }) {
  const { locale } = useI18n();
  return (
    <ol className={cn("grid gap-4 sm:grid-cols-2 lg:grid-cols-4", className)}>
      {steps.map((step, i) => {
        const Icon = step.icon;
        const n = locale === "ar" ? toArabicDigits(i + 1) : String(i + 1);
        return (
          <li key={i} className="relative rounded-xl border border-border bg-card p-5 shadow-sm">
            <div className="mb-3 flex items-center justify-between">
              <span className="flex size-9 items-center justify-center rounded-lg bg-electric/10 text-electric">
                <Icon className="size-5" />
              </span>
              <span className="text-2xl font-bold leading-none text-electric/25">{n}</span>
            </div>
            <h3 className="font-bold text-foreground">{step.title}</h3>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">{step.body}</p>
          </li>
        );
      })}
    </ol>
  );
}
