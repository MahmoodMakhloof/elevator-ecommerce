"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Eye } from "lucide-react";
import { useStudioText } from "@/lib/cabin/studio-i18n";
import type { Cabin3DHandle } from "@/components/cabin/Cabin3DView";
import { useCabinDesignStore } from "@/lib/store/cabinDesign.store";
import { useStudioUiStore } from "@/lib/store/studioUi.store";
import { cn } from "@/lib/utils";
import { Inspector } from "./Inspector";
import { StartScreen } from "./StartScreen";
import { SheetStatus, StatusBar } from "./StatusBar";
import { StudioSheet, useCompactLayout, useViewportHeight } from "./StudioSheet";
import { HALF, PEEK, snapHeights, type SheetSnap } from "@/lib/studio/sheet-snap";
import { StudioCanvas } from "./StudioCanvas";
import { QuickEditor } from "./quick/QuickEditor";
import { StudioTopBar } from "./StudioTopBar";
import { ToolRail } from "./ToolRail";
import { MontraMark } from "@/components/brand/MontraLogo";
import { useStoresHydrated } from "./useStoresHydrated";
import { AuthGateDialog } from "./AuthGateDialog";
import { ShareDialog } from "./ShareDialog";
import { openSheetTab, useStudioExport } from "./ExportMenu";
import { saveLook } from "@/lib/cabin/design-look";
import { authDecision, designHash } from "@/lib/cabin/saved-designs";
import { useAuthStore } from "@/lib/store/auth.store";
import { StudioOrderContext, useStudioActions, type SharedLink } from "./useStudioActions";
import { useInMontraApp } from "@/lib/studio/app-bridge";
import { EaseLayer } from "./ease/EaseLayer";
import { useImmersiveStore } from "@/lib/cabin/three/immersive.store";

export interface StudioShellProps {
  /** A shared design: view only — no tools, no inspector, no editing, no price. */
  readOnly?: boolean;
  /** Read-only only: turns the shared design into the visitor's own copy. */
  onOpenCopy?: () => void;
  /** Where the sign-in gate returns to (default: the studio). */
  gateBackTo?: string;
}

/** The phone's quick editor: title, one row of finishes and, but for the floor, one row of actions. */
const quickStripPx = (key: string | undefined) => (key === "FLOOR" ? 176 : 240);

/** True when a key press belongs to a text field, not to the studio. */
function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || !!target.closest("input, textarea, select, [contenteditable='true']");
}

/**
 * The Montra Cabin Studio workspace: top bar · tool rail · canvas · inspector ·
 * status bar. Desktop is a full-viewport app shell (a three-column grid).
 * Below `lg` (phones, and the customer app's WebView): one slim top row, the
 * canvas on top with a single toolbar (MobileCanvasToolbar), and the editor in
 * a bottom sheet (StudioSheet: chips / half / full) holding the status line,
 * the tool chips and the inspector. The canvas is sized to the space above the
 * sheet's settled peek/half height, so the cabin stays centred in what shows.
 *
 * The workspace reads persisted state (mode, the saved design), which only
 * exists on the client. Until both stores have rehydrated — on the server and
 * during hydration — a static skeleton of the same layout renders instead, so
 * server and client markup always agree.
 */
export function StudioShell(props: StudioShellProps) {
  const hydrated = useStoresHydrated();
  return hydrated ? <StudioWorkspace {...props} /> : <StudioSkeleton readOnly={props.readOnly} />;
}

/** Bar placeholder: a quiet token block. */
function Bone({ className }: { className?: string }) {
  return <span aria-hidden className={cn("block animate-pulse rounded-md bg-muted", className)} />;
}

/** The shell's layout with no persisted values: what the server sends. */
export function StudioSkeleton({ readOnly = false }: { readOnly?: boolean }) {
  return (
    <div className="fixed inset-0 flex flex-col bg-background text-foreground" aria-busy="true">
      <div className="flex h-14 shrink-0 items-center gap-3 border-b border-border bg-card px-3 max-lg:h-12 max-lg:px-2 lg:px-4">
        <MontraMark className="h-6" />
        <Bone className="h-9 w-14 lg:w-32" />
        <Bone className="h-9 w-28" />
        <span className="flex-1" />
        <Bone className="h-9 w-28 rounded-full" />
        <Bone className="hidden h-9 w-20 lg:block" />
      </div>
      <div
        className={cn(
          "flex min-h-0 flex-1 flex-col overflow-hidden",
          "lg:grid",
          readOnly ? "lg:grid-cols-1" : "lg:grid-cols-[88px_minmax(0,1fr)_360px]",
        )}
      >
        {!readOnly && (
          <div className="order-2 flex h-[70px] shrink-0 gap-1 border-y border-border bg-card px-2 py-1.5 max-lg:hidden lg:order-none lg:h-auto lg:flex-col lg:items-center lg:gap-1.5 lg:border-y-0 lg:border-e lg:py-3">
            {Array.from({ length: 8 }, (_, i) => (
              <Bone key={i} className="h-14 w-16 shrink-0 lg:h-13 lg:w-20" />
            ))}
          </div>
        )}
        <div className={cn("order-1 bg-surface lg:order-none lg:h-auto", readOnly ? "flex-1" : "min-h-[140px] flex-1 lg:flex-none")} />
        {!readOnly && (
          // Phones: the sheet at its peek height, its tabs as chips.
          <div className="order-3 bg-card max-lg:h-[132px] max-lg:shrink-0 max-lg:rounded-t-sheet max-lg:shadow-3 lg:order-none lg:flex-1 lg:border-s lg:border-border">
            <div className="flex gap-2 px-4 pt-6 pb-2 lg:hidden">
              {Array.from({ length: 4 }, (_, i) => (
                <Bone key={i} className="h-11 w-24 shrink-0 rounded-full" />
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/** The shared view's notice: what this is, and how to make it your own. */
function SharedBanner() {
  const t = useStudioText();
  const name = useCabinDesignStore((s) => s.designName);
  return (
    <div
      role="status"
      className="flex shrink-0 items-center gap-2.5 border-b border-border bg-surface px-3 py-2 text-sm lg:px-4"
    >
      <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-electric/10 text-electric">
        <Eye className="size-3.5" aria-hidden />
      </span>
      <span className="shrink-0 font-semibold text-foreground">{t("shared.banner")}</span>
      {/* Below lg the top bar has no room for the name, so the banner carries it. */}
      <span className="min-w-0 truncate text-muted-foreground lg:hidden">{name || t("design.untitled")}</span>
      <span className="truncate text-muted-foreground max-lg:hidden">{t("shared.bannerHint")}</span>
    </div>
  );
}

function StudioWorkspace({ readOnly = false, onOpenCopy, gateBackTo }: StudioShellProps) {
  const view3d = useRef<Cabin3DHandle>(null);
  const t = useStudioText();
  const router = useRouter();
  const [shareLink, setShareLink] = useState<SharedLink | null>(null);
  const pro = useStudioUiStore((s) => s.mode === "pro");
  const onboarded = useStudioUiStore((s) => s.onboarded);
  const startDismissed = useStudioUiStore((s) => s.startDismissed);
  const showStart = !readOnly && !pro && !onboarded && !startDismissed;
  const workspace = useRef<HTMLDivElement>(null);
  const startWasShown = useRef(showStart);
  // When the start screen closes, focus would otherwise fall to <body>: hand it
  // to the active tool-rail button (or the canvas when there is no rail).
  useEffect(() => {
    if (startWasShown.current && !showStart) {
      const root = workspace.current;
      const target =
        root?.querySelector<HTMLElement>("[data-studio-rail] button[aria-pressed='true']") ??
        root?.querySelector<HTMLElement>("[data-studio-canvas]");
      target?.focus();
    }
    startWasShown.current = showStart;
  }, [showStart]);
  // Phones: the editor sheet's snap and the canvas above it.
  const compact = useCompactLayout();
  const viewportH = useViewportHeight();
  const heights = useMemo(() => snapHeights(viewportH), [viewportH]);
  // At rest the sheet is only its chips, so the cabin has the screen; asking for a panel brings it to half
  // (adjusted during render, React's pattern for state that follows other state).
  const panelAsks = useStudioUiStore((s) => s.panelAsks);
  const [seenAsks, setSeenAsks] = useState(0);
  const [snap, setSnap] = useState<SheetSnap>(PEEK);
  if (seenAsks !== panelAsks) {
    setSeenAsks(panelAsks);
    if (snap === PEEK) setSnap(HALF);
  }
  const sheetLayout = compact && !readOnly;
  // A tapped part: its short editor takes the sheet's place, and the sheet rests again after it.
  const quickKey = useStudioUiStore((s) => s.quick?.key);
  const quickOpen = !!quickKey && sheetLayout;
  const stripPx = quickStripPx(quickKey);
  const [wasQuick, setWasQuick] = useState(false);
  if (wasQuick !== quickOpen) {
    setWasQuick(quickOpen);
    if (quickOpen) setSnap(PEEK);
  }
  const actions = useStudioActions();
  const { save, requireAuth, orderInApp } = actions;
  const inApp = useInMontraApp();
  // Inside the Montra app, Order saves and hands the design to the app; on the website it opens the review,
  // with a picture of the cabin as it stands.
  const order = useCallback(() => {
    if (inApp) return void orderInApp();
    saveLook(designHash(useCabinDesignStore.getState().buildInput(), ""), view3d.current?.snapshot({ width: 960, height: 720, walls: "xray" }));
    router.push("/design-cabin/review");
  }, [inApp, orderInApp, router]);
  const exporter = useStudioExport(view3d);
  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  }, [save]);

  useEffect(() => {
    const s = useCabinDesignStore.getState();
    if (!s.catalog) void s.loadCatalog();
    if (!s.models) void s.loadModels();
    void s.loadProfiles();
  }, []);

  useEffect(() => {
    if (readOnly) return;
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === "s" && !e.shiftKey) {
        // Save to the account instead of the browser's "save page" — but not
        // from behind the start screen, where there is nothing to save yet.
        e.preventDefault();
        if (!showStart) void saveRef.current();
        return;
      }
      if (isTyping(e.target)) return;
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
  }, [readOnly, showStart]);

  return (
    <StudioOrderContext.Provider value={order}>
      <div className="fixed inset-0 flex flex-col bg-background text-foreground">
        <StudioTopBar
          readOnly={readOnly}
          onSave={() => void save()}
          saving={actions.saving}
          sharing={actions.sharing}
          onShare={() => void actions.share().then((link) => link && setShareLink(link))}
          onOpenCopy={onOpenCopy}
          // The continuation runs once signed in, even after a pending session check.
          onExport={(kind) => {
            // The spec sheet's tab must open inside this click (Safari blocks a
            // popup opened after an await), so open it now when export is allowed.
            const auth = useAuthStore.getState();
            // The Montra app's WebView has no blank tabs: there the sheet opens in this tab instead.
            const tab =
              kind === "pdf" && !inApp && authDecision(auth.sessionState, !!auth.user) === "allow"
                ? openSheetTab(t("export.preparing"))
                : null;
            requireAuth("export", () => void exporter.run(kind, tab));
          }}
          exportBusy={exporter.busy}
        />

        {readOnly && <SharedBanner />}

        <div className="relative flex min-h-0 flex-1 flex-col">
          <div
            ref={workspace}
            // The start screen covers the workspace; nothing behind it is reachable until it closes.
            inert={showStart || undefined}
            // The canvas fills what the sheet leaves at its settled peek/half height (full covers it on purpose).
            style={sheetLayout ? ({ "--studio-sheet": `${quickOpen ? stripPx : heights[Math.min(snap, 1)]}px` } as React.CSSProperties) : undefined}
            className={cn(
              // Phones: the 3D view stays on screen above the editor sheet, so every change is seen as it is made.
              "relative flex min-h-0 flex-1 flex-col overflow-hidden max-lg:bg-surface",
              "lg:grid",
              readOnly ? "lg:grid-cols-1" : "lg:grid-cols-[88px_minmax(0,1fr)_360px]",
            )}
          >
            <StudioCanvas
              viewRef={view3d}
              readOnly={readOnly}
              defer3D={showStart}
              sheetOpen={sheetLayout && snap !== PEEK}
              onPhoto={() => requireAuth("export", () => useImmersiveStore.getState().setPhotoOpen(true))}
              onRequestShareLink={readOnly ? undefined : async () => (await actions.share())?.url ?? null}
              className={cn(
                "lg:h-auto lg:min-h-0",
                // Nothing follows the canvas in a shared view: let it fill the screen.
                readOnly
                  ? "min-h-[320px] flex-1"
                  : "h-[calc(100%-var(--studio-sheet,50dvh))] min-h-[140px] shrink-0 lg:col-start-2 lg:row-start-1",
              )}
            />
            {quickOpen && <QuickEditor compact style={{ height: stripPx }} />}
            {!readOnly && !quickOpen && (
              <StudioSheet
                compact={sheetLayout}
                snap={snap}
                onSnap={setSnap}
                heights={heights}
                status={<SheetStatus className="mt-1 h-6" />}
              >
                {/* Desktop: the grid's first and last columns (the sheet is display: contents there). */}
                <ToolRail className="shrink-0 lg:col-start-1 lg:row-start-1" />
                <Inspector className="max-lg:[[data-studio-sheet=peek]:not([data-drag])_&]:invisible min-h-0 flex-1 overflow-y-auto overscroll-contain lg:col-start-3 lg:row-start-1 lg:border-s lg:border-border" />
              </StudioSheet>
            )}
          </div>
          {showStart && <StartScreen />}
        </div>

        {/* Phones: the status sits in the editor sheet's header instead (SheetStatus). */}
        {pro && !readOnly && <StatusBar className="max-lg:hidden" />}

        <AuthGateDialog
          open={actions.gate.open}
          reason={actions.gate.reason}
          onClose={actions.gate.close}
          backTo={gateBackTo}
        />
        {!readOnly && <ShareDialog link={shareLink} onClose={() => setShareLink(null)} />}
        {/* Shortcuts, command palette, tour, compare, canvas toolbar (components/studio/ease). */}
        {!readOnly && <EaseLayer onSave={() => void save()} />}
      </div>
    </StudioOrderContext.Provider>
  );
}
