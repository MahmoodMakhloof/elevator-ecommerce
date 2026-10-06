"use client";

import { Check } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/**
 * Display-only progress for a multi-step flow (booking wizard, cabin review).
 * Each step is complete / current / upcoming relative to `current` (1-based).
 * It never navigates: Back/Next stay with the page, so the guards that live
 * there are never bypassed. Phones get a "خطوة ٢ من ٤ · label" line instead
 * of per-step labels; labels show from md up.
 */
export function FlowStepIndicator({
  steps,
  current,
  ariaLabel,
  className,
}: {
  steps: string[];
  current: number;
  ariaLabel: string;
  className?: string;
}) {
  const { locale } = useI18n();
  const ar = locale === "ar";
  const num = (n: number) => n.toLocaleString(ar ? "ar-EG" : "en-US");
  const currentLabel = steps[current - 1];

  return (
    <nav aria-label={ariaLabel} className={className}>
      <ol className="flex items-start gap-2">
        {steps.map((label, i) => {
          const n = i + 1;
          const state = n < current ? "complete" : n === current ? "current" : "upcoming";
          return (
            <li
              key={label}
              aria-current={state === "current" ? "step" : undefined}
              className="flex min-w-0 flex-1 flex-col gap-2"
            >
              <span
                aria-hidden
                className={cn(
                  "h-1 rounded-full transition-colors",
                  state === "upcoming" ? "bg-border" : "bg-primary",
                )}
              />
              <span className="flex min-w-0 items-center gap-2">
                <span
                  aria-hidden
                  className={cn(
                    "flex size-6 shrink-0 items-center justify-center rounded-full text-caption font-semibold tabular-nums",
                    state === "complete" && "bg-primary text-primary-foreground",
                    state === "current" && "border border-primary bg-accent text-primary",
                    state === "upcoming" && "border border-border text-muted-foreground",
                  )}
                >
                  {state === "complete" ? <Check className="size-3.5" /> : num(n)}
                </span>
                <span
                  className={cn(
                    "sr-only text-small leading-snug md:not-sr-only",
                    state === "upcoming" ? "text-muted-foreground" : "font-medium text-foreground",
                  )}
                >
                  {label}
                  {state === "complete" && (
                    <span className="sr-only">{ar ? " (تمت)" : " (done)"}</span>
                  )}
                </span>
              </span>
            </li>
          );
        })}
      </ol>
      {/* Phones hide the per-step labels above, so name the current step here. */}
      <p className="mt-3 text-small text-muted-foreground md:hidden" aria-live="polite">
        <span className="font-medium text-foreground">
          {ar ? `خطوة ${num(current)} من ${num(steps.length)}` : `Step ${current} of ${steps.length}`}
        </span>
        {currentLabel ? ` · ${currentLabel}` : null}
      </p>
    </nav>
  );
}
