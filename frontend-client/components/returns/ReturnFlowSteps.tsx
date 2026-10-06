"use client";

import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

export type ReturnFlowStep = { key: string; label: string; done: boolean };

/**
 * Progress for the one-page return form. Display only: each step lights up
 * when its section is filled in; the form itself stays a single page.
 */
export function ReturnFlowSteps({ steps, locale }: { steps: ReturnFlowStep[]; locale: string }) {
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const current = steps.findIndex((s) => !s.done);
  const doneCount = steps.filter((s) => s.done).length;

  return (
    <nav aria-label={L("خطوات الطلب", "Request steps")}>
      <ol className="grid grid-cols-4 gap-2">
        {steps.map((step, i) => {
          const active = i === current;
          return (
            <li
              key={step.key}
              aria-current={active ? "step" : undefined}
              className="flex min-w-0 flex-col gap-2"
            >
              <span
                className={cn(
                  "h-1.5 rounded-full transition-colors",
                  step.done ? "bg-success" : active ? "bg-primary" : "bg-border"
                )}
              />
              <span className="flex min-w-0 items-center gap-1.5">
                <span
                  className={cn(
                    "flex size-6 shrink-0 items-center justify-center rounded-full text-caption font-semibold tabular-nums",
                    step.done
                      ? "bg-success text-success-foreground"
                      : active
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-muted-foreground"
                  )}
                >
                  {step.done ? <Check className="size-3.5" /> : i + 1}
                </span>
                <span
                  className={cn(
                    "hidden truncate text-small sm:inline",
                    step.done || active ? "font-medium text-foreground" : "text-muted-foreground"
                  )}
                >
                  {step.label}
                </span>
              </span>
            </li>
          );
        })}
      </ol>
      {/* Phones hide the per-step labels above, so name the next step here. */}
      <p className="mt-2 text-small text-muted-foreground sm:hidden" aria-live="polite">
        {current === -1
          ? L("كل الخطوات جاهزة — ابعت الطلب.", "All set — send your request.")
          : `${L("خطوة", "Step")} ${current + 1} ${L("من", "of")} ${steps.length} · ${steps[current].label}`}
      </p>
      <span className="sr-only">
        {doneCount} {L("من", "of")} {steps.length} {L("خطوات مكتملة", "steps complete")}
      </span>
    </nav>
  );
}
