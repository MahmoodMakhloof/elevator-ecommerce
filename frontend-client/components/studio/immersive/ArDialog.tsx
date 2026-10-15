"use client";

import { createElement, useCallback, useEffect, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { toast } from "sonner";
import { Box, Check, Copy, Link2, Loader2, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useStudioText } from "@/lib/cabin/studio-i18n";
import { arLink, arPlatform, quickLookHref, type ArPlatform } from "@/lib/cabin/three/ar-link";
import type { StudioApi } from "@/lib/cabin/three/studio-bridge";
import { ensureStudio } from "./ensure3d";

const AT = { position: "bottom-center" } as const;

function detectPlatform(): ArPlatform {
  let quickLook = false;
  try {
    quickLook = document.createElement("a").relList.supports("ar");
  } catch {
    quickLook = false;
  }
  return arPlatform({ userAgent: navigator.userAgent, maxTouchPoints: navigator.maxTouchPoints ?? 0, quickLook });
}

/** A small still of the live view (AR Quick Look's link needs an image inside it). */
function posterOf(api: StudioApi): string {
  try {
    api.renderer.render(api.scene, api.camera);
    const source = api.renderer.domElement;
    const canvas = document.createElement("canvas");
    canvas.width = 320;
    canvas.height = Math.max(1, Math.round((320 * source.height) / Math.max(1, source.width)));
    const ctx = canvas.getContext("2d");
    if (!ctx) return "";
    ctx.fillStyle = api.background;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/png");
  } catch {
    return "";
  } finally {
    api.requestRender();
  }
}

type ModelState = { status: "idle" | "loading" | "ready" | "failed"; url?: string; poster?: string };

export interface ArDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  readOnly: boolean;
  onRequestShareLink?: () => Promise<string | null>;
}

/**
 * «شوفها في مكانها» — AR at real size:
 *  - iPhone/iPad: AR Quick Look with a USDZ made from the scene;
 *  - Android: <model-viewer> (WebXR) with a GLB, loaded only now;
 *  - desktop: a QR code that opens the design's shared link with ?ar=1 on a phone.
 */
export default function ArDialog({ open, onOpenChange, readOnly, onRequestShareLink }: ArDialogProps) {
  const t = useStudioText();
  const [platform, setPlatform] = useState<ArPlatform>("desktop");
  const [model, setModel] = useState<ModelState>({ status: "idle" });
  const [viewerReady, setViewerReady] = useState(false);
  const [canAr, setCanAr] = useState<boolean | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const [making, setMaking] = useState(false);
  const [copied, setCopied] = useState(false);
  const viewer = useRef<HTMLElement & { canActivateAR?: boolean; activateAR?: () => Promise<void> }>(null);
  const urls = useRef<string[]>([]);

  useEffect(() => setPlatform(detectPlatform()), []);
  useEffect(
    () => () => {
      urls.current.forEach((u) => URL.revokeObjectURL(u));
      urls.current = [];
    },
    [],
  );

  // On a phone, build the model the moment the dialog opens (Quick Look's link must be ready to tap).
  useEffect(() => {
    if (!open || platform === "desktop" || model.status !== "idle") return;
    let cancelled = false;
    setModel({ status: "loading" });
    void (async () => {
      try {
        const { api, restore } = await ensureStudio();
        if (!api) throw new Error("no 3D");
        const { exportCabin } = await import("@/lib/cabin/three/export-3d");
        const blob = await exportCabin(api.cabin, api.parts, platform === "ios" ? "usdz" : "glb");
        const poster = platform === "ios" ? posterOf(api) : undefined;
        restore();
        if (platform === "android") {
          await import("@google/model-viewer");
          if (!cancelled) setViewerReady(true);
        }
        const url = URL.createObjectURL(blob);
        urls.current.push(url);
        if (!cancelled) setModel({ status: "ready", url, poster });
      } catch {
        if (!cancelled) {
          setModel({ status: "failed" });
          toast.error(t("imm.arFailed"), AT);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, platform, model.status, t]);

  // Desktop, shared view: the page's own link is the phone link.
  useEffect(() => {
    if (open && platform === "desktop" && readOnly && !link) setLink(arLink(window.location.href, window.location.origin));
  }, [open, platform, readOnly, link]);

  const onViewerLoad = useCallback(() => setCanAr(!!viewer.current?.canActivateAR), []);
  useEffect(() => {
    const el = viewer.current;
    if (!el) return;
    el.addEventListener("load", onViewerLoad);
    return () => el.removeEventListener("load", onViewerLoad);
  }, [viewerReady, model.url, onViewerLoad]);

  const makeLink = async () => {
    if (!onRequestShareLink) return;
    setMaking(true);
    try {
      const url = await onRequestShareLink();
      if (url) setLink(arLink(url, window.location.origin));
    } finally {
      setMaking(false);
    }
  };

  const copy = async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      toast.success(t("imm.arCopied"), AT);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard refused: the link is on screen to copy by hand */
    }
  };

  const preparing = (
    <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
      <Loader2 className="size-4 animate-spin" aria-hidden />
      {t("imm.arPreparing")}
    </p>
  );

  let body: React.ReactNode;
  if (platform === "desktop") {
    body = link ? (
      <div className="flex flex-col items-center gap-3">
        <div className="rounded-lg border border-border bg-white p-3" data-ar-link={link}>
          <QRCodeSVG value={link} size={184} level="M" marginSize={0} title={t("imm.arQr")} role="img" aria-label={t("imm.arQr")} />
        </div>
        <p className="text-center text-sm text-muted-foreground">{t("imm.arScan")}</p>
        <div className="flex w-full items-center gap-2">
          <input
            readOnly
            value={link}
            dir="ltr"
            aria-label={t("imm.arQr")}
            onFocus={(e) => e.currentTarget.select()}
            className="h-9 min-w-0 flex-1 rounded-md border border-border bg-surface px-2.5 text-xs text-foreground"
          />
          <Button variant="outline" size="sm" onClick={() => void copy()} data-ar-action>
            {copied ? <Check /> : <Copy />}
            {t("imm.arCopy")}
          </Button>
        </div>
      </div>
    ) : (
      <div className="flex flex-col items-center gap-3 py-2 text-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-electric/10 text-electric">
          <Smartphone className="size-6" aria-hidden />
        </span>
        <p className="text-sm text-muted-foreground">{t("imm.arNeedsLink")}</p>
        <Button variant="electric" onClick={() => void makeLink()} disabled={making || !onRequestShareLink} data-ar-action>
          {making ? <Loader2 className="animate-spin" /> : <Link2 />}
          {t("imm.arMakeLink")}
        </Button>
      </div>
    );
  } else if (model.status !== "ready" || !model.url) {
    body = model.status === "failed" ? <p className="text-sm text-destructive">{t("imm.arFailed")}</p> : preparing;
  } else if (platform === "ios") {
    body = (
      <a
        rel="ar"
        href={quickLookHref(model.url)}
        className="flex flex-col items-center gap-3 rounded-lg border border-border bg-surface p-3 text-center no-underline"
      >
        {/* AR Quick Look needs exactly one <img> inside the link. */}
        <img src={model.poster || "data:image/gif;base64,R0lGODlhAQABAAAAACw="} alt="" className="max-h-56 w-full rounded-md object-contain" />
        <span className="inline-flex h-10 items-center gap-2 rounded bg-electric px-4 text-sm font-semibold text-electric-foreground">
          <Box className="size-4" aria-hidden />
          {t("imm.arLaunch")}
        </span>
      </a>
    );
  } else {
    body = (
      <div className="space-y-3">
        {viewerReady ? (
          createElement("model-viewer", {
            ref: viewer,
            src: model.url,
            ar: true,
            "ar-modes": "webxr scene-viewer quick-look",
            "ar-scale": "fixed",
            "ar-placement": "floor",
            "camera-controls": "",
            "touch-action": "pan-y",
            "shadow-intensity": "1",
            alt: t("imm.ar"),
            style: { width: "100%", height: "min(52vh, 360px)", background: "hsl(var(--surface))", borderRadius: 8 },
          })
        ) : (
          preparing
        )}
        {canAr === false && <p className="text-xs text-muted-foreground">{t("imm.arUnsupported")}</p>}
        <Button
          variant="electric"
          className="w-full"
          disabled={!viewerReady || canAr === false}
          onClick={() => void viewer.current?.activateAR?.()}
        >
          <Box />
          {t("imm.arLaunch")}
        </Button>
      </div>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-w-[calc(100vw-2rem)] sm:max-w-md"
        // Land on the action, not on the link field (which would select its text).
        onOpenAutoFocus={(e) => {
          const action = (e.currentTarget as HTMLElement | null)?.querySelector<HTMLElement>("[data-ar-action]");
          if (action) {
            e.preventDefault();
            action.focus();
          }
        }}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Box className="size-5 text-electric" aria-hidden />
            {t("imm.ar")}
          </DialogTitle>
          <DialogDescription>{t("imm.arBody")}</DialogDescription>
        </DialogHeader>
        {body}
      </DialogContent>
    </Dialog>
  );
}
