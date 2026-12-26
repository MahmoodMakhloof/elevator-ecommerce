"use client";

import dynamic from "next/dynamic";
import { useMemo, useRef, type Ref } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import type { Cabin3DHandle, Cabin3DSelection } from "@/components/cabin/Cabin3DView";
import { CabinDrawing } from "@/components/cabin/CabinDrawing";
import { Button } from "@/components/ui/button";
import { StudioBrandBadge } from "./StudioBrandBadge";
import { StudioPlan } from "./ease/StudioPlan";
import { elevationSheet } from "@/lib/cabin/drawings";
import { COP_WIDTH_MM } from "@/lib/cabin/geometry";
import { quickCardAt } from "@/lib/cabin/quick-parts";
import { useStudioText, type StudioKey } from "@/lib/cabin/studio-i18n";
import type { WallId } from "@/lib/cabin/types";
import { DEFAULT_DOOR_WIDTH, useCabinDesignStore } from "@/lib/store/cabinDesign.store";
import {
  useStudioUiStore,
  type StudioFocusTarget,
  type StudioTool,
  type StudioView,
} from "@/lib/store/studioUi.store";
import { cn } from "@/lib/utils";
import { ImmersiveLayer } from "./immersive/ImmersiveLayer";
import { MobileCanvasToolbar } from "./MobileCanvasToolbar";
import { useImmersiveStore } from "@/lib/cabin/three/immersive.store";
import type { FrameInsets } from "@/lib/cabin/three/camera-fit";
import { useCompactLayout } from "./StudioSheet";
import { dotAt, dotPositions } from "./quick/dots";
import { EditPoints } from "./quick/EditPoints";
import { QuickEditor } from "./quick/QuickEditor";

/**
 * What floats over the 3D canvas, in CSS px, so the camera frames the cabin in
 * what is left. Phones: the view tabs (top-2 + a 44px bar) and the canvas
 * toolbar (bottom-2 + a 52px bar). Desktop: the view tabs and the camera pill.
 */
const PHONE_INSETS: FrameInsets = { top: 56, bottom: 64, left: 12, right: 12 };
const DESKTOP_INSETS: FrameInsets = { top: 52, bottom: 56, left: 16, right: 16 };


function Loading3D() {
  const t = useStudioText();
  return (
    <div className="flex h-full items-center justify-center" aria-busy="true">
      <span className="flex items-center gap-2 rounded-md border border-border bg-card/80 px-3 py-1.5 text-xs font-medium text-muted-foreground">
        <span className="size-2 animate-pulse rounded-full bg-electric" aria-hidden />
        {t("canvas.loading3d")}
      </span>
    </div>
  );
}

const Cabin3DView = dynamic(() => import("@/components/cabin/Cabin3DView"), {
  ssr: false,
  loading: () => <Loading3D />,
});

/** `short`: the phone layout's segmented control (the full name stays the tab's accessible name). */
const VIEWS: Array<{ id: StudioView; label: StudioKey; short: StudioKey; pro?: boolean }> = [
  { id: "3d", label: "view.3d", short: "m.view.3d" },
  { id: "plan", label: "view.top", short: "m.view.top" },
  { id: "front", label: "view.front", short: "m.view.front" },
  { id: "side", label: "view.side", short: "m.view.side" },
  { id: "split", label: "view.split", short: "m.view.split", pro: true },
];

/** What the 3D view outlines: the part the open tool is editing. */
function highlightFor(
  tool: StudioTool,
  wall: string | null,
  focus: StudioFocusTarget | null,
): string | null {
  switch (tool) {
    case "walls":
      return wall ? `WALL:${wall}` : null;
    case "ceiling":
      return "CEILING";
    case "floor":
      return "FLOOR";
    case "cop":
      return "COP";
    case "layout":
      return focus === "MIRROR" || focus === "HANDRAIL" || focus === "FEATURE_PANEL" ? focus : null;
    default:
      return null;
  }
}

/** Studio backdrop: a faint drafting-dot grid under a soft centre light. */
const BACKDROP: React.CSSProperties = {
  backgroundImage:
    "radial-gradient(ellipse 70% 60% at 50% 45%, hsl(var(--card) / 0.75), transparent 75%), radial-gradient(hsl(var(--border-strong) / 0.5) 1px, transparent 1.3px)",
  backgroundSize: "100% 100%, 22px 22px",
  backgroundPosition: "center, center",
};

export interface StudioCanvasProps {
  /** Reaches the 3D view's imperative handle (snapshot for exports). */
  viewRef?: Ref<Cabin3DHandle>;
  readOnly?: boolean;
  className?: string;
  /**
   * The start screen covers the canvas: hold the 3D view back until it closes.
   * Creating the WebGL scene blocks the main thread for seconds on devices without
   * a GPU, which would freeze the start screen right when the visitor reaches for it.
   */
  defer3D?: boolean;
  /** Phones: a panel is open under the canvas (the hint gives the cabin its room). */
  sheetOpen?: boolean;
  /** Photo mode (the shell puts it behind the sign-in gate, like the other exports). */
  onPhoto?: () => void;
  /** A share link for the AR phone hand-off (saving and sharing first). */
  onRequestShareLink?: () => Promise<string | null>;
}

export function StudioCanvas({
  viewRef,
  readOnly = false,
  className,
  defer3D = false,
  sheetOpen = false,
  onPhoto,
  onRequestShareLink,
}: StudioCanvasProps) {
  const t = useStudioText();
  const walkIn = useImmersiveStore((s) => s.walkIn);
  const view = useStudioUiStore((s) => s.view);
  const setView = useStudioUiStore((s) => s.setView);
  const setTool = useStudioUiStore((s) => s.setTool);
  const tool = useStudioUiStore((s) => s.tool);
  const selectedWall = useStudioUiStore((s) => s.selectedWall);
  const focusTarget = useStudioUiStore((s) => s.focus?.target ?? null);
  const quick = useStudioUiStore((s) => (readOnly ? null : s.quick));
  const dots = useStudioUiStore((s) => s.dots);
  const quickSeen = useStudioUiStore((s) => s.quickSeen);
  const section = useRef<HTMLElement>(null);
  const highlight = readOnly ? null : (quick?.key ?? highlightFor(tool, selectedWall, focusTarget));
  const pro = useStudioUiStore((s) => s.mode === "pro");
  const placing = useStudioUiStore((s) => s.placingDoor) && !readOnly;
  const compactLayout = useCompactLayout();
  const setPlacing = useStudioUiStore((s) => s.setPlacingDoor);

  const elevatorType = useCabinDesignStore((s) => s.elevatorType);
  const dimensions = useCabinDesignStore((s) => s.dimensions);
  const doors = useCabinDesignStore((s) => s.doors);
  const cop = useCabinDesignStore((s) => s.cop);
  const selectedDoorId = useCabinDesignStore((s) => s.selectedDoorId);
  const selectDoor = useCabinDesignStore((s) => s.selectDoor);
  const addDoorAt = useCabinDesignStore((s) => s.addDoorAt);
  const catalogError = useCabinDesignStore((s) => s.catalogError);
  const loadCatalog = useCabinDesignStore((s) => s.loadCatalog);

  const doorWidth = useCabinDesignStore((s) => s.profile().defaults.doorWidthMm);

  const rawLayout = useCabinDesignStore((s) => s.layout);
  const selections = useCabinDesignStore((s) => s.selections);
  const catalog = useCabinDesignStore((s) => s.catalog);
  const drawingInput = useMemo(
    () => ({
      elevatorType,
      dimensions,
      doors,
      cop,
      copWidthMm: COP_WIDTH_MM,
      layout: useCabinDesignStore.getState().drawnLayout(),
    }),
    // The layout follows all of these, so they are its dependencies too.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [elevatorType, dimensions, doors, cop, rawLayout, selections, catalog],
  );
  const front = useMemo(() => elevationSheet(drawingInput, "FRONT"), [drawingInput]);
  const side = useMemo(() => elevationSheet(drawingInput, "LEFT"), [drawingInput]);

  /** A tap on a part opens its quick editor beside it (and its full panel behind, on desktop). */
  const pick = (key: string, at: { x: number; y: number } | undefined, index = 0) => {
    if (readOnly) return;
    if (key.startsWith("DOOR:")) selectDoor(key.slice(5));
    const frame = section.current?.getBoundingClientRect();
    const canvas = section.current?.querySelector("canvas")?.getBoundingClientRect();
    // The split view's 3D half sits beside the plan: the card is placed in the whole canvas.
    const spot = at && frame && canvas ? quickCardAt({ x: at.x + canvas.left - frame.left, y: at.y + canvas.top - frame.top }, frame, getComputedStyle(section.current!).direction === "rtl") : null;
    // Tapped again, a part keeps its card where it is.
    const open = useStudioUiStore.getState().quick;
    useStudioUiStore.getState().openQuick(key, { index, at: open?.x != null && open.y != null && open.key === key ? { x: open.x, y: open.y } : spot });
  };
  const onSelect3D = (target: Cabin3DSelection, at: { x: number; y: number }) => {
    const key = target.kind === "door" ? `DOOR:${target.id}` : target.slot === "WALL" && target.wall ? `WALL:${target.wall}` : target.slot;
    pick(key, at, target.kind === "surface" ? target.index : 0);
  };

  /** A placement click (3D or plan): `offset` is the new door's start. Placing ends once it lands. */
  const placeDoor = (wall: WallId, offset: number) => {
    if (readOnly) return;
    if (addDoorAt(wall, offset)) {
      setPlacing(false);
      setTool("doors");
    }
  };

  const active = view === "split" && !pro ? "3d" : view;

  // No WebGL: move to the Top view once, so the first thing shown is a working
  // plan rather than an apology. Choosing 3D again after that shows the notice.
  const fellBack = useRef(false);
  const onUnavailable = () => {
    if (fellBack.current) return;
    fellBack.current = true;
    const current = useStudioUiStore.getState().view;
    if (current === "3d" || current === "split") setView("plan");
  };

  const hint = dots && !readOnly && !placing && !walkIn && active === "3d" && !defer3D && !quickSeen && !(compactLayout && sheetOpen);
  const insets = compactLayout ? PHONE_INSETS : DESKTOP_INSETS;
  const showDots = dots && !readOnly && !placing && !walkIn && (active === "3d" || active === "split");
  const three = (
    <Cabin3DView
      ref={viewRef}
      compact
      className="h-full bg-transparent"
      addMode={placing}
      highlight={highlight}
      hover={!readOnly}
      // The 3D view offsets by the passenger default width; re-centre for this type's door.
      onPlaceDoor={(wall, offset) => placeDoor(wall, offset + DEFAULT_DOOR_WIDTH / 2 - doorWidth / 2)}
      onSelect={onSelect3D}
      onMiss={() => useStudioUiStore.getState().closeQuick()}
      partAt={showDots ? dotAt : undefined}
      draggable={!readOnly}
      onUnavailable={onUnavailable}
      landing={!readOnly && tool === "landing"}
      // The hint has its own line under the cabin.
      frameInsets={hint ? { ...insets, bottom: insets.bottom + 40 } : insets}
      // Phones: the camera toggles live in MobileCanvasToolbar; the hint clears the view switch.
      toolbarClassName="max-lg:hidden"
      hintClassName="max-lg:top-14"
    />
  );

  const plan = (
    <div className="flex h-full min-h-0 items-center justify-center p-6 pt-16 text-foreground max-lg:px-4 max-lg:pb-16 lg:p-10 lg:pt-16">
      {/* The interactive plan: fixtures, click-a-wall, keyboard and measurements (components/studio/ease). */}
      <StudioPlan
        readOnly={readOnly}
        // The plan reports the tap point: centre the new door on it.
        onPlaceDoor={(wall, offset) => placeDoor(wall, offset - doorWidth / 2)}
      />
    </div>
  );

  const drawing = (sheet: typeof front, label: StudioKey) => (
    <figure className="flex h-full min-h-0 flex-col items-center justify-center gap-3 p-6 pt-16 max-lg:px-4 max-lg:pb-16 lg:p-12 lg:pt-20">
      <CabinDrawing sheet={sheet} highlightDoorId={selectedDoorId} className="min-h-0 w-full flex-1 text-foreground/85" />
      <figcaption className="text-[13px] font-medium text-text-muted">
        {t(label)}
      </figcaption>
    </figure>
  );

  return (
    <section
      ref={section}
      data-studio-canvas
      // Programmatic focus target only (e.g. when the start screen closes).
      tabIndex={-1}
      aria-label={t(VIEWS.find((v) => v.id === active)!.label)}
      className={cn("relative isolate overflow-hidden bg-surface focus:outline-none", className)}
      style={BACKDROP}
    >
      {/* the active view */}
      <div className="absolute inset-0">
        {active === "3d" && !defer3D && (
          <>
            {three}
            {showDots && <EditPoints onPick={(key) => pick(key, dotPositions.get(key))} />}
          </>
        )}
        {active === "plan" && plan}
        {active === "front" && drawing(front, "view.front")}
        {active === "side" && drawing(side, "view.side")}
        {active === "split" && (
          <div className="grid h-full grid-cols-2">
            <div className="relative min-w-0 border-e border-border">
              {three}
              {showDots && <EditPoints onPick={(key) => pick(key, dotPositions.get(key))} />}
            </div>
            <div className="relative min-w-0">{plan}</div>
          </div>
        )}
      </div>

      {/* Montra badge: screenshots of the studio and of shared designs carry the name (desktop; phones keep the canvas clear). */}
      <StudioBrandBadge className="max-lg:hidden" />

      {/* Walk-in, photo mode and AR (components/studio/immersive). */}
      <ImmersiveLayer
        showControls={active === "3d" && !defer3D}
        readOnly={readOnly}
        onPhoto={onPhoto}
        onRequestShareLink={onRequestShareLink}
      />

      {/* Phones: one toolbar for the camera, photo and the rest (in its «المزيد» sheet). */}
      <MobileCanvasToolbar show3d={active === "3d" && !defer3D} readOnly={readOnly} onPhoto={onPhoto} />

      {/* view tabs (out of the way while standing inside the car). Phones: a compact segmented control in the top start corner. */}
      <div
        className={cn(
          // Wide canvases: one row with walk-in, photo and AR at its other end, so nothing lies over the cabin.
          "pointer-events-none absolute inset-x-0 top-3 flex justify-center px-3 xl:justify-end max-lg:top-2 max-lg:justify-start max-lg:px-2",
          walkIn && "hidden",
        )}
      >
        <div
          role="tablist"
          aria-label={t("studio.views")}
          className="pointer-events-auto flex max-w-full items-center gap-0.5 overflow-x-auto rounded-lg border border-border bg-card/90 p-1 shadow-xs backdrop-blur [scrollbar-width:none] max-lg:rounded-full max-lg:border-0 max-lg:shadow-2"
        >
          {VIEWS.filter((v) => !v.pro || pro).map((v) => {
            const on = active === v.id;
            return (
              <button
                key={v.id}
                type="button"
                role="tab"
                aria-selected={on}
                aria-label={t(v.label)}
                onClick={() => setView(v.id)}
                className={cn(
                  "h-7 shrink-0 whitespace-nowrap rounded-md px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  // Phones: a 36px pill; with the bar's padding its touch area is 44px tall.
                  "max-lg:relative max-lg:h-9 max-lg:rounded-full max-lg:after:absolute max-lg:after:-inset-y-1 max-lg:after:inset-x-0",
                  on ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                <span className="max-lg:hidden">{t(v.label)}</span>
                <span className="lg:hidden">{t(v.short)}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Until the first tap on a part: what the dots are for. */}
      {hint && (
        <p
          data-quick-hint
          className="pointer-events-none absolute inset-x-0 bottom-16 mx-auto w-fit max-w-[calc(100%-1.5rem)] rounded-full bg-foreground/85 px-4 py-1.5 text-center text-xs font-medium text-background"
        >
          {t("quick.hint")}
        </p>
      )}

      {/* Desktop: the tapped part's editor, beside it (phones: a strip in the sheet's place, see StudioShell). */}
      {quick && !compactLayout && (
        <QuickEditor
          compact={false}
          style={quick.x !== null && quick.y !== null ? { left: quick.x, top: quick.y, maxHeight: `calc(100% - ${quick.y + 12}px)` } : undefined}
          className={quick.x === null ? "end-3 top-14" : undefined}
        />
      )}

      {/* The 3D view shows its own placement hint; the plan needs one too. */}
      {placing && active === "plan" && (
        <p className="pointer-events-none absolute inset-x-0 top-14 mx-auto w-fit max-w-[calc(100%-1.5rem)] rounded-md bg-foreground/85 px-3 py-1 text-center text-xs font-medium text-background">
          {t("doors.placing")}
        </p>
      )}

      {catalogError && (
        <div
          role="alert"
          className="absolute inset-x-3 top-14 mx-auto flex w-fit max-w-[calc(100%-1.5rem)] items-center gap-2 rounded-md border border-destructive/30 bg-destructive-soft px-3 py-2 text-xs text-destructive"
        >
          <AlertTriangle className="size-4 shrink-0" aria-hidden />
          <span>{t("canvas.catalogError")}</span>
          <Button variant="ghost" size="sm" className="h-9 px-3 text-xs" onClick={() => void loadCatalog()}>
            <RefreshCw className="size-3.5" />
            {t("action.retry")}
          </Button>
        </div>
      )}
    </section>
  );
}
