"use client";

import { createElement, useCallback, useEffect, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { toast } from "sonner";
import { Box, Check, Copy, ExternalLink, Link2, Loader2, RotateCw, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useStudioText } from "@/lib/cabin/studio-i18n";
import {
  AR_PREPARE_TIMEOUT_MS,
  AR_VIEWER_TIMEOUT_MS,
  arLink,
  arPlatform,
  arRoute,
  quickLookHref,
  withTimeout,
  type ArPlatform,
} from "@/lib/cabin/three/ar-link";
import type { StudioApi } from "@/lib/cabin/three/studio-bridge";
import { isInMontraApp } from "@/lib/studio/app-bridge";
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
 *  - Android: <model-viewer> (WebXR / Scene Viewer) with a GLB, loaded only now;
 *  - desktop: a QR code that opens the design's shared link with ?ar=1 on a phone;
 *  - inside the Montra app's WebView AR cannot start (no Quick Look, no WebXR):
 *    the dialog says so and opens the shared link in the phone's browser.
 * Preparing the model and loading it into the viewer are both bounded
 * (AR_PREPARE_TIMEOUT_MS, AR_VIEWER_TIMEOUT_MS): a failure says so with Retry,
 * never an endless «Preparing…».
 */
export default function ArDialog({ open, onOpenChange, readOnly, onRequestShareLink }: ArDialogProps) {
  const t = useStudioText();
  const [platform, setPlatform] = useState<ArPlatform>("desktop");
  const [inApp, setInApp] = useState(false);
  const [model, setModel] = useState<ModelState>({ status: "idle" });
  const [viewerReady, setViewerReady] = useState(false);
  const [viewerFailed, setViewerFailed] = useState(false);
  const [canAr, setCanAr] = useState<boolean | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const [making, setMaking] = useState(false);
  const [copied, setCopied] = useState(false);
  /** Bumped by Retry: a new attempt builds the model again. */
  const [attempt, setAttempt] = useState(0);
  /** The attempt whose model is built (or failed): reopening the dialog reuses it. */
  const settledAttempt = useRef(-1);
  const viewer = useRef<HTMLElement & { canActivateAR?: boolean; activateAR?: () => Promise<void> }>(null);
  const urls = useRef<string[]>([]);
  const tRef = useRef(t);
  useEffect(() => {
    tRef.current = t;
  }, [t]);

  useEffect(() => {
    setPlatform(detectPlatform());
    setInApp(isInMontraApp());
  }, []);
  useEffect(
    () => () => {
      urls.current.forEach((u) => URL.revokeObjectURL(u));
      urls.current = [];
    },
    [],
  );

  const route = arRoute(platform, inApp);

  // On a phone browser, build the model the moment the dialog opens (Quick Look's link must be ready to tap).
  // The effect depends on the attempt, not on the model's own status: re-running on its own
  // "loading" update used to cancel the build it had just started, so «Preparing…» never ended.
  useEffect(() => {
    if (!open || (route !== "quick-look" && route !== "viewer")) return;
    if (settledAttempt.current === attempt) return;
    let cancelled = false;
    setModel({ status: "loading" });
    setViewerFailed(false);
    setCanAr(null);
    const fail = () => {
      if (cancelled) return;
      settledAttempt.current = attempt;
      setModel({ status: "failed" });
      toast.error(tRef.current("imm.arFailed"), AT);
    };
    void (async () => {
      let restore: (() => void) | null = null;
      try {
        const built = await withTimeout(
          (async () => {
            const studio = await ensureStudio();
            restore = studio.restore;
            if (!studio.api) throw new Error("no 3D");
            const { exportCabin } = await import("@/lib/cabin/three/export-3d");
            const blob = await exportCabin(studio.api.cabin, studio.api.parts, route === "quick-look" ? "usdz" : "glb");
            const poster = route === "quick-look" ? posterOf(studio.api) : undefined;
            if (route === "viewer") await import("@google/model-viewer");
            return { blob, poster };
          })(),
          AR_PREPARE_TIMEOUT_MS,
        );
        if (cancelled) return;
        const url = URL.createObjectURL(built.blob);
        urls.current.push(url);
        settledAttempt.current = attempt;
        if (route === "viewer") setViewerReady(true);
        setModel({ status: "ready", url, poster: built.poster });
      } catch {
        fail();
      } finally {
        (restore as (() => void) | null)?.();
      }
    })();
    return () => {
      // Closed mid-build: the next open starts again (nothing was settled for this attempt).
      cancelled = true;
    };
  }, [open, route, attempt]);

  const retry = useCallback(() => {
    setViewerReady(false);
    setAttempt((n) => n + 1);
  }, []);

  // Desktop, shared view: the page's own link is the phone link.
  useEffect(() => {
    if (open && route === "qr" && readOnly && !link) setLink(arLink(window.location.href, window.location.origin));
  }, [open, route, readOnly, link]);

  // <model-viewer> reports `load` (then whether AR can start) or `error`; a load that never ends is bounded too.
  const onViewerLoad = useCallback(() => setCanAr(!!viewer.current?.canActivateAR), []);
  const onViewerError = useCallback(() => setViewerFailed(true), []);
  useEffect(() => {
    const el = viewer.current;
    if (!el || model.status !== "ready") return;
    el.addEventListener("load", onViewerLoad);
    el.addEventListener("error", onViewerError);
    const timer = setTimeout(() => setCanAr((v) => (v === null ? false : v)), AR_VIEWER_TIMEOUT_MS);
    return () => {
      clearTimeout(timer);
      el.removeEventListener("load", onViewerLoad);
      el.removeEventListener("error", onViewerError);
    };
  }, [viewerReady, model.status, model.url, onViewerLoad, onViewerError]);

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

  /** In the app: the shared link with ?ar=1, opened by the app in the phone's browser (window.open → onOpenWindow). */
  const openInBrowser = async () => {
    let target = link;
    if (!target) {
      if (readOnly) target = arLink(window.location.href, window.location.origin);
      else if (onRequestShareLink) {
        setMaking(true);
        try {
          const url = await onRequestShareLink();
          target = url ? arLink(url, window.location.origin) : null;
        } finally {
          setMaking(false);
        }
      }
      if (target) setLink(target);
    }
    // The app opens new windows in the system browser (studio.tsx onOpenWindow).
    if (target) window.open(target, "_blank");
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

  const failedBody = (
    <div className="flex flex-col items-start gap-3" role="alert">
      <p className="text-sm text-destructive">{t("imm.arFailed")}</p>
      <Button variant="outline" size="sm" onClick={retry} data-ar-action>
        <RotateCw />
        {t("imm.arRetry")}
      </Button>
    </div>
  );

  let body: React.ReactNode;
  if (route === "browser") {
    body = (
      <div className="flex flex-col items-center gap-3 py-2 text-center" data-testid="ar-in-app">
        <span className="flex size-12 items-center justify-center rounded-full bg-electric/10 text-electric">
          <Smartphone className="size-6" aria-hidden />
        </span>
        <p className="text-sm text-muted-foreground" role="status">{t("imm.arInApp")}</p>
        {(readOnly || onRequestShareLink) && (
          <Button variant="electric" onClick={() => void openInBrowser()} disabled={making} data-ar-action>
            {making ? <Loader2 className="animate-spin" /> : <ExternalLink />}
            {t("imm.arOpenBrowser")}
          </Button>
        )}
      </div>
    );
  } else if (route === "qr") {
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
  } else if (model.status === "failed" || viewerFailed) {
    body = failedBody;
  } else if (model.status !== "ready" || !model.url) {
    body = preparing;
  } else if (route === "quick-look") {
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
