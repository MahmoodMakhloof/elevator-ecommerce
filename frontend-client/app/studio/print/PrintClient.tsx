"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, FileText, Printer } from "lucide-react";
import { SpecSheet } from "@/components/studio/SpecSheet";
import { useStoresHydrated } from "@/components/studio/useStoresHydrated";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { buildPrintPayload, readPrintPayload, type PrintPayload } from "@/lib/cabin/export/print-payload";
import { studioText } from "@/lib/cabin/studio-i18n";
import { useI18n } from "@/lib/i18n";
import { useCabinDesignStore } from "@/lib/store/cabinDesign.store";
import { useThemeStore } from "@/lib/store/theme.store";

/* Print setup: A4 with 12 mm margins, and nothing but the sheet on paper. */
const PAGE_CSS = `
@page { size: A4; margin: 12mm; }
html { color-scheme: light; }
@media print {
  html, body { background: #fff !important; }
  .mcs-screen-only { display: none !important; }
  .mcs-paper { padding: 0 !important; background: #fff !important; }
}
`;

/**
 * The payload the Export menu left for this tab. With `e` (the export's
 * createdAt) only that export's payload counts: a tab opened before the
 * payload was written inherits an older copy of sessionStorage, so it reads
 * the fresh one from the opener (the studio tab) instead.
 */
function readHandedPayload(e: string | null): PrintPayload | null {
  let own: Storage | null = null;
  try {
    own = window.sessionStorage;
  } catch {}
  const mine = readPrintPayload(own, e);
  if (mine) return mine;
  try {
    // Same-origin opener: the studio tab that opened this one.
    return readPrintPayload((window.opener as Window | null)?.sessionStorage, e);
  } catch {
    return null;
  }
}

/**
 * `/studio/print`: the printable spec sheet. It renders only from the payload
 * the Export menu wrote (so a shared preview prints the shared design, with no
 * price); opened directly, it falls back to the design saved in this browser.
 * Prints once the fonts and the 3D image are ready — `?print=0` only previews.
 */
export default function PrintClient() {
  const { locale } = useI18n();
  const hydrated = useStoresHydrated();
  const [payload, setPayload] = useState<PrintPayload | null>(null);
  const [missing, setMissing] = useState(false);
  const printed = useRef(false);
  const t = studioText(payload?.locale ?? locale);

  // Paper is light: drop the dark theme while this page is open (the provider
  // applies it on mount, so this runs after it) and put it back on the way out.
  useEffect(() => {
    const id = window.setTimeout(() => document.documentElement.classList.remove("dark"), 0);
    return () => {
      window.clearTimeout(id);
      if (useThemeStore.getState().theme === "dark") document.documentElement.classList.add("dark");
    };
  }, []);

  // Where the sheet comes from: the handed payload, else the saved design.
  useEffect(() => {
    if (payload || missing) return;
    const e = new URLSearchParams(window.location.search).get("e");
    const handed = readHandedPayload(e);
    // A named export whose payload is gone must not print some other design.
    if (!handed && e) {
      const id = window.setTimeout(() => setMissing(true), 0);
      return () => window.clearTimeout(id);
    }
    if (!handed && !hydrated) return;
    let cancelled = false;
    const store = useCabinDesignStore.getState();
    // Storage is only readable on the client, so the sheet always arrives after mount.
    const ready = handed
      ? Promise.resolve()
      : Promise.allSettled([store.catalog ? null : store.loadCatalog(), store.loadProfiles()]);
    void ready.then(() => {
      if (cancelled) return;
      if (handed) {
        setPayload(handed);
        return;
      }
      const s = useCabinDesignStore.getState();
      if (!s.edited && !s.savedDesignId && !s.designName) {
        setMissing(true);
        return;
      }
      setPayload(
        buildPrintPayload(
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
            // Without the studio open there is no fresh quote to trust.
            quote: null,
            quoteStale: true,
            sharedPreview: false,
          },
          { locale, snapshot: null },
        ),
      );
    });
    return () => {
      cancelled = true;
    };
  }, [hydrated, locale, missing, payload]);

  // Print once: after the fonts and the image are in, and a beat for layout.
  useEffect(() => {
    if (!payload || printed.current) return;
    if (new URLSearchParams(window.location.search).get("print") === "0") return;
    printed.current = true;
    let cancelled = false;
    void (async () => {
      await document.fonts.ready;
      await Promise.all(
        Array.from(document.images).map((img) =>
          img.complete ? null : new Promise<void>((resolve) => {
            img.onload = img.onerror = () => resolve();
          }),
        ),
      );
      await new Promise((r) => setTimeout(r, 300));
      if (!cancelled) window.print();
    })();
    return () => {
      cancelled = true;
    };
  }, [payload]);

  return (
    <div className="mcs-paper min-h-screen bg-muted/60 pb-10" dir={payload?.locale === "ar" || (!payload && locale === "ar") ? "rtl" : "ltr"}>
      <style>{PAGE_CSS}</style>
      <div className="mcs-screen-only sticky top-0 z-10 flex h-14 items-center gap-2 border-b border-border bg-card px-3 lg:px-4">
        <Button variant="ghost" size="sm" asChild>
          <Link href="/studio">
            <ArrowLeft className="rtl:rotate-180" />
            {t("sheet.back")}
          </Link>
        </Button>
        <span className="flex-1" />
        <Button variant="electric" size="sm" onClick={() => window.print()} disabled={!payload}>
          <Printer />
          {t("sheet.print")}
        </Button>
      </div>

      {payload ? (
        <div className="mt-6 overflow-x-auto print:mt-0">
          <div className="mx-auto w-fit shadow-md print:shadow-none">
            <SpecSheet payload={payload} />
          </div>
        </div>
      ) : missing ? (
        <div className="mx-auto mt-16 max-w-lg px-4">
          <EmptyState
            icon={<FileText />}
            title={t("sheet.missing")}
            description={t("sheet.missingHint")}
          />
        </div>
      ) : null}
    </div>
  );
}
