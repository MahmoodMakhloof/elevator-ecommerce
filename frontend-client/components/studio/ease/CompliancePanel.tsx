"use client";

import { AlertOctagon, AlertTriangle, Check, CheckCircle2, Info, ScanEye, ShieldCheck, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { complianceSummary, type ComplianceCheck, type ComplianceStatus } from "@/lib/cabin/compliance";
import { useStudioText } from "@/lib/cabin/studio-i18n";
import { useStudioEaseStore } from "@/lib/store/studioEase.store";
import { useStudioUiStore } from "@/lib/store/studioUi.store";
import { cn } from "@/lib/utils";
import { ToggleRow, undoToast } from "../panels/shared";
import { fill } from "../tools";
import { makeCompliant, useCompliance } from "./useCompliance";

export const STATUS_STYLE: Record<ComplianceStatus, { icon: typeof CheckCircle2; chip: string; key: "comp.pass" | "comp.warn" | "comp.fail" | "comp.info" }> = {
  pass: { icon: CheckCircle2, chip: "border-success/30 bg-success-soft text-success", key: "comp.pass" },
  warn: { icon: AlertTriangle, chip: "border-warning/30 bg-warning-soft text-warning", key: "comp.warn" },
  fail: { icon: AlertOctagon, chip: "border-destructive/30 bg-destructive-soft text-destructive", key: "comp.fail" },
  info: { icon: ScanEye, chip: "border-border bg-muted text-muted-foreground", key: "comp.info" },
};

/** A pass / advice / required / check-on-site chip. */
export function StatusChip({ status, className }: { status: ComplianceStatus; className?: string }) {
  const t = useStudioText();
  const { icon: Icon, chip, key } = STATUS_STYLE[status];
  return (
    <span className={cn("inline-flex h-5 shrink-0 items-center gap-1 rounded-md border px-1.5 text-[10px] font-semibold", chip, className)}>
      <Icon className="size-3" aria-hidden />
      {t(key)}
    </span>
  );
}

/** «خليها مطابقة» with its toast (an Undo when something changed). */
export function useMakeCompliant() {
  const t = useStudioText();
  return () => {
    const n = makeCompliant();
    if (n) undoToast(fill(t("comp.fixed"), { n }), t("action.undo"));
    else toast(t("comp.nothing"), { position: "bottom-center" });
  };
}

function CheckRow({ check }: { check: ComplianceCheck }) {
  const t = useStudioText();
  const { locale } = useI18n();
  const focusOn = useStudioUiStore((s) => s.focusOn);
  const open = check.status === "warn" || check.status === "fail";
  return (
    <li
      data-compliance={check.id}
      data-status={check.status}
      className={cn(
        "rounded-lg border p-3",
        check.status === "fail" ? "border-destructive/30" : check.status === "warn" ? "border-warning/30" : "border-border",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <h4 className="text-xs font-semibold leading-snug text-foreground">{check.title[locale]}</h4>
        <StatusChip status={check.status} />
      </div>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{check.detail[locale]}</p>
      <div className="mt-2 flex items-center justify-between gap-2">
        <span className="font-mono text-[10px] text-muted-foreground" dir="ltr">
          {check.standard}
        </span>
        {open && (
          <button
            type="button"
            onClick={() => focusOn(check.tool, check.tool === "layout" ? (check.id === "MIRROR_TURN" ? "MIRROR" : "HANDRAIL") : null)}
            className="rounded text-[11px] font-medium text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
          >
            {t("comp.edit")}
          </button>
        )}
      </div>
    </li>
  );
}

/** «مطابقة المعايير»: the accessibility and load checks, the toggle and the one-click fix. */
export function CompliancePanel() {
  const t = useStudioText();
  const checks = useCompliance();
  const accessible = useStudioEaseStore((s) => s.accessible);
  const setAccessible = useStudioEaseStore((s) => s.setAccessible);
  const fixAll = useMakeCompliant();
  const sum = complianceSummary(checks);
  const fixable = checks.some((c) => c.fixable && (c.status === "warn" || c.status === "fail"));

  return (
    <div className="space-y-4" data-studio-compliance>
      <p className="flex items-start gap-2 rounded-md border border-border bg-muted/40 px-3 py-2 text-[11px] leading-relaxed text-muted-foreground">
        <Info className="mt-px size-3.5 shrink-0" aria-hidden />
        {t("comp.disclaimer")}
      </p>

      <ToggleRow label={t("comp.accessible")} hint={t("comp.accessibleHint")} checked={accessible} onChange={setAccessible} />

      <div className="flex flex-wrap items-center gap-1.5" aria-live="polite">
        <StatusChip status="pass" className="h-6 px-2 text-[11px]" />
        <span className="text-xs tabular-nums text-muted-foreground">{sum.pass}</span>
        <StatusChip status="warn" className="ms-2 h-6 px-2 text-[11px]" />
        <span className="text-xs tabular-nums text-muted-foreground">{sum.warn}</span>
        <StatusChip status="fail" className="ms-2 h-6 px-2 text-[11px]" />
        <span className="text-xs tabular-nums text-muted-foreground">{sum.fail}</span>
        <span className="sr-only">{fill(t("comp.summary"), { pass: sum.pass, warn: sum.warn, fail: sum.fail })}</span>
      </div>

      <div className="space-y-1.5">
        <Button type="button" variant="electric" className="w-full" onClick={fixAll} disabled={!fixable}>
          <Wand2 aria-hidden />
          {t("comp.fixAll")}
        </Button>
        <p className="text-center text-[11px] text-muted-foreground">{fixable ? t("comp.fixAllHint") : t("comp.nothing")}</p>
      </div>

      <ul className="space-y-2">
        {checks.map((c) => (
          <CheckRow key={c.id} check={c} />
        ))}
      </ul>
    </div>
  );
}

/** A small status button (canvas toolbar): opens the panel; shows how many need a look. */
export function CompliancePill({ className }: { className?: string }) {
  const t = useStudioText();
  const checks = useCompliance();
  const focusOn = useStudioUiStore((s) => s.focusOn);
  const open = checks.filter((c) => c.status === "warn" || c.status === "fail").length;
  const fail = checks.some((c) => c.status === "fail");
  const label = open ? fill(t("comp.pill"), { n: open }) : t("comp.pillOk");
  return (
    <button
      type="button"
      onClick={() => focusOn("compliance")}
      aria-label={label}
      title={label}
      className={cn(
        "inline-flex h-8 items-center gap-1.5 rounded-md border px-2 text-[11px] font-semibold shadow-xs outline-none backdrop-blur transition-colors focus-visible:ring-2 focus-visible:ring-ring",
        // Advice alone stays quiet (a plain chip); only a requirement turns it red.
        !open ? STATUS_STYLE.pass.chip : fail ? STATUS_STYLE.fail.chip : "border-border bg-card/90 text-warning",
        className,
      )}
    >
      <ShieldCheck className="size-4" aria-hidden />
      {open ? <span className="tabular-nums">{open}</span> : <Check className="size-4" aria-hidden strokeWidth={1.75} />}
    </button>
  );
}
