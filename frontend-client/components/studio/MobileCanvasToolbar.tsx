"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import {
  ArrowLeftRight,
  Box,
  Camera,
  Compass,
  DoorOpen,
  Ellipsis,
  Eye,
  Home,
  Keyboard,
  Layers,
  RotateCcw,
  ScanEye,
  MousePointerClick,
  Search,
  ShieldCheck,
  X,
  type LucideIcon,
} from "lucide-react";
import { useStudioText } from "@/lib/cabin/studio-i18n";
import { useImmersiveStore } from "@/lib/cabin/three/immersive.store";
import { useStudioBridge } from "@/lib/cabin/three/studio-bridge";
import { useViewControls } from "@/lib/cabin/three/view-controls";
import { useCabinDesignStore } from "@/lib/store/cabinDesign.store";
import { useStudioEaseStore } from "@/lib/store/studioEase.store";
import { useStudioUiStore } from "@/lib/store/studioUi.store";
import { cn } from "@/lib/utils";
import { useCompliance } from "./ease/useCompliance";
import { fill } from "./tools";

/** Touch-first devices have no keyboard to take shortcuts from. */
const COARSE = "(pointer: coarse)";
function subscribeCoarse(cb: () => void) {
  const mq = window.matchMedia(COARSE);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}
function useCoarsePointer(): boolean {
  return useSyncExternalStore(subscribeCoarse, () => window.matchMedia(COARSE).matches, () => true);
}

type Icon = LucideIcon;

const ROUND =
  "relative inline-flex size-11 shrink-0 items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40";

function ToolButton({
  icon: I,
  label,
  pressed,
  onClick,
  disabled,
}: {
  icon: Icon;
  label: string;
  pressed?: boolean;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      className={cn(ROUND, pressed ? "bg-primary text-primary-foreground" : "text-foreground hover:bg-muted")}
    >
      <I className="size-5" strokeWidth={1.75} aria-hidden />
    </button>
  );
}

/** One row of the "More" sheet: icon, label, and an optional trailing note. */
function Row({
  icon: I,
  label,
  onClick,
  pressed,
  disabled,
  note,
  tone,
  hint,
}: {
  icon: Icon;
  label: string;
  onClick: () => void;
  pressed?: boolean;
  disabled?: boolean;
  note?: string;
  tone?: "warn" | "fail" | "ok";
  /** A second line under the label (why a row is disabled). */
  hint?: string;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-pressed={pressed}
        className="flex min-h-12 w-full items-center gap-3 rounded-md px-3 text-start text-[15px] font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
      >
        <span
          className={cn(
            "flex size-8 shrink-0 items-center justify-center rounded-sm",
            pressed ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground",
          )}
        >
          <I className="size-5" strokeWidth={1.75} aria-hidden />
        </span>
        <span className="flex min-w-0 flex-1 flex-col py-2">
          <span className="truncate">{label}</span>
          {hint && <span className="text-xs font-normal leading-snug text-muted-foreground">{hint}</span>}
        </span>
        {note && (
          <span
            className={cn(
              "shrink-0 text-xs font-semibold tabular-nums",
              tone === "fail" ? "text-destructive" : tone === "warn" ? "text-warning" : "text-muted-foreground",
            )}
          >
            {note}
          </span>
        )}
      </button>
    </li>
  );
}

export interface MobileCanvasToolbarProps {
  /** The 3D view is the one on screen and running (not a 2D view, not deferred). */
  show3d: boolean;
  readOnly?: boolean;
  /** Photo mode (the shell puts it behind the sign-in gate). */
  onPhoto?: () => void;
}

/**
 * The phone layout's one canvas toolbar (below `lg`): a single pill at the
 * bottom of the canvas with at most five 44px buttons — inside/outside,
 * explode, reset, photo, and «المزيد». Everything else (walk-in, see-through
 * walls, AR, search, standards, compare, shortcuts) sits in the «المزيد»
 * sheet; the standards count shows as a badge on that button. On desktop the
 * canvas keeps its separate controls (Cabin3DView pill, ImmersiveLayer,
 * EaseLayer's toolbar), which are hidden below `lg`.
 */
export function MobileCanvasToolbar({ show3d, readOnly = false, onPhoto }: MobileCanvasToolbarProps) {
  const t = useStudioText();
  const coarse = useCoarsePointer();
  const controls = useViewControls((s) => s.controls);
  const studio = useStudioBridge();
  const walkIn = useImmersiveStore((s) => s.walkIn);
  const saved = useCabinDesignStore((s) => !!s.savedDesignId);
  const focusOn = useStudioUiStore((s) => s.focusOn);
  const dots = useStudioUiStore((s) => s.dots);
  const setDots = useStudioUiStore((s) => s.setDots);
  const checks = useCompliance();
  const [open, setOpen] = useState(false);
  /** An action that opens another dialog runs once this sheet has closed and let go of focus. */
  const pending = useRef<(() => void) | null>(null);

  if (walkIn) return null;
  const has3d = show3d && !!controls && !!studio;
  const issues = readOnly ? 0 : checks.filter((c) => c.status === "warn" || c.status === "fail").length;
  const failures = readOnly ? 0 : checks.filter((c) => c.status === "fail").length;
  const failing = failures > 0;
  const hasMore = has3d || !readOnly;
  if (!has3d && !hasMore) return null;

  const after = (fn: () => void) => () => {
    pending.current = fn;
    setOpen(false);
  };
  const ease = useStudioEaseStore.getState;
  const imm = useImmersiveStore.getState;
  const moreLabel = failing ? fill(t("m.moreIssues"), { n: failures }) : t("m.more");

  return (
    <>
      <div className="pointer-events-none absolute inset-x-0 bottom-2 z-10 flex justify-center px-3 lg:hidden">
        <div
          role="toolbar"
          aria-label={t("m.canvasTools")}
          data-studio-mobile-tools
          className="pointer-events-auto flex items-center gap-2 rounded-full bg-card/90 p-1 shadow-2 backdrop-blur"
        >
          {has3d && controls && (
            <>
              <ToolButton
                icon={controls.inside ? Home : Eye}
                label={t(controls.inside ? "m.outside" : "m.inside")}
                onClick={() => controls.setInside(!controls.inside)}
              />
              <ToolButton
                icon={Layers}
                label={t(controls.exploded ? "m.assemble" : "m.explode")}
                pressed={controls.exploded}
                onClick={controls.toggleExploded}
              />
              <ToolButton icon={RotateCcw} label={t("m.reset")} onClick={controls.reset} />
              <ToolButton
                icon={Camera}
                label={t("imm.photoTitle")}
                onClick={() => (onPhoto ? onPhoto() : imm().setPhotoOpen(true))}
              />
            </>
          )}
          {hasMore && (
            <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
              <DialogPrimitive.Trigger asChild>
                <button
                  type="button"
                  aria-label={moreLabel}
                  title={moreLabel}
                  className={cn(ROUND, "text-foreground hover:bg-muted")}
                >
                  <Ellipsis className="size-5" strokeWidth={1.75} aria-hidden />
                  {/* Advice waits in the sheet; only what a design must fix is counted on the button. */}
                  {failing && (
                    <span
                      aria-hidden
                      className="absolute -top-0.5 -end-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1 text-xs font-semibold tabular-nums text-destructive-foreground ring-2 ring-card"
                    >
                      {failures}
                    </span>
                  )}
                </button>
              </DialogPrimitive.Trigger>
              <DialogPrimitive.Portal>
                <DialogPrimitive.Overlay className="v2-fade fixed inset-0 z-50 bg-foreground/40" />
                <DialogPrimitive.Content
                  onCloseAutoFocus={(e) => {
                    const fn = pending.current;
                    if (!fn) return;
                    pending.current = null;
                    e.preventDefault();
                    fn();
                  }}
                  className="v2-sheet fixed inset-x-0 bottom-0 z-50 max-h-[80dvh] overflow-y-auto overscroll-contain rounded-t-sheet bg-card px-4 pt-2 pb-[max(env(safe-area-inset-bottom),16px)] text-foreground shadow-3 focus:outline-none lg:hidden"
                >
                  <span aria-hidden className="mx-auto mb-2 block h-1 w-10 rounded-full bg-border-strong" />
                  <div className="mb-2 flex items-center justify-between gap-3">
                    <DialogPrimitive.Title className="text-base font-semibold">{t("m.moreTitle")}</DialogPrimitive.Title>
                    <DialogPrimitive.Close
                      aria-label={t("m.close")}
                      className="-me-2 inline-flex size-11 items-center justify-center rounded-full text-muted-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <X className="size-5" aria-hidden />
                    </DialogPrimitive.Close>
                  </div>
                  <DialogPrimitive.Description className="sr-only">{t("m.canvasTools")}</DialogPrimitive.Description>

                  {has3d && controls && (
                    <section aria-label={t("m.viewGroup")} className="pb-2">
                      <h3 className="px-3 pb-1 text-xs font-semibold text-muted-foreground">{t("m.viewGroup")}</h3>
                      <ul>
                        <Row icon={DoorOpen} label={t("imm.walkInLong")} onClick={after(() => imm().requestWalkIn())} />
                        <Row
                          icon={ScanEye}
                          label={t("m.xray")}
                          pressed={controls.xray}
                          disabled={controls.inside}
                          onClick={controls.toggleXray}
                        />
                        {!readOnly && <Row icon={MousePointerClick} label={t("quick.dots")} pressed={dots} onClick={() => setDots(!dots)} />}
                        <Row icon={Box} label={t("imm.ar")} onClick={after(() => imm().setArOpen(true))} />
                      </ul>
                    </section>
                  )}

                  {!readOnly && (
                    <section aria-label={t("m.studioGroup")} className={cn(has3d && "border-t border-border pt-2")}>
                      <h3 className="px-3 pb-1 text-xs font-semibold text-muted-foreground">{t("m.studioGroup")}</h3>
                      <ul>
                        <Row icon={Search} label={t("palette.title")} onClick={after(() => ease().setPaletteOpen(true))} />
                        <Row
                          icon={ShieldCheck}
                          label={issues ? fill(t("comp.pill"), { n: issues }) : t("comp.pillOk")}
                          note={issues ? String(issues) : undefined}
                          tone={failing ? "fail" : issues ? "warn" : "ok"}
                          onClick={after(() => focusOn("compliance"))}
                        />
                        <Row
                          icon={ArrowLeftRight}
                          label={t("compare.title")}
                          hint={saved ? undefined : t("compare.none")}
                          disabled={!saved}
                          onClick={after(() => ease().setCompareOpen(true))}
                        />
                        <Row icon={Compass} label={t("keys.tour")} onClick={after(() => ease().startTour())} />
                        {!coarse && (
                          <Row icon={Keyboard} label={t("keys.title")} onClick={after(() => ease().setShortcutsOpen(true))} />
                        )}
                      </ul>
                    </section>
                  )}
                </DialogPrimitive.Content>
              </DialogPrimitive.Portal>
            </DialogPrimitive.Root>
          )}
        </div>
      </div>
    </>
  );
}
