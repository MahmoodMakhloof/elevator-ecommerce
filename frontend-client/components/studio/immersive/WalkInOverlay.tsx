"use client";

import { useEffect, useState, useSyncExternalStore, type RefObject } from "react";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, LogOut, RotateCcw, RotateCw, Smartphone } from "lucide-react";
import { useStudioText } from "@/lib/cabin/studio-i18n";
import type { WalkInController } from "@/lib/cabin/three/walk-in";
import type { WalkInput } from "@/lib/cabin/three/walk";
import { cn } from "@/lib/utils";

const AT = { position: "bottom-center" } as const;

const COARSE = "(pointer: coarse)";
function subscribeCoarse(onChange: () => void) {
  const query = window.matchMedia?.(COARSE);
  query?.addEventListener?.("change", onChange);
  return () => query?.removeEventListener?.("change", onChange);
}

/** A touch-first device (phone, tablet): the walk pad and motion look show. */
function useCoarsePointer() {
  return useSyncExternalStore(
    subscribeCoarse,
    () => window.matchMedia?.(COARSE).matches ?? false,
    () => false,
  );
}

/**
 * What shows while standing inside: a Step-out button, a short how-to that
 * fades, and on phones a hold-to-walk pad and the motion-look switch. The
 * overlay lets drags through to the canvas everywhere except its buttons.
 */
export function WalkInOverlay({ controller, onExit }: { controller: RefObject<WalkInController | null>; onExit: () => void }) {
  const t = useStudioText();
  const coarse = useCoarsePointer();
  const [hint, setHint] = useState(true);
  const [motion, setMotion] = useState(false);
  const [motionAvailable, setMotionAvailable] = useState(false);

  useEffect(() => {
    const id = setTimeout(() => setHint(false), 6000);
    return () => clearTimeout(id);
  }, []);
  useEffect(() => {
    void import("@/lib/cabin/three/walk-in").then((m) => setMotionAvailable(m.motionLookAvailable()));
  }, []);

  const toggleMotion = async () => {
    const next = !motion;
    const ok = (await controller.current?.setMotion(next)) ?? false;
    if (next && !ok) {
      toast.error(t("imm.motionDenied"), AT);
      return;
    }
    setMotion(next);
  };

  /** A hold-to-move pad button. */
  const hold = (input: Partial<WalkInput>, label: string, Icon: typeof ArrowUp, className?: string) => {
    const release = () => controller.current?.setPad({ forward: 0, strafe: 0, turn: 0 });
    return (
      <button
        type="button"
        aria-label={label}
        title={label}
        onPointerDown={(e) => {
          e.preventDefault();
          (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
          controller.current?.setPad(input);
        }}
        onPointerUp={release}
        onPointerCancel={release}
        onPointerLeave={release}
        onContextMenu={(e) => e.preventDefault()}
        className={cn(
          "pointer-events-auto flex size-11 touch-none select-none items-center justify-center rounded-full border border-white/25 bg-black/45 text-white backdrop-blur active:bg-black/70",
          className,
        )}
      >
        <Icon className="size-5" aria-hidden />
      </button>
    );
  };

  return (
    <div className="pointer-events-none absolute inset-0 z-20" data-walk-in>
      <button
        type="button"
        onClick={onExit}
        className="pointer-events-auto absolute start-3 top-3 inline-flex h-9 items-center gap-1.5 rounded-full bg-foreground/85 px-3.5 text-xs font-semibold text-background shadow-sm backdrop-blur hover:bg-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <LogOut className="size-4 rtl:-scale-x-100" aria-hidden />
        {t("imm.exit")}
      </button>

      <p
        role="status"
        className={cn(
          "absolute inset-x-0 top-14 mx-auto w-fit max-w-[calc(100%-1.5rem)] rounded-full bg-black/60 px-3.5 py-1.5 text-center text-xs font-medium text-white backdrop-blur transition-opacity duration-700 sm:top-3",
          hint ? "opacity-100" : "opacity-0",
        )}
      >
        {t(coarse ? "imm.walkInHintTouch" : "imm.walkInHint")}
      </p>

      {coarse && motionAvailable && (
        <button
          type="button"
          onClick={() => void toggleMotion()}
          aria-pressed={motion}
          className={cn(
            "pointer-events-auto absolute end-3 top-3 inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-semibold shadow-sm backdrop-blur",
            motion ? "bg-electric text-electric-foreground" : "bg-black/45 text-white",
          )}
        >
          <Smartphone className="size-4" aria-hidden />
          <span className="max-[360px]:sr-only">{t(motion ? "imm.motionOff" : "imm.motion")}</span>
        </button>
      )}

      {coarse && (
        <div role="group" aria-label={t("imm.pad")} className="absolute bottom-3 start-3 grid grid-cols-3 grid-rows-2 gap-1.5" dir="ltr">
          {hold({ turn: 1 }, t("imm.left"), RotateCcw, "row-span-2 self-center")}
          {hold({ forward: 1 }, t("imm.forward"), ArrowUp)}
          {hold({ turn: -1 }, t("imm.right"), RotateCw, "row-span-2 self-center")}
          {hold({ forward: -1 }, t("imm.back"), ArrowDown, "col-start-2")}
        </div>
      )}
    </div>
  );
}
