"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, Lightbulb, X } from "lucide-react";
import { useStudioText, type StudioKey } from "@/lib/cabin/studio-i18n";
import { useCabinDesignStore } from "@/lib/store/cabinDesign.store";
import { useStudioEaseStore } from "@/lib/store/studioEase.store";
import { useStudioUiStore, type StudioTool } from "@/lib/store/studioUi.store";
import { cn } from "@/lib/utils";
import { fill } from "../tools";
import { useEngineering } from "../useEngineering";
import { useStudioAppOrder } from "../useStudioActions";

/** The five steps of a cabin, in order, and the tool that does each. */
export const STEPS: Array<{ tool: StudioTool; label: StudioKey }> = [
  { tool: "size", label: "next.size" },
  { tool: "doors", label: "next.doors" },
  { tool: "walls", label: "next.walls" },
  { tool: "floor", label: "next.floor" },
  { tool: "ceiling", label: "next.ceiling" },
];

/** Which steps are done: opened by the customer, or filled by a reference / style they picked. */
export function useStepsDone(): Record<StudioTool, boolean> {
  const visited = useStudioEaseStore((s) => s.visited);
  const fromModel = useCabinDesignStore((s) => !!s.modelId);
  const done = {} as Record<StudioTool, boolean>;
  for (const { tool } of STEPS) done[tool] = visited.includes(tool) || (fromModel && tool !== "size" && tool !== "doors");
  return done;
}

/**
 * Simple mode's always-visible "what's next": five steps with ticks and the
 * order at the end. Each step opens its tool. Compact: one row of chips.
 */
export function NextSteps({ className }: { className?: string }) {
  const t = useStudioText();
  const router = useRouter();
  // Inside the Montra app the order is confirmed natively (save, then `order-request`).
  const appOrder = useStudioAppOrder();
  const tool = useStudioUiStore((s) => s.tool);
  const setTool = useStudioUiStore((s) => s.setTool);
  const done = useStepsDone();
  const { worst } = useEngineering();
  const count = STEPS.filter((s) => done[s.tool]).length;
  const next = STEPS.find((s) => !done[s.tool]);
  const ready = !next;

  return (
    <nav aria-label={t("next.title")} data-studio-next className={cn("border-b border-border bg-surface/60 px-5 py-2.5 max-lg:px-4 max-lg:py-2", className)}>
      <div className="mb-1.5 flex items-center justify-between gap-2 text-[11px]">
        <span className="font-semibold text-foreground">{t("next.title")}</span>
        <span className="text-muted-foreground" aria-live="polite">
          {ready ? t("next.ready") : `${fill(t("next.progress"), { n: count })} · ${fill(t("next.go"), { step: t(next!.label) })}`}
        </span>
      </div>
      {/* Phones: one scrolling row, so the steps never push the panel down by more than a line. */}
      <ol className="flex flex-wrap items-center gap-1 max-lg:flex-nowrap max-lg:overflow-x-auto max-lg:[scrollbar-width:none]">
        {STEPS.map((step, i) => {
          const ok = done[step.tool];
          const here = tool === step.tool;
          return (
            <li key={step.tool} className="shrink-0">
              <button
                type="button"
                onClick={() => setTool(step.tool)}
                aria-current={here ? "step" : undefined}
                aria-label={`${t(step.label)} — ${t(ok ? "next.done" : "next.todo")}`}
                className={cn(
                  "inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[11px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
                  here ? "border-primary bg-accent text-primary" : ok ? "border-success/30 bg-success-soft text-success" : "border-border bg-card text-muted-foreground hover:text-foreground",
                )}
              >
                {ok ? <Check className="size-3" strokeWidth={3} aria-hidden /> : <span className="tabular-nums">{i + 1}</span>}
                {t(step.label)}
              </button>
            </li>
          );
        })}
        <li className="shrink-0">
          <button
            type="button"
            onClick={() => {
              if (worst === "error") return;
              if (appOrder) appOrder();
              else router.push("/design-cabin/review");
            }}
            aria-disabled={worst === "error" || undefined}
            className={cn(
              "inline-flex h-7 items-center gap-1 rounded-md px-2.5 text-[11px] font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
              ready && worst !== "error" ? "bg-electric text-white" : "border border-dashed border-border-strong text-muted-foreground",
            )}
          >
            {t("next.order")}
            <ArrowRight className="size-3 rtl:rotate-180" aria-hidden />
          </button>
        </li>
      </ol>
    </nav>
  );
}

const TIPS: Partial<Record<StudioTool, StudioKey>> = {
  size: "tip.size",
  doors: "tip.doors",
  walls: "tip.walls",
  floor: "tip.floor",
  ceiling: "tip.ceiling",
};
const TIP_KEY = "montra-studio-tips-hidden";

function hiddenTips(): string[] {
  try {
    return JSON.parse(localStorage.getItem(TIP_KEY) ?? "[]");
  } catch {
    return [];
  }
}

/** A one-line contextual tip on top of a panel; dismissed for good with ×. */
export function PanelTip({ tool }: { tool: StudioTool }) {
  const t = useStudioText();
  const key = TIPS[tool];
  const [hidden, setHidden] = useState<string[]>(() => (typeof window === "undefined" ? [] : hiddenTips()));
  if (!key || hidden.includes(key)) return null;
  const dismiss = () => {
    const next = [...hidden, key];
    setHidden(next);
    try {
      localStorage.setItem(TIP_KEY, JSON.stringify(next));
    } catch {
      /* Storage may be disabled: hidden for this visit only. */
    }
  };
  return (
    <p data-studio-tip={tool} className="mb-4 flex items-start gap-2 rounded-md bg-accent/60 px-3 py-2 text-[11px] leading-relaxed text-foreground">
      <Lightbulb className="mt-px size-3.5 shrink-0 text-primary" aria-hidden />
      <span className="flex-1">{t(key)}</span>
      <button
        type="button"
        onClick={dismiss}
        aria-label={t("tip.dismiss")}
        className="-m-1 rounded p-1 text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
      >
        <X className="size-3" aria-hidden />
      </button>
    </p>
  );
}
