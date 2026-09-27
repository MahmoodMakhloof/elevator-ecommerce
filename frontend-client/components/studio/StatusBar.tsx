"use client";

import { AlertTriangle, CheckCircle2, XCircle } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { useStudioText, type StudioKey } from "@/lib/cabin/studio-i18n";
import { useCabinDesignStore } from "@/lib/store/cabinDesign.store";
import { useStudioUiStore } from "@/lib/store/studioUi.store";
import { cn } from "@/lib/utils";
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
          "flex h-6 shrink-0 items-center gap-1.5 rounded-full px-2.5 font-medium transition-opacity hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          tone,
        )}
      >
        <Icon className="size-3.5" aria-hidden />
        {fill(t(key), { n })}
      </button>
    </footer>
  );
}
