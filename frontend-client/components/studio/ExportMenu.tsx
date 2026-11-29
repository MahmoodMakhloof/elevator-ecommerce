"use client";

import { useCallback, useState, type RefObject } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Box, Camera, Download, FileImage, FileText, Loader2, PenTool, Ruler } from "lucide-react";
import type { Cabin3DHandle } from "@/components/cabin/Cabin3DView";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { CONVERSION_EVENTS } from "@/lib/analytics/config";
import { trackEvent } from "@/lib/analytics/track";
import { combinedSheet } from "@/lib/cabin/drawings";
import { downloadBlob, downloadDataUrl, downloadText, exportFilename } from "@/lib/cabin/export/download";
import { toDxf } from "@/lib/cabin/export/dxf";
import {
  buildPrintPayload,
  drawingInputOf,
  isoDate,
  printHref,
  storePrintPayload,
  type PrintPayload,
} from "@/lib/cabin/export/print-payload";
import { toSvgString } from "@/lib/cabin/export/svg";
import { useStudioText, type StudioKey } from "@/lib/cabin/studio-i18n";
import { useI18n } from "@/lib/i18n";
import { useCabinDesignStore } from "@/lib/store/cabinDesign.store";
import { useStudioUiStore } from "@/lib/store/studioUi.store";
import { Tip } from "./Tip";
import { ensureStudio } from "./immersive/ensure3d";
import { useImmersiveStore } from "@/lib/cabin/three/immersive.store";
import { isInMontraApp } from "@/lib/studio/app-bridge";

export type ExportKind = "pdf" | "dxf" | "svg" | "png" | "photo" | "glb";

const ITEMS: Array<{ kind: ExportKind; icon: typeof FileText; label: StudioKey; hint: StudioKey }> = [
  { kind: "pdf", icon: FileText, label: "export.pdf", hint: "export.pdfHint" },
  { kind: "dxf", icon: Ruler, label: "export.dxf", hint: "export.dxfHint" },
  { kind: "svg", icon: PenTool, label: "export.svg", hint: "export.svgHint" },
  { kind: "png", icon: FileImage, label: "export.png", hint: "export.pngHint" },
  // Immersive exports (components/studio/immersive): a 4K render and the 3D model.
  { kind: "photo", icon: Camera, label: "export.photo", hint: "export.photoHint" },
  { kind: "glb", icon: Box, label: "export.glb", hint: "export.glbHint" },
];

/** Studio notices sit bottom-centre, clear of the top bar's price and Order. */
const AT = { position: "bottom-center" } as const;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type SnapshotOptions = NonNullable<Parameters<Cabin3DHandle["snapshot"]>[0]>;

/**
 * PNGs of the 3D view, one per option set (null where a shot is unavailable).
 * The 3D view is only mounted while it is the active view, so from the plan or
 * an elevation it is shown for a moment, captured, and the previous view is
 * put back.
 */
async function capture3D(
  viewRef: RefObject<Cabin3DHandle | null>,
  shots: SnapshotOptions[],
): Promise<Array<string | null>> {
  const take = () => shots.map((opts) => viewRef.current?.snapshot(opts) ?? null);
  if (viewRef.current) {
    const direct = take();
    if (direct[0]) return direct;
  }
  const ui = useStudioUiStore.getState();
  const previous = ui.view;
  if (previous !== "3d" && previous !== "split") ui.setView("3d");
  try {
    // Kept short: a popup opened after this still counts as the user's click.
    const deadline = Date.now() + 2500;
    while (!viewRef.current && Date.now() < deadline) await sleep(100);
    if (!viewRef.current) return shots.map(() => null);
    await sleep(500); // let materials and textures land
    return take();
  } finally {
    if (useStudioUiStore.getState().view !== previous) useStudioUiStore.getState().setView(previous);
  }
}

/** The payload for the print page, from the design on screen (the shared one during a preview). */
function currentPayload(locale: "ar" | "en", snapshot: string | null, interior: string | null = null): PrintPayload {
  const s = useCabinDesignStore.getState();
  return buildPrintPayload(
    {
      designName: s.designName,
      elevatorType: s.elevatorType,
      ratedLoadKg: s.ratedLoadKg,
      dimensions: s.dimensions,
      doors: s.doors,
      cop: s.cop,
      layout: s.drawnLayout(),
      selections: s.selections,
      catalog: s.catalog,
      profile: s.profile(),
      quote: s.quote,
      quoteStale: s.quoteLoading || !!s.quoteError,
      sharedPreview: s.sharedPreview,
    },
    { locale, snapshot, interior },
  );
}

/**
 * Opens an empty tab for the spec sheet. Call it synchronously inside the
 * click: a tab opened after an await (the 3D capture, a session check) is
 * blocked as a popup by Safari. Not `noopener` — the sheet reads the payload
 * from this tab's sessionStorage through `opener`.
 */
export function openSheetTab(preparing: string): Window | null {
  // The Montra app's WebView has no blank windows: the sheet opens in the same tab there.
  if (isInMontraApp()) return null;
  try {
    const win = window.open("", "_blank");
    if (win) {
      win.document.title = preparing;
      win.document.body.textContent = preparing;
      win.document.body.style.cssText = "font:15px system-ui,sans-serif;color:#3b4556;padding:32px";
    }
    return win;
  } catch {
    return null;
  }
}

/**
 * Runs one export. Callers put it behind the sign-in gate
 * (`requireAuth('export', …)`); it does not check auth itself. For a PDF,
 * pass the tab from `openSheetTab` when the click could open one.
 */
export function useStudioExport(viewRef: RefObject<Cabin3DHandle | null>) {
  const t = useStudioText();
  const { locale } = useI18n();
  const router = useRouter();
  const [busy, setBusy] = useState<ExportKind | null>(null);

  const run = useCallback(
    async (kind: ExportKind, sheetTab: Window | null = null) => {
      setBusy(kind);
      const done = () => trackEvent(CONVERSION_EVENTS.studioExport, { export_type: kind });
      try {
        const name = useCabinDesignStore.getState().designName.trim();

        if (kind === "dxf" || kind === "svg") {
          const p = currentPayload(locale, null);
          const date = isoDate(p.createdAt);
          if (kind === "dxf") {
            // R12 DXF is ASCII: an English type label always survives; an Arabic name is dropped by toDxf.
            const sheet = combinedSheet(drawingInputOf(p), { name, type: p.typeNameEn, date });
            downloadText(exportFilename(name, "dxf"), toDxf(sheet), "application/dxf");
          } else {
            const sheet = combinedSheet(drawingInputOf(p), { name, type: p.typeName, date });
            downloadText(exportFilename(name, "svg"), toSvgString(sheet, { brand: { locale } }), "image/svg+xml");
          }
          done();
          return;
        }

        if (kind === "photo") {
          // Photo mode renders in its own dialog (it tracks the export when the file lands).
          const ui = useStudioUiStore.getState();
          if (ui.view !== "3d" && ui.view !== "split") ui.setView("3d");
          useImmersiveStore.getState().setPhotoOpen(true);
          return;
        }

        if (kind === "glb") {
          const { api, restore } = await ensureStudio();
          try {
            if (!api) {
              toast.error(t("export.no3d"), AT);
              return;
            }
            const { exportCabin } = await import("@/lib/cabin/three/export-3d");
            const blob = await exportCabin(api.cabin, api.parts, "glb");
            downloadBlob(exportFilename(name, "glb"), blob);
            done();
          } finally {
            restore();
          }
          return;
        }

        if (kind === "png") {
          const [png] = await capture3D(viewRef, [{ width: 1920, height: 1200 }]);
          if (!png) {
            toast.error(t("export.no3d"), AT);
            return;
          }
          downloadDataUrl(exportFilename(name, "png"), png);
          done();
          return;
        }

        // PDF: hand the print page everything it needs, then send a tab there.
        // Shared preview: the design on screen is not the persisted one, so the
        // current tab must never navigate away, and there is no store fallback.
        const shared = useCabinDesignStore.getState().sharedPreview;
        // Outside with the front walls see-through and the sizes marked, and from inside.
        const [snapshot, interior] = await capture3D(viewRef, [
          { width: 1600, height: 1000, walls: "xray", dimensions: true },
          { width: 1600, height: 1000, view: "inside" },
        ]);
        const payload = currentPayload(locale, snapshot, interior);
        let stored: PrintPayload | null = null;
        try {
          stored = storePrintPayload(window.sessionStorage, payload);
        } catch {
          // Storage blocked.
        }
        if (!stored && shared) {
          sheetTab?.close();
          toast.error(t("export.failed"), AT);
          return;
        }
        // Without a stored payload the sheet falls back to the saved design (own designs only).
        const href = stored ? printHref(stored.createdAt) : "/studio/print";
        if (isInMontraApp()) {
          // No popups in the app's WebView: open the sheet in this tab (it reads
          // the payload from this tab's sessionStorage; /studio/print stays in the WebView).
          router.push(href);
          done();
          return;
        }
        if (sheetTab && !sheetTab.closed) {
          sheetTab.location.href = href;
          done();
          return;
        }
        const win = window.open(href, "_blank");
        if (win) {
          done();
        } else if (!shared) {
          router.push(href);
          done();
        } else {
          // The popup was blocked after an await: a fresh click may open it.
          toast.error(t("export.popupBlocked"), {
            ...AT,
            action: {
              label: t("export.openSheet"),
              onClick: () => {
                if (window.open(href, "_blank")) done();
              },
            },
          });
        }
      } catch {
        sheetTab?.close();
        toast.error(t("export.failed"), AT);
      } finally {
        setBusy(null);
      }
    },
    [locale, router, t, viewRef],
  );

  return { run, busy };
}

function Items({ onExport, busy }: { onExport: (kind: ExportKind) => void; busy: ExportKind | null }) {
  const t = useStudioText();
  return ITEMS.map(({ kind, icon: Icon, label, hint }) => (
    <DropdownMenuItem key={kind} onSelect={() => onExport(kind)} disabled={busy !== null} className="items-start gap-3 py-2">
      {busy === kind ? (
        <Loader2 className="mt-0.5 size-4 shrink-0 animate-spin text-muted-foreground" aria-hidden />
      ) : (
        <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
      )}
      <span className="flex min-w-0 flex-col">
        <span className="text-sm font-medium text-foreground">{t(label)}</span>
        <span className="text-xs text-muted-foreground">{t(hint)}</span>
      </span>
    </DropdownMenuItem>
  ));
}

export interface ExportMenuProps {
  onExport: (kind: ExportKind) => void;
  busy?: ExportKind | null;
  /** Icon-only below xl (the shared view's compact bar). */
  compact?: boolean;
}

/** The top bar's Export button: a menu of the deliverables (drawings, images, the 3D model). */
export function ExportMenu({ onExport, busy = null, compact = false }: ExportMenuProps) {
  const t = useStudioText();
  const button = (
    <Button
      variant="ghost"
      size="sm"
      aria-label={t("action.export")}
      className={compact ? "max-xl:w-9 max-xl:px-0" : undefined}
    >
      {busy ? <Loader2 className="animate-spin" /> : <Download />}
      <span className="max-xl:hidden">{t("action.export")}</span>
    </Button>
  );
  return (
    <DropdownMenu>
      {compact ? (
        <Tip label={t("action.export")}>
          <DropdownMenuTrigger asChild>{button}</DropdownMenuTrigger>
        </Tip>
      ) : (
        <DropdownMenuTrigger asChild>{button}</DropdownMenuTrigger>
      )}
      <DropdownMenuContent align="end" className="w-72">
        <Items onExport={onExport} busy={busy} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** The same exports as a submenu of the phone's "More" menu. */
export function ExportSubMenu({ onExport, busy = null }: Omit<ExportMenuProps, "compact">) {
  const t = useStudioText();
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger>
        <Download className="me-2 size-4" />
        {t("action.export")}
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent className="w-64">
        <Items onExport={onExport} busy={busy} />
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}
