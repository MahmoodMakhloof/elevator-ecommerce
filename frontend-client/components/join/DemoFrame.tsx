"use client";

import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronLeft, ChevronRight, FlaskConical } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useJoinFormat } from "./shared";

export interface DemoStep {
  id: string;
  label: string;
}

/**
 * A framed mini-portal ("app window") with a stepper. The visitor drives the
 * steps; a polite live region announces each change. Pure client state.
 */
export function DemoFrame({
  title,
  steps,
  step,
  onStepChange,
  children,
}: {
  title: string;
  steps: DemoStep[];
  step: number;
  onStepChange: (index: number) => void;
  children: React.ReactNode;
}) {
  const { L, num, locale } = useJoinFormat();
  const reduceMotion = useReducedMotion();
  const total = steps.length;
  const current = steps[step];
  // Announce only steps the visitor moved to, not the initial render.
  const [interacted, setInteracted] = useState(false);
  const go = (index: number) => {
    setInteracted(true);
    onStepChange(index);
  };
  const announcement = interacted
    ? `${L("الخطوة", "Step")} ${num(step + 1)} ${L("من", "of")} ${num(total)}: ${current.label}`
    : "";

  const Prev = locale === "ar" ? ChevronRight : ChevronLeft;
  const Next = locale === "ar" ? ChevronLeft : ChevronRight;

  return (
    <div className="overflow-hidden rounded-xl border border-border-strong bg-card shadow-lg">
      {/* Window chrome */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border bg-surface px-3 py-2.5 sm:px-4">
        <div className="flex items-center gap-1.5" aria-hidden>
          <span className="size-2.5 rounded-full bg-destructive/70" />
          <span className="size-2.5 rounded-full bg-warning/70" />
          <span className="size-2.5 rounded-full bg-success/70" />
        </div>
        <p className="min-w-0 flex-1 basis-40 truncate text-sm font-semibold">{title}</p>
        <span className="inline-flex items-center gap-1.5 rounded-md bg-warning-soft px-2.5 py-1 text-[11px] font-semibold text-warning">
          <FlaskConical className="size-3.5 shrink-0" aria-hidden />
          {L("ديمو تجريبي — لا يوجد أي شيء تُحفظ", "Demo — nothing is saved")}
        </span>
      </div>

      {/* Stepper */}
      <nav aria-label={L("خطوات الديمو", "Demo steps")} className="border-b border-border px-2 py-3 sm:px-4">
        <ol className="grid gap-1" style={{ gridTemplateColumns: `repeat(${total}, minmax(0, 1fr))` }}>
          {steps.map((s, i) => {
            const active = i === step;
            const done = i < step;
            return (
              <li key={s.id} className="min-w-0">
                <button
                  type="button"
                  onClick={() => go(i)}
                  aria-current={active ? "step" : undefined}
                  className={cn(
                    "flex w-full min-w-0 flex-col items-center gap-1.5 rounded-md px-1 py-1.5 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:flex-row sm:justify-center sm:gap-2",
                    active ? "text-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  )}
                >
                  <span
                    className={cn(
                      "grid size-7 shrink-0 place-items-center rounded-full border text-xs font-bold",
                      active && "border-primary bg-primary text-primary-foreground",
                      done && "border-success bg-success-soft text-success",
                      !active && !done && "border-border-strong bg-card"
                    )}
                  >
                    {num(i + 1)}
                  </span>
                  <span className="w-full truncate text-xs font-semibold sm:w-auto sm:text-sm">{s.label}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      {/* Step content */}
      <div className="min-h-[22rem] p-3 sm:p-5">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={current.id}
            initial={reduceMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduceMotion ? { opacity: 1 } : { opacity: 0, y: -8 }}
            transition={{ duration: reduceMotion ? 0 : 0.2 }}
          >
            {children}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Footer: back / dots / next */}
      <div className="flex items-center justify-between gap-2 border-t border-border bg-surface px-3 py-2.5 sm:px-4">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => go(Math.max(0, step - 1))}
          disabled={step === 0}
        >
          <Prev aria-hidden />
          {L("السابق", "Back")}
        </Button>
        <div className="flex items-center gap-1">
          {steps.map((s, i) => (
            <button
              key={s.id}
              type="button"
              onClick={() => go(i)}
              aria-label={`${L("اذهب للخطوة", "Go to step")} ${num(i + 1)}: ${s.label}`}
              aria-current={i === step ? "step" : undefined}
              className="grid size-6 place-items-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span
                className={cn(
                  "block h-2 rounded-full transition-all",
                  i === step ? "w-5 bg-primary" : "w-2 bg-border-strong"
                )}
              />
            </button>
          ))}
        </div>
        <Button
          type="button"
          variant={step === total - 1 ? "ghost" : "default"}
          size="sm"
          onClick={() => go(Math.min(total - 1, step + 1))}
          disabled={step === total - 1}
        >
          {L("التالي", "Next")}
          <Next aria-hidden />
        </Button>
      </div>

      <p aria-live="polite" aria-atomic="true" className="sr-only">
        {announcement}
      </p>
    </div>
  );
}
