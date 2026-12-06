"use client";

import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export interface ServiceStep {
  title: string;
  body: string;
  icon: LucideIcon;
}

/**
 * Numbered horizontal stepper: stacks vertically on mobile (grid collapses to
 * one column), lays out horizontally from `sm` up. Mirrors the 5-step method
 * grid on `app/guides/page.tsx` but generic over any step list. v2: cards
 * on shadow-1 without a border, Latin step numbers (DESIGN_PREMIUM ق٢، ق٦).
 */
export function ServiceSteps({ steps, className }: { steps: ServiceStep[]; className?: string }) {
  return (
    <ol className={cn("grid gap-3 sm:grid-cols-2 lg:grid-cols-4", className)}>
      {steps.map((step, i) => {
        const Icon = step.icon;
        const n = String(i + 1);
        return (
          <li key={i} className="relative rounded-lg bg-card p-4 shadow-1">
            <div className="mb-3 flex items-center justify-between">
              <span className="flex size-10 items-center justify-center rounded-md bg-action-soft text-action-text">
                <Icon className="size-5" strokeWidth={1.75} aria-hidden />
              </span>
              <span className="tabular text-2xl font-bold leading-none text-text-faint" aria-hidden>{n}</span>
            </div>
            <h3 className="font-bold text-foreground">{step.title}</h3>
            <p className="mt-1 text-sm leading-relaxed text-text-muted">{step.body}</p>
          </li>
        );
      })}
    </ol>
  );
}
