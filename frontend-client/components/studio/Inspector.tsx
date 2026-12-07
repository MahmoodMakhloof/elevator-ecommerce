"use client";

import { useStudioText } from "@/lib/cabin/studio-i18n";
import { useStudioUiStore, type StudioTool } from "@/lib/store/studioUi.store";
import { cn } from "@/lib/utils";
import { AccessoriesPanel } from "./panels/AccessoriesPanel";
import { CopPanel } from "./panels/CopPanel";
import { DoorsPanel } from "./panels/DoorsPanel";
import { EngineeringPanel, EngineeringPill } from "./panels/EngineeringPanel";
import { FinishPanel } from "./panels/FinishPanel";
import { LayoutPanel } from "./panels/LayoutPanel";
import { LightingSection } from "./panels/LightingSection";
import { ReferencesPanel } from "./panels/ReferencesPanel";
import { SizePanel } from "./panels/SizePanel";
import { WallsPanel } from "./panels/WallsPanel";
import { LandingPanel } from "./panels/LandingPanel";
import { CeilingProSection, FloorProSection } from "./panels/SurfaceProSections";
import { toolDef } from "./tools";
import { CompliancePanel } from "./ease/CompliancePanel";
import { NextSteps, PanelTip } from "./ease/Guidance";

/** The panel for one tool. */
function ToolPanel({ tool }: { tool: StudioTool }) {
  switch (tool) {
    case "references":
      return <ReferencesPanel />;
    case "size":
      return <SizePanel />;
    case "doors":
      return <DoorsPanel />;
    case "walls":
      return <WallsPanel />;
    case "ceiling":
      return (
        <div className="space-y-6">
          <FinishPanel slot="CEILING" />
          <LightingSection />
          <CeilingProSection />
        </div>
      );
    case "floor":
      return (
        <div className="space-y-6">
          <FinishPanel slot="FLOOR" />
          <FloorProSection />
        </div>
      );
    case "cop":
      return <CopPanel />;
    case "accessories":
      return <AccessoriesPanel />;
    case "layout":
      return <LayoutPanel />;
    case "compliance":
      return <CompliancePanel />;
    case "landing":
      return <LandingPanel />;
    case "engineering":
      return <EngineeringPanel />;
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
  const pro = useStudioUiStore((s) => s.mode === "pro");
  // Simple mode never shows the Pro-only engineering tool.
  const active = !pro && toolDef(tool).pro ? "references" : tool;
  const def = toolDef(active);

  return (
    <aside aria-labelledby="studio-inspector-title" className={cn("flex flex-col bg-card", className)}>
      {/* Phones: the active tool chip above already names the panel, so the title, hint and
          chevron are screen-reader only there and the controls start right under the chips. */}
      <header className="sticky top-0 z-10 border-b border-border bg-card px-5 pt-4 pb-3.5 max-lg:sr-only">
        <h2 id="studio-inspector-title" className="text-base font-semibold tracking-tight text-foreground">
          {t(def.label)}
        </h2>
        <div className="flex items-start gap-1">
          <p
            id="studio-inspector-hint"
            className="mt-0.5 min-w-0 flex-1 text-xs leading-relaxed text-muted-foreground"
          >
            {t(def.hint)}
          </p>
        </div>
      </header>
      {/* Simple mode: the always-visible steps, and a tip on top of the panel (components/studio/ease). */}
      {!pro && <NextSteps />}
      <div className="flex-1 p-5 max-lg:p-4 max-lg:pb-[calc(1rem+env(safe-area-inset-bottom))]">
        {!pro && <PanelTip key={"tip-" + active} tool={active} />}
        {/* Keyed so a panel's local state (a custom load field, a style filter) resets per tool. */}
        <ToolPanel key={active} tool={active} />
      </div>
      {!pro && (
        <footer className="sticky bottom-0 z-10 border-t border-border bg-card/95 px-5 py-3 backdrop-blur max-lg:px-4 max-lg:py-2 max-lg:pb-[max(env(safe-area-inset-bottom),0.5rem)]">
          <EngineeringPill />
        </footer>
      )}
    </aside>
  );
}
