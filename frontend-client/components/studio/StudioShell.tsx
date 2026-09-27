"use client";

import { useEffect, useRef } from "react";
import type { Cabin3DHandle } from "@/components/cabin/Cabin3DView";
import { useCabinDesignStore } from "@/lib/store/cabinDesign.store";
import { useStudioUiStore } from "@/lib/store/studioUi.store";
import { cn } from "@/lib/utils";
import { Inspector } from "./Inspector";
import { StatusBar } from "./StatusBar";
import { StudioCanvas } from "./StudioCanvas";
import { StudioTopBar } from "./StudioTopBar";
import { ToolRail } from "./ToolRail";

export interface StudioShellProps {
  /** A shared design: view only — no tools, no inspector, no editing. */
  readOnly?: boolean;
}

/** True when a key press belongs to a text field, not to the studio. */
function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || !!target.closest("input, textarea, select, [contenteditable='true']");
}

/**
 * The Montra Cabin Studio workspace: top bar · tool rail · canvas · inspector ·
 * status bar. Desktop is a full-viewport app shell; below `lg` the canvas sits
 * on top, the rail becomes a chip strip and the inspector follows, all in one
 * scrolling column.
 */
export function StudioShell({ readOnly = false }: StudioShellProps) {
  const view3d = useRef<Cabin3DHandle>(null);
  const pro = useStudioUiStore((s) => s.mode === "pro");

  useEffect(() => {
    const s = useCabinDesignStore.getState();
    if (!s.catalog) void s.loadCatalog();
    if (!s.models) void s.loadModels();
    void s.loadProfiles();
  }, []);

  useEffect(() => {
    if (readOnly) return;
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || isTyping(e.target)) return;
      const key = e.key.toLowerCase();
      const store = useCabinDesignStore.getState();
      if (key === "z" && !e.shiftKey) {
        e.preventDefault();
        store.undo();
      } else if ((key === "z" && e.shiftKey) || (key === "y" && !e.shiftKey)) {
        e.preventDefault();
        store.redo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [readOnly]);

  return (
    <div className="fixed inset-0 flex flex-col bg-background text-foreground">
      <StudioTopBar readOnly={readOnly} />

      <div
        className={cn(
          "flex min-h-0 flex-1 flex-col overflow-y-auto",
          "lg:grid lg:overflow-hidden",
          readOnly ? "lg:grid-cols-1" : "lg:grid-cols-[64px_minmax(0,1fr)_360px]",
        )}
      >
        {!readOnly && <ToolRail className="order-2 shrink-0 lg:order-none" />}
        <StudioCanvas
          viewRef={view3d}
          readOnly={readOnly}
          className="order-1 h-[55vh] shrink-0 lg:order-none lg:h-auto lg:min-h-0"
        />
        {!readOnly && (
          <Inspector className="order-3 lg:order-none lg:min-h-0 lg:overflow-y-auto lg:border-s lg:border-border" />
        )}
      </div>

      {pro && !readOnly && <StatusBar />}
    </div>
  );
}
