"use client";

import { useStudioText } from "@/lib/cabin/studio-i18n";
import { useStudioUiStore } from "@/lib/store/studioUi.store";
import { cn } from "@/lib/utils";
import { TOOLS } from "./tools";
import { Tip } from "./Tip";

/**
 * The tool list. Desktop: a 64px icon column with hover labels, the Pro-only
 * tools set apart at the bottom. Below lg: a horizontally scrolling strip of
 * icon + label chips under the canvas.
 */
export function ToolRail({ className }: { className?: string }) {
  const t = useStudioText();
  const tool = useStudioUiStore((s) => s.tool);
  const setTool = useStudioUiStore((s) => s.setTool);
  const pro = useStudioUiStore((s) => s.mode === "pro");

  const visible = TOOLS.filter((d) => !d.pro || pro);
  const main = visible.filter((d) => !d.pro);
  const extra = visible.filter((d) => d.pro);

  const item = (d: (typeof TOOLS)[number]) => {
    const Icon = d.icon;
    const on = tool === d.id;
    const name = t(d.label);
    return (
      <li key={d.id} className="shrink-0">
        {/* Desktop: icon + hover label beside it. Mobile: icon over a visible label. */}
        <Tip label={name} side="end" className="max-lg:[&>[role=tooltip]]:hidden">
          <button
            type="button"
            aria-pressed={on}
            aria-label={name}
            onClick={() => setTool(d.id)}
            className={cn(
              "relative flex flex-col items-center justify-center rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              "h-14 min-w-16 gap-1 px-2.5 text-[11px] font-medium lg:size-11 lg:min-w-0 lg:gap-0 lg:px-0",
              on ? "bg-accent text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            <Icon className="size-5" strokeWidth={on ? 2 : 1.75} aria-hidden />
            <span className="whitespace-nowrap lg:sr-only">{name}</span>
            {on && (
              <span aria-hidden className="absolute -start-2.5 top-2 bottom-2 w-0.5 rounded-full bg-electric max-lg:hidden" />
            )}
          </button>
        </Tip>
      </li>
    );
  };

  return (
    <nav
      data-studio-rail
      aria-label={t("studio.tools")}
      className={cn(
        "flex bg-card",
        "max-lg:overflow-x-auto max-lg:border-y max-lg:border-border max-lg:px-2 max-lg:py-1.5 max-lg:[scrollbar-width:none]",
        "lg:flex-col lg:items-center lg:border-e lg:border-border lg:py-3",
        className,
      )}
    >
      <ul className="flex gap-1 lg:flex-col lg:gap-1.5">{main.map(item)}</ul>
      {extra.length > 0 && (
        <>
          <span aria-hidden className="mx-1 w-px shrink-0 self-stretch bg-border lg:mx-0 lg:my-3 lg:h-px lg:w-8 lg:self-center" />
          <ul className="flex gap-1 lg:flex-col lg:gap-1.5">{extra.map(item)}</ul>
        </>
      )}
    </nav>
  );
}
