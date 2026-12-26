"use client";

import { Check } from "lucide-react";
import { useStudioText } from "@/lib/cabin/studio-i18n";
import { useStudioUiStore } from "@/lib/store/studioUi.store";
import { cn } from "@/lib/utils";
import { useStepsDone } from "./ease/Guidance";
import { TOOLS } from "./tools";

/**
 * The tool list. Desktop: a column of icons with their names, the Pro-only tools set apart at the bottom.
 * Below lg: a horizontally scrolling row of icon + label chips pinned at the top of the editor sheet
 * (StudioSheet). In Simple mode a small tick marks the steps already done.
 */
export function ToolRail({ className }: { className?: string }) {
  const t = useStudioText();
  const tool = useStudioUiStore((s) => s.tool);
  const setTool = useStudioUiStore((s) => s.setTool);
  const pro = useStudioUiStore((s) => s.mode === "pro");
  const done = useStepsDone();

  const visible = TOOLS.filter((d) => !d.pro || pro);
  const main = visible.filter((d) => !d.pro);
  const extra = visible.filter((d) => d.pro);

  const item = (d: (typeof TOOLS)[number]) => {
    const Icon = d.icon;
    const on = tool === d.id;
    const name = t(d.label);
    return (
      <li key={d.id} className="shrink-0">
        <button
          type="button"
          aria-pressed={on}
          aria-label={name}
          onClick={() => setTool(d.id)}
          className={cn(
            "relative flex items-center justify-center rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            "h-11 flex-row gap-1.5 rounded-full px-4 text-[13px] font-medium lg:h-13 lg:w-20 lg:flex-col lg:gap-0.5 lg:rounded-md lg:px-0.5 lg:text-xs",
            on
              ? "bg-accent text-primary max-lg:bg-primary max-lg:text-primary-foreground"
              : "text-muted-foreground hover:bg-muted hover:text-foreground max-lg:bg-muted/60",
          )}
        >
          <span className="relative">
            <Icon className="size-5" strokeWidth={on ? 2 : 1.75} aria-hidden />
            {!pro && done[d.id] && !on && (
              <span data-step-done aria-hidden className="absolute -bottom-1 -start-1.5 grid size-3.5 place-items-center rounded-full bg-success text-card">
                <Check className="size-2.5" strokeWidth={3.5} />
              </span>
            )}
          </span>
          <span className={cn("whitespace-nowrap", d.short && "lg:hidden")}>{name}</span>
          {d.short && <span className="whitespace-nowrap max-lg:hidden">{t(d.short)}</span>}
          {on && <span aria-hidden className="absolute -start-1 top-2 bottom-2 w-0.5 rounded-full bg-electric max-lg:hidden" />}
        </button>
      </li>
    );
  };

  return (
    <nav
      data-studio-rail
      aria-label={t("studio.tools")}
      className={cn(
        "flex bg-card",
        "max-lg:overflow-x-auto max-lg:overscroll-x-contain max-lg:border-b max-lg:border-border max-lg:px-4 max-lg:pb-2 max-lg:[scrollbar-width:none]",
        "lg:flex-col lg:items-center lg:overflow-y-auto lg:border-e lg:border-border lg:py-2 lg:[scrollbar-width:none]",
        className,
      )}
    >
      <ul className="flex gap-2 lg:flex-col lg:gap-0.5">{main.map(item)}</ul>
      {extra.length > 0 && (
        <>
          <span aria-hidden className="mx-1 w-px shrink-0 self-stretch bg-border lg:mx-0 lg:my-1.5 lg:h-px lg:w-10 lg:self-center" />
          <ul className="flex gap-2 lg:flex-col lg:gap-0.5">{extra.map(item)}</ul>
        </>
      )}
    </nav>
  );
}
