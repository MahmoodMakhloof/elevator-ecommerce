"use client";

import { useState } from "react";
import { ArrowRight, Lightbulb, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useStudioText, type StudioKey } from "@/lib/cabin/studio-i18n";
import { useCabinDesignStore } from "@/lib/store/cabinDesign.store";
import { useStudioEaseStore } from "@/lib/store/studioEase.store";
import { useStudioUiStore, type StudioTool } from "@/lib/store/studioUi.store";
import { cn } from "@/lib/utils";
import { EngineeringPill } from "../panels/EngineeringPanel";
import { fill } from "../tools";
import { useEngineering } from "../useEngineering";
import { useStudioOrder } from "../useStudioActions";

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
 * Simple mode's one bar under the panel: what the car takes, how far the design is, and the single next step
 * (the first one not done yet, then the order). The steps themselves are the tools, ticked in the rail.
 */
export function NextBar({ className }: { className?: string }) {
  const t = useStudioText();
  const order = useStudioOrder();
  const setTool = useStudioUiStore((s) => s.setTool);
  const tool = useStudioUiStore((s) => s.tool);
  const done = useStepsDone();
  const { worst } = useEngineering();
  const count = STEPS.filter((s) => done[s.tool]).length;
  // The step after the open one comes first, so «next» never sends back what was just skipped.
  const from = STEPS.findIndex((s) => s.tool === tool) + 1;
  const next = [...STEPS.slice(from), ...STEPS.slice(0, from)].find((s) => !done[s.tool] && s.tool !== tool);
  const blocked = worst === "error";

  return (
    <footer data-studio-next className={cn("sticky bottom-0 z-10 border-t border-border bg-card/95 px-5 pt-2.5 pb-3 backdrop-blur max-lg:px-4 max-lg:pt-2 max-lg:pb-[max(env(safe-area-inset-bottom),0.5rem)]", className)}>
      <ol aria-hidden className="flex gap-1">
        {STEPS.map((s) => (
          <li key={s.tool} className={cn("h-1 flex-1 rounded-full transition-colors", done[s.tool] ? "bg-success" : s.tool === tool ? "bg-primary/60" : "bg-border")} />
        ))}
      </ol>
      <p className="sr-only" aria-live="polite">
        {next ? `${fill(t("next.progress"), { n: count })}. ${fill(t("next.go"), { step: t(next.label) })}` : t("next.ready")}
      </p>
      <div className="mt-2 flex items-center justify-between gap-2">
        <EngineeringPill />
        {next ? (
          <Button type="button" variant="outline" size="sm" className="h-10 gap-1.5" onClick={() => setTool(next.tool)}>
            {fill(t("next.go"), { step: t(next.label) })}
            <ArrowRight className="size-4 rtl:rotate-180" aria-hidden />
          </Button>
        ) : (
          <Button
            type="button"
            variant="electric"
            size="sm"
            className={cn("h-10 gap-1.5", blocked && "cursor-not-allowed opacity-50")}
            aria-disabled={blocked || undefined}
            title={blocked ? t("order.blocked") : undefined}
            onClick={() => !blocked && order()}
          >
            {t("next.order")}
            <ArrowRight className="size-4 rtl:rotate-180" aria-hidden />
          </Button>
        )}
      </div>
    </footer>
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

/** A one-line contextual tip under a panel's options; dismissed for good with ×. */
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
    <p data-studio-tip={tool} className="mt-6 flex items-start gap-2 rounded-md bg-accent/60 px-3 py-2 text-xs leading-relaxed text-foreground">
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
