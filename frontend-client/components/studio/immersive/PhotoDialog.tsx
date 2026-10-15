"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Camera, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CONVERSION_EVENTS } from "@/lib/analytics/config";
import { trackEvent } from "@/lib/analytics/track";
import { downloadBlob, exportFilename } from "@/lib/cabin/export/download";
import { useStudioText, type StudioKey } from "@/lib/cabin/studio-i18n";
import { PHOTO_ANGLES, PHOTO_SIZES, type PhotoAngle, type PhotoSize } from "@/lib/cabin/three/render-math";
import { useI18n } from "@/lib/i18n";
import { useCabinDesignStore } from "@/lib/store/cabinDesign.store";
import { cn } from "@/lib/utils";
import { ensureStudio } from "./ensure3d";

const AT = { position: "bottom-center" } as const;

function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
  text,
  disabled,
}: {
  label: string;
  value: T;
  options: T[];
  onChange: (v: T) => void;
  text: (v: T) => string;
  disabled?: boolean;
}) {
  return (
    <fieldset className="space-y-1.5" disabled={disabled}>
      <legend className="text-xs font-semibold text-muted-foreground">{label}</legend>
      <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5">
        {options.map((option) => {
          const on = option === value;
          return (
            <button
              key={option}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onChange(option)}
              className={cn(
                "h-8 rounded-full border px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50",
                on ? "border-primary bg-primary text-primary-foreground" : "border-border text-foreground hover:bg-muted",
              )}
            >
              {text(option)}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

/**
 * Photo mode: pick an angle and a size, render with the high-quality path
 * (progress shown, cancellable), and the branded PNG downloads.
 */
export default function PhotoDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const t = useStudioText();
  const { locale } = useI18n();
  const [angle, setAngle] = useState<PhotoAngle>("current");
  const [size, setSize] = useState<PhotoSize>("4k");
  const [progress, setProgress] = useState<number | null>(null);
  const abort = useRef<AbortController | null>(null);
  const busy = progress !== null;

  useEffect(() => {
    if (!open) abort.current?.abort();
  }, [open]);
  useEffect(() => () => abort.current?.abort(), []);

  const render = async () => {
    const controller = new AbortController();
    abort.current = controller;
    setProgress(0);
    try {
      const { api } = await ensureStudio();
      if (!api) {
        toast.error(t("imm.photoNo3d"), AT);
        return;
      }
      const { renderPhoto } = await import("@/lib/cabin/three/photo");
      const { blob } = await renderPhoto(api, {
        angle,
        size,
        locale: locale === "ar" ? "ar" : "en",
        signal: controller.signal,
        onProgress: (f) => setProgress(f),
      });
      if (controller.signal.aborted) return;
      const name = useCabinDesignStore.getState().designName.trim();
      downloadBlob(exportFilename(name, "png").replace(/\.png$/, `-${size}.png`), blob);
      trackEvent(CONVERSION_EVENTS.studioExport, { export_type: "photo" });
      toast.success(t("imm.photoDone"), AT);
      onOpenChange(false);
    } catch (error) {
      if ((error as Error)?.name !== "PhotoCancelled") toast.error(t("imm.photoFailed"), AT);
    } finally {
      if (abort.current === controller) abort.current = null;
      setProgress(null);
    }
  };

  const percent = Math.round((progress ?? 0) * 100);

  return (
    <Dialog open={open} onOpenChange={(next) => (busy && !next ? abort.current?.abort() : onOpenChange(next))}>
      <DialogContent className="max-w-[calc(100vw-2rem)] sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Camera className="size-5 text-electric" aria-hidden />
            {t("imm.photoTitle")}
          </DialogTitle>
          <DialogDescription>{t("imm.photoBody")}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <Choice
            label={t("imm.angle")}
            value={angle}
            options={PHOTO_ANGLES}
            onChange={setAngle}
            text={(a) => t(`imm.angle.${a}` as StudioKey)}
            disabled={busy}
          />
          <Choice
            label={t("imm.size")}
            value={size}
            options={PHOTO_SIZES}
            onChange={setSize}
            text={(s) => t(`imm.size.${s}` as StudioKey)}
            disabled={busy}
          />
          {busy && (
            <div className="space-y-1.5" aria-live="polite">
              <div
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={percent}
                aria-label={t("imm.rendering").replace("{n}", String(percent))}
                className="h-2 overflow-hidden rounded-full bg-muted"
              >
                <div className="h-full rounded-full bg-electric transition-[width] duration-200" style={{ width: `${percent}%` }} />
              </div>
              <p className="text-xs text-muted-foreground">{t("imm.rendering").replace("{n}", String(percent))}</p>
            </div>
          )}
        </div>

        <DialogFooter className="gap-2">
          {busy ? (
            <Button variant="outline" onClick={() => abort.current?.abort()}>
              {t("imm.cancel")}
            </Button>
          ) : (
            <Button variant="electric" onClick={() => void render()}>
              <Camera />
              {t("imm.render")}
            </Button>
          )}
          {busy && (
            <Button variant="electric" disabled>
              <Loader2 className="animate-spin" />
              {t("imm.render")}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
