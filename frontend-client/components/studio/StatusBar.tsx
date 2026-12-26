"use client";

import { AlertTriangle, CheckCircle2, XCircle } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { useStudioText, type StudioKey } from "@/lib/cabin/studio-i18n";
import { useCabinDesignStore } from "@/lib/store/cabinDesign.store";
import { useStudioUiStore } from "@/lib/store/studioUi.store";
import { cn } from "@/lib/utils";
import { StudioPrice } from "./StudioPrice";
import { fill } from "./tools";
import { useEngineering } from "./useEngineering";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <span className="flex shrink-0 items-baseline gap-1.5">
      <span className="text-muted-foreground">{label}</span>
      {children}
    </span>
  );
}

/** A number in CAD style: monospace, always left-to-right. */
function Num({ children }: { children: React.ReactNode }) {
  return (
    <span dir="ltr" className="font-mono text-[11.5px] font-medium tabular-nums text-foreground">
      {children}
    </span>
  );
}

/** Pro-only bottom strip: the cabin's key figures and the worst engineering check. */
export function StatusBar({ className }: { className?: string }) {
  const t = useStudioText();
  const { locale } = useI18n();
  const d = useCabinDesignStore((s) => s.dimensions);
  const doorCount = useCabinDesignStore((s) => s.doors.length);
  const ratedLoadKg = useCabinDesignStore((s) => s.ratedLoadKg);
  const setTool = useStudioUiStore((s) => s.setTool);
  const eng = useEngineering();

  const load = ratedLoadKg ?? eng.recommendedLoadKg;
  const errors = eng.checks.filter((c) => c.level === "error").length;
  const warnings = eng.checks.filter((c) => c.level === "warning").length;
  const [icon, tone, key, n] =
    eng.worst === "error"
      ? [XCircle, "text-destructive bg-destructive-soft", "status.errors" as StudioKey, errors]
      : eng.worst === "warning"
        ? [AlertTriangle, "text-warning bg-warning-soft", "status.warnings" as StudioKey, warnings]
        : [CheckCircle2, "text-success bg-success-soft", "status.ok" as StudioKey, 0];
  const Icon = icon;
  const first = eng.checks.find((c) => c.level === eng.worst);

  const dot = <span aria-hidden className="size-0.5 shrink-0 rounded-full bg-border-strong" />;

  return (
    <footer
      className={cn(
        "flex h-8 shrink-0 items-center gap-3 overflow-x-auto whitespace-nowrap border-t border-border bg-card px-4 text-xs [scrollbar-width:none]",
        className,
      )}
    >
      <Field label={t("status.size")}>
        <Num>
          {d.widthMm} × {d.depthMm} × {d.heightMm}
        </Num>
        <span className="text-muted-foreground">{t("unit.mm")}</span>
      </Field>
      {dot}
      <Field label={t("status.area")}>
        <Num>{eng.areaM2.toFixed(2)}</Num>
        <span className="text-muted-foreground">{t("unit.m2")}</span>
      </Field>
      {dot}
      <Field label={t("status.load")}>
        <Num>{load}</Num>
        <span className="text-muted-foreground">{t("unit.kg")}</span>
      </Field>
      {dot}
      <Field label={t("status.capacity")}>
        <Num>{eng.persons}</Num>
        <span className="text-muted-foreground">{t("unit.persons")}</span>
      </Field>
      {dot}
      <Field label={t("status.doors")}>
        <Num>{doorCount}</Num>
      </Field>

      <span className="flex-1" />

      <button
        type="button"
        onClick={() => setTool("engineering")}
        title={first ? first.message[locale] : undefined}
        className={cn(
          "flex h-6 shrink-0 items-center gap-1.5 rounded-md px-2.5 font-medium transition-opacity hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          tone,
        )}
      >
        <Icon className="size-3.5" aria-hidden />
        {fill(t(key), { n })}
      </button>
    </footer>
  );
}

/**
 * The phone layout's status line, in the editor sheet's header: size,
 * area and the price on one small line; in Pro, the worst engineering check as a chip that
 * opens the Engineering tool (what the desktop status bar's button does).
 */
export function SheetStatus({ className }: { className?: string }) {
  const t = useStudioText();
  const { locale } = useI18n();
  const d = useCabinDesignStore((s) => s.dimensions);
  const pro = useStudioUiStore((s) => s.mode === "pro");
  const setTool = useStudioUiStore((s) => s.setTool);
  const eng = useEngineering();
  const count = eng.checks.filter((c) => c.level === eng.worst).length;
  const [Icon, tone, key] =
    eng.worst === "error"
      ? [XCircle, "text-destructive bg-destructive-soft", "status.errors" as StudioKey]
      : eng.worst === "warning"
        ? [AlertTriangle, "text-warning bg-warning-soft", "status.warnings" as StudioKey]
        : [CheckCircle2, "text-success bg-success-soft", "status.ok" as StudioKey];
  const first = eng.checks.find((c) => c.level === eng.worst);

  const checkLabel = fill(t(key), { n: count });
  return (
    <div className={cn("flex min-w-0 items-center gap-2 text-xs text-muted-foreground", className)}>
      {/* Compact: «2300×1400×1100 مم · 1.54 م²» fits a 360px phone; the field names stay for screen readers. */}
      <p className="flex min-w-0 flex-1 items-center gap-1.5 whitespace-nowrap">
        <span className="sr-only">{t("status.size")}</span>
        <span dir="ltr" className="font-medium tabular-nums text-foreground">
          {d.widthMm}×{d.depthMm}×{d.heightMm}
        </span>
        <span>{t("unit.mm")}</span>
        <span aria-hidden className="size-0.5 shrink-0 rounded-full bg-border-strong" />
        <span className="sr-only">{t("status.area")}</span>
        <span dir="ltr" className="font-medium tabular-nums text-foreground">
          {eng.areaM2.toFixed(2)}
        </span>
        <span>{t("unit.m2")}</span>
      </p>
      <StudioPrice inline />
      {pro && (
        <button
          type="button"
          onClick={() => setTool("engineering")}
          aria-label={checkLabel}
          title={first ? first.message[locale] : checkLabel}
          className={cn(
            // Icon-only badge (its text is the accessible name); the touch area reaches 44px.
            "relative flex size-7 shrink-0 items-center justify-center rounded-full after:absolute after:-inset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            tone,
          )}
        >
          <Icon className="size-4" aria-hidden />
          {eng.worst !== "ok" && count > 0 && (
            <span
              aria-hidden
              className="absolute -end-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-current px-1 text-xs font-bold tabular-nums leading-none"
            >
              <span className="text-card">{count}</span>
            </span>
          )}
        </button>
      )}
    </div>
  );
}
