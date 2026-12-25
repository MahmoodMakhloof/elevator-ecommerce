"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Box, Camera, DoorOpen, Loader2 } from "lucide-react";
import { useStudioText } from "@/lib/cabin/studio-i18n";
import { wantsAr } from "@/lib/cabin/three/ar-link";
import { useImmersiveStore } from "@/lib/cabin/three/immersive.store";
import { useStudioBridge } from "@/lib/cabin/three/studio-bridge";
import type { WalkInController } from "@/lib/cabin/three/walk-in";
import { cn } from "@/lib/utils";
import { WalkInOverlay } from "./WalkInOverlay";
import { registerStudioShortcut } from "../ease/EaseLayer";

// Heavy pieces (three's exporters, model-viewer, the QR code, the photo
// renderer) load only when their dialog first opens.
const PhotoDialog = dynamic(() => import("./PhotoDialog"), { ssr: false });
const ArDialog = dynamic(() => import("./ArDialog"), { ssr: false });

const AT = { position: "bottom-center" } as const;

export interface ImmersiveLayerProps {
  /** The 3D view is the one on screen (not a 2D view, not split). */
  showControls: boolean;
  readOnly?: boolean;
  /** Opens photo mode (behind the sign-in gate, like the other exports). */
  onPhoto?: () => void;
  /** A shareable link for this design (saving/sharing it first); null when that did not happen. */
  onRequestShareLink?: () => Promise<string | null>;
}

/**
 * Walk-in, photo mode and AR over the studio canvas: a small pill of entry
 * points in the canvas's top start corner, the walk-in overlay while inside, and
 * the photo and AR dialogs.
 */
export function ImmersiveLayer({ showControls, readOnly = false, onPhoto, onRequestShareLink }: ImmersiveLayerProps) {
  const t = useStudioText();
  const studio = useStudioBridge();
  const walkIn = useImmersiveStore((s) => s.walkIn);
  const setWalkIn = useImmersiveStore((s) => s.setWalkIn);
  const photoOpen = useImmersiveStore((s) => s.photoOpen);
  const setPhotoOpen = useImmersiveStore((s) => s.setPhotoOpen);
  const arOpen = useImmersiveStore((s) => s.arOpen);
  const setArOpen = useImmersiveStore((s) => s.setArOpen);
  const controller = useRef<WalkInController | null>(null);
  const [entering, setEntering] = useState(false);
  // Dialogs mount on first use and stay mounted (their close animation, their caches).
  const [photoUsed, setPhotoUsed] = useState(false);
  const [arUsed, setArUsed] = useState(false);
  useEffect(() => {
    if (photoOpen) setPhotoUsed(true);
  }, [photoOpen]);
  useEffect(() => {
    if (arOpen) setArUsed(true);
  }, [arOpen]);

  const enter = async () => {
    if (!studio || controller.current || entering) return;
    setEntering(true);
    try {
      const { startWalkIn } = await import("@/lib/cabin/three/walk-in");
      controller.current = startWalkIn(studio, {
        onExit: () => {
          controller.current = null;
          setWalkIn(false);
        },
      });
      setWalkIn(true);
    } catch {
      toast.error(t("imm.photoNo3d"), AT);
    } finally {
      setEntering(false);
    }
  };
  const exit = () => void controller.current?.exit();

  // W (the studio shortcuts sheet) steps inside, or back out.
  const enterRef = useRef(enter);
  enterRef.current = enter;
  useEffect(
    () =>
      registerStudioShortcut("walk", () => {
        if (readOnly || !studio) return false;
        if (controller.current) void controller.current.exit();
        else void enterRef.current();
        return true;
      }),
    [readOnly, studio],
  );

  // A walk-in asked for elsewhere (the phone toolbar's "More" sheet).
  const walkInRequests = useImmersiveStore((s) => s.walkInRequests);
  const seenRequests = useRef(walkInRequests);
  useEffect(() => {
    if (walkInRequests === seenRequests.current) return;
    seenRequests.current = walkInRequests;
    if (!controller.current) void enterRef.current();
  }, [walkInRequests]);

  // The 3D view went away (another view, lost context): drop walk-in with it.
  useEffect(() => {
    if (!studio && controller.current) {
      void controller.current.exit();
      controller.current = null;
      setWalkIn(false);
    }
  }, [studio, setWalkIn]);
  useEffect(() => () => void controller.current?.exit(), []);

  // A shared link opened with ?ar=1 (the desktop QR code) offers AR straight away.
  const offeredAr = useRef(false);
  useEffect(() => {
    if (!readOnly || !studio || offeredAr.current) return;
    offeredAr.current = true;
    if (wantsAr(window.location.search)) setArOpen(true);
  }, [readOnly, studio, setArOpen]);

  const pill =
    "pointer-events-auto inline-flex h-9 items-center justify-center gap-1.5 rounded-full text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 max-sm:size-9";

  return (
    <>
      {showControls && studio && !walkIn && (
        <div
          role="group"
          aria-label={t("imm.tools")}
          data-immersive-tools
          // Phones: these live in the canvas toolbar and its "More" sheet (MobileCanvasToolbar).
          className="pointer-events-none absolute top-[52px] start-3 z-10 flex min-[1700px]:top-3 flex-row items-center gap-1.5 max-lg:hidden"
        >
          <button
            type="button"
            onClick={() => void enter()}
            disabled={entering}
            title={t("imm.walkInLong")}
            className={cn(pill, "bg-electric text-electric-foreground shadow-electric hover:bg-electric-hover sm:px-3.5")}
          >
            {entering ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <DoorOpen className="size-4" aria-hidden />}
            <span className="max-sm:sr-only">{t("imm.walkIn")}</span>
          </button>
          <button
            type="button"
            onClick={() => (onPhoto ? onPhoto() : setPhotoOpen(true))}
            title={t("imm.photoTitle")}
            className={cn(pill, "border border-border bg-card/90 text-foreground shadow-xs backdrop-blur hover:bg-muted sm:px-3")}
          >
            <Camera className="size-4" aria-hidden />
            <span className="max-sm:sr-only">{t("imm.photo")}</span>
          </button>
          <button
            type="button"
            onClick={() => setArOpen(true)}
            title={t("imm.ar")}
            aria-label={t("imm.ar")}
            className={cn(pill, "border border-border bg-card/90 text-foreground shadow-xs backdrop-blur hover:bg-muted sm:px-3")}
          >
            <Box className="size-4" aria-hidden />
            <span className="max-sm:sr-only" aria-hidden>
              {t("imm.arShort")}
            </span>
          </button>
        </div>
      )}

      {walkIn && <WalkInOverlay controller={controller} onExit={exit} />}

      {photoUsed && <PhotoDialog open={photoOpen} onOpenChange={setPhotoOpen} />}
      {arUsed && (
        <ArDialog open={arOpen} onOpenChange={setArOpen} readOnly={readOnly} onRequestShareLink={onRequestShareLink} />
      )}
    </>
  );
}
