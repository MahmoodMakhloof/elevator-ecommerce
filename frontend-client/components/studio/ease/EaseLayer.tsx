"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowLeftRight, Keyboard, MousePointerClick, Search } from "lucide-react";
import { toast } from "sonner";
import { useStudioText } from "@/lib/cabin/studio-i18n";
import type { CabinLayout } from "@/lib/cabin/layout";
import { useCabinDesignStore } from "@/lib/store/cabinDesign.store";
import { duplicateDesign } from "@/lib/store/designTransactions";
import { useStudioEaseStore } from "@/lib/store/studioEase.store";
import { useStudioUiStore, type StudioView } from "@/lib/store/studioUi.store";
import { cn } from "@/lib/utils";
import { fill } from "../tools";
import { CoachTour } from "./CoachTour";
import { CommandPalette } from "./CommandPalette";
import { CompareDialog, currentDiffDesign } from "./CompareDialog";
import { CompliancePill } from "./CompliancePanel";
import { ShortcutsSheet } from "./ShortcutsSheet";

/* ------------------------------------------------------------ shortcut hooks */

type ShortcutHandler = () => boolean | void;
const handlers: Partial<Record<"walk", ShortcutHandler>> = {};

/**
 * Lets another part of the studio answer a shortcut (the walk-in view
 * registers `walk` for W). Returns the unregister function.
 */
export function registerStudioShortcut(name: "walk", handler: ShortcutHandler): () => void {
  handlers[name] = handler;
  return () => {
    if (handlers[name] === handler) delete handlers[name];
  };
}

const VIEW_KEYS: StudioView[] = ["3d", "plan", "front", "side", "split"];

/** True when a key press belongs to a text field or an open menu/dialog, not to the studio. */
function busyTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    !!target.closest("input, textarea, select, [contenteditable='true'], [role='listbox'], [role='menu'], [role='dialog'], [role='combobox']")
  );
}

/** Every finish id a design uses: selections plus the per-wall / door / skirting / panel finishes. */
export function finishIdsOf(selections: Record<string, string[]>, layout: CabinLayout | null): string[] {
  const ids = Object.values(selections).flat();
  if (layout) {
    for (const w of Object.values(layout.walls ?? {})) {
      if (w?.optionId) ids.push(w.optionId);
      if (w?.split?.lowerOptionId) ids.push(w.split.lowerOptionId);
    }
    if (layout.doorFinishOptionId) ids.push(layout.doorFinishOptionId);
    if (layout.skirtingOptionId) ids.push(layout.skirtingOptionId);
    if (layout.featurePanel?.optionId) ids.push(layout.featurePanel.optionId);
  }
  return ids;
}

/**
 * The studio's ease-of-use layer, mounted once by the shell: global shortcuts,
 * the command palette, shortcuts sheet and compare dialog, the first-visit
 * tour, the canvas toolbar, and the small recorders behind "recently used",
 * the steps checklist and "compare with saved". Renders nothing in a shared
 * (read-only) view.
 */
export function EaseLayer({ onSave, readOnly = false }: { onSave: () => void; readOnly?: boolean }) {
  const t = useStudioText();
  const pro = useStudioUiStore((s) => s.mode === "pro");
  const onboarded = useStudioUiStore((s) => s.onboarded);
  const startDismissed = useStudioUiStore((s) => s.startDismissed);
  const showStart = !readOnly && !pro && !onboarded && !startDismissed;
  const tourDone = useStudioEaseStore((s) => s.tourDone);
  const tourRun = useStudioEaseStore((s) => s.tourRun);
  const [touring, setTouring] = useState(false);
  const saveRef = useRef(onSave);
  useEffect(() => {
    saveRef.current = onSave;
  }, [onSave]);

  // The tour: right after a first visit's start screen closes, or on request
  // (adjusted during render, React's pattern for state that follows other state).
  const [prevShowStart, setPrevShowStart] = useState(showStart);
  if (prevShowStart !== showStart) {
    setPrevShowStart(showStart);
    // Only for a beginner who went through the start screen in Simple — not a
    // `?mode=pro` / `?tool=` deep link, where the start screen never really showed.
    const deepLink = /[?&](mode|tool)=/.test(window.location.search);
    if (prevShowStart && !showStart && !tourDone && !pro && !deepLink) setTouring(true);
  }
  const [seenRun, setSeenRun] = useState(tourRun);
  if (seenRun !== tourRun) {
    setSeenRun(tourRun);
    setTouring(true);
  }
  const endTour = () => {
    setTouring(false);
    useStudioEaseStore.getState().setTourDone(true);
  };

  // Recorders.
  useEffect(() => {
    if (readOnly) return;
    const ease = useStudioEaseStore.getState;
    const offDesign = useCabinDesignStore.subscribe((s, prev) => {
      // A new design (scratch, a loaded one): its checklist starts over.
      if (s.designEpoch !== prev.designEpoch) ease().resetVisited();
      // A user edit: remember the finishes it brought in.
      // (Not undo/redo — those leave a redo stack — and not the catalog's own defaults on a fresh design.)
      if ((s.selections !== prev.selections || s.layout !== prev.layout) && s.edited && s.future.length === 0) {
        const before = new Set(finishIdsOf(prev.selections, prev.layout));
        const added = finishIdsOf(s.selections, s.layout).filter((id) => !before.has(id));
        if (added.length) ease().pushRecent(added);
      }
      // A save: keep a copy to compare against.
      if (s.savedHash && s.savedHash !== prev.savedHash && s.savedDesignId) {
        ease().setLastSaved({ id: s.savedDesignId, design: currentDiffDesign(), at: Date.now() });
      }
    });
    const offUi = useStudioUiStore.subscribe((s, prev) => {
      if (s.tool !== prev.tool) ease().markVisited(s.tool);
    });
    return () => {
      offDesign();
      offUi();
    };
  }, [readOnly]);

  // Global shortcuts (Ctrl+S, Ctrl+Z / Ctrl+Shift+Z stay with the shell).
  useEffect(() => {
    if (readOnly) return;
    const onKey = (e: KeyboardEvent) => {
      if (showStart || e.defaultPrevented) return;
      const ease = useStudioEaseStore.getState();
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      if (mod && !e.altKey && key === "k") {
        e.preventDefault();
        ease.setPaletteOpen(!ease.paletteOpen);
        return;
      }
      if (busyTarget(e.target) || ease.paletteOpen || ease.shortcutsOpen || ease.compareOpen) return;
      if (mod && !e.altKey && !e.shiftKey && key === "d") {
        e.preventDefault();
        const name = duplicateDesign(t("keys.copy"));
        toast(fill(t("keys.duplicated"), { name }), { position: "bottom-center" });
        return;
      }
      if (mod || e.altKey) return;
      if (e.key === "?") {
        e.preventDefault();
        ease.setShortcutsOpen(true);
      } else if (/^[1-5]$/.test(e.key)) {
        const view = VIEW_KEYS[Number(e.key) - 1];
        const ui = useStudioUiStore.getState();
        if (view === "split" && ui.mode !== "pro") return;
        e.preventDefault();
        ui.setView(view);
      } else if (key === "w") {
        e.preventDefault();
        const handled = handlers.walk?.();
        if (handled === false || !handlers.walk) toast(t("keys.walkSoon"), { position: "bottom-center" });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [readOnly, showStart, t]);

  // The canvas toolbar goes inside the canvas (so it sits over the view, like the view tabs).
  const [canvas, setCanvas] = useState<Element | null>(null);
  const findCanvas = (el: HTMLElement | null) => {
    if (el && !canvas) setCanvas(document.querySelector("[data-studio-canvas]"));
  };

  if (readOnly) return null;
  return (
    <>
      <span ref={findCanvas} hidden />
      {canvas && createPortal(<CanvasToolbar />, canvas)}
      <CommandPalette onSave={() => saveRef.current()} />
      <ShortcutsSheet />
      <CompareDialog />
      {touring && !showStart && <CoachTour onDone={endTour} />}
    </>
  );
}

/** Bottom-start of the canvas: search, the standards status, compare and shortcuts. */
function CanvasToolbar() {
  const t = useStudioText();
  const saved = useCabinDesignStore((s) => !!s.savedDesignId);
  const ease = useStudioEaseStore.getState();
  const dots = useStudioUiStore((s) => s.dots);
  const setDots = useStudioUiStore((s) => s.setDots);
  const btn =
    "inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-card/90 px-2 text-xs font-medium text-foreground shadow-xs outline-none backdrop-blur transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50";
  return (
    // Desktop only: on phones these live in the canvas toolbar's "More" sheet (MobileCanvasToolbar).
    <div data-studio-canvas-tools className="absolute bottom-3 start-3 z-10 flex items-center gap-1.5 max-lg:hidden">
      <button type="button" className={btn} onClick={() => ease.setPaletteOpen(true)} aria-label={t("palette.title")} title={`${t("palette.title")} (Ctrl K)`}>
          <Search className="size-3.5" aria-hidden />
          <span className="max-sm:hidden">{t("palette.button")}</span>
          <kbd className="rounded border border-border px-1 font-mono text-[9px] text-muted-foreground max-lg:hidden" dir="ltr">
            Ctrl K
          </kbd>
      </button>
      <CompliancePill />
      <button
        type="button"
        className={cn(btn, "px-2")}
        onClick={() => ease.setCompareOpen(true)}
        disabled={!saved}
        aria-label={t("compare.title")}
        title={saved ? t("compare.title") : t("compare.none")}
      >
        <ArrowLeftRight className="size-3.5" aria-hidden />
      </button>
      <button
        type="button"
        className={cn(btn, "px-2", dots && "border-primary text-primary")}
        aria-pressed={dots}
        aria-label={t("quick.dots")}
        title={t("quick.dots")}
        onClick={() => setDots(!dots)}
      >
        <MousePointerClick className="size-3.5" aria-hidden />
      </button>
      <button type="button" className={cn(btn, "px-2")} onClick={() => ease.setShortcutsOpen(true)} aria-label={t("keys.title")} title={`${t("keys.title")} (?)`}>
        <Keyboard className="size-3.5" aria-hidden />
      </button>
    </div>
  );
}
