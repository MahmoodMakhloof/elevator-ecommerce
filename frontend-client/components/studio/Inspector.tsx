"use client";

import { useStudioText } from "@/lib/cabin/studio-i18n";
import { useStudioUiStore, type StudioTool } from "@/lib/store/studioUi.store";
import { cn } from "@/lib/utils";
import { toolDef } from "./tools";

/**
 * Placeholder body for a tool whose panel has not landed yet (Task 12 swaps
 * each `case` in `ToolPanel` for the real panel component).
 */
function StubPanel({ tool }: { tool: StudioTool }) {
  const t = useStudioText();
  const { icon: Icon } = toolDef(tool);
  return (
    <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-border-strong px-6 py-10 text-center">
      <span className="flex size-10 items-center justify-center rounded-full bg-accent text-primary">
        <Icon className="size-5" aria-hidden />
      </span>
      <p className="max-w-56 text-sm text-muted-foreground">{t("inspector.soon")}</p>
    </div>
  );
}

/** The panel for one tool. One case per tool so each can be replaced on its own. */
function ToolPanel({ tool }: { tool: StudioTool }) {
  switch (tool) {
    case "references":
      return <StubPanel tool="references" />;
    case "size":
      return <StubPanel tool="size" />;
    case "doors":
      return <StubPanel tool="doors" />;
    case "walls":
      return <StubPanel tool="walls" />;
    case "ceiling":
      return <StubPanel tool="ceiling" />;
    case "floor":
      return <StubPanel tool="floor" />;
    case "cop":
      return <StubPanel tool="cop" />;
    case "accessories":
      return <StubPanel tool="accessories" />;
    case "engineering":
      return <StubPanel tool="engineering" />;
    default: {
      const unreachable: never = tool;
      return unreachable;
    }
  }
}

/** The right-hand panel: the active tool's title, a one-line hint, then its controls. */
export function Inspector({ className }: { className?: string }) {
  const t = useStudioText();
  const tool = useStudioUiStore((s) => s.tool);
  const def = toolDef(tool);

  return (
    <aside aria-labelledby="studio-inspector-title" className={cn("bg-card", className)}>
      <header className="sticky top-0 z-10 border-b border-border bg-card px-5 pt-4 pb-3.5">
        <h2 id="studio-inspector-title" className="text-base font-semibold tracking-tight text-foreground">
          {t(def.label)}
        </h2>
        <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{t(def.hint)}</p>
      </header>
      <div className="p-5">
        <ToolPanel tool={tool} />
      </div>
    </aside>
  );
}
