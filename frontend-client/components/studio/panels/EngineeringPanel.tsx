"use client";

import { AlertOctagon, AlertTriangle, CheckCircle2, Info } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useI18n } from "@/lib/i18n";
import type { CheckLevel } from "@/lib/cabin/engineering";
import { useStudioText } from "@/lib/cabin/studio-i18n";
import { QUOTE_FAILED, QUOTE_THROTTLED, useCabinDesignStore } from "@/lib/store/cabinDesign.store";
import { cn } from "@/lib/utils";
import { fill } from "../tools";
import { useEngineering } from "../useEngineering";

const LEVEL: Record<CheckLevel, { icon: typeof CheckCircle2; className: string; soft: string }> = {
  ok: { icon: CheckCircle2, className: "text-success", soft: "bg-success-soft" },
  warning: { icon: AlertTriangle, className: "text-warning", soft: "bg-warning-soft" },
  error: { icon: AlertOctagon, className: "text-destructive", soft: "bg-destructive-soft" },
};

/** Pro: the full EN 81-20 advisory read-out. */
export function EngineeringPanel() {
  const t = useStudioText();
  const { areaM2, maxAreaForLoadM2, persons, recommendedLoadKg } = useEngineering();
  const ratedLoadKg = useCabinDesignStore((s) => s.ratedLoadKg);
  const over = areaM2 > maxAreaForLoadM2 + 0.005;

  const tiles = [
    { label: t("eng.area"), value: areaM2.toFixed(2), unit: t("unit.m2"), tone: over ? "text-destructive" : "" },
    {
      label: t("eng.load"),
      value: String(ratedLoadKg ?? recommendedLoadKg),
      unit: t("unit.kg"),
      note: ratedLoadKg === null ? t("eng.auto") : undefined,
    },
    { label: t("eng.persons"), value: String(persons) },
    { label: t("eng.maxArea"), value: maxAreaForLoadM2.toFixed(2), unit: t("unit.m2") },
  ];

  return (
    <div className="space-y-5">
      <dl className="grid grid-cols-2 gap-2">
        {tiles.map((tile) => (
          <div key={tile.label} className="rounded-md border border-border bg-muted/40 px-3 py-2.5">
            <dt className="flex items-center justify-between text-xs text-muted-foreground">
              {tile.label}
              {tile.note && <span className="rounded bg-accent px-1 text-xs text-primary">{tile.note}</span>}
            </dt>
            <dd className={cn("mt-0.5 text-lg font-semibold tabular-nums text-foreground", tile.tone)} dir="ltr">
              {tile.value}
              {tile.unit && <span className="ms-1 text-xs font-normal text-muted-foreground">{tile.unit}</span>}
            </dd>
          </div>
        ))}
      </dl>
      <CheckList />
    </div>
  );
}

/** The checks, the quote error (if any) and the advisory disclaimer. Shared by Pro's panel and Simple's dialog. */
export function CheckList() {
  const t = useStudioText();
  const { locale } = useI18n();
  const { checks } = useEngineering();
  const quoteErrorRaw = useCabinDesignStore((s) => s.quoteError);
  // A rate-limited quote shows localized "retrying shortly" text, never the raw 429 message.
  // A price that never came back (QUOTE_FAILED) says nothing about the design: the top bar's
  // price pill shows it with Retry, so the checks list stays about the design itself.
  const quoteError =
    quoteErrorRaw === QUOTE_THROTTLED ? t("price.throttled") : quoteErrorRaw === QUOTE_FAILED ? null : quoteErrorRaw;

  return (
    <div className="space-y-3">
      <h3 className="text-[13px] font-medium text-text-muted">{t("eng.checks")}</h3>
      <ul className="space-y-1.5">
        {checks.map((c, i) => {
          const { icon: Icon, className, soft } = LEVEL[c.level];
          return (
            <li key={`${c.code}-${i}`} className="flex items-start gap-2.5 rounded-md border border-border p-2.5">
              <span className={cn("mt-px flex size-6 shrink-0 items-center justify-center rounded-full", soft, className)}>
                <Icon className="size-3.5" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-xs leading-relaxed text-foreground">{c.message[locale]}</span>
                {c.code !== "OK" && (
                  <span className="mt-0.5 block font-mono text-xs text-muted-foreground" dir="ltr">
                    {c.code}
                  </span>
                )}
              </span>
            </li>
          );
        })}
      </ul>
      {quoteError && (
        <Alert variant="destructive" className="p-3 [&>svg]:start-3 [&>svg]:top-3">
          <AlertOctagon className="size-4" aria-hidden />
          <AlertTitle className="text-xs font-semibold">{t("eng.quoteError")}</AlertTitle>
          <AlertDescription className="text-xs">{quoteError}</AlertDescription>
        </Alert>
      )}
      <p className="flex items-start gap-1.5 text-xs leading-relaxed text-muted-foreground">
        <Info className="mt-px size-3.5 shrink-0" aria-hidden />
        {t("eng.disclaimer")}
      </p>
    </div>
  );
}

/** Simple mode's inspector footer: a friendly verdict that opens the check list. */
export function EngineeringPill() {
  const t = useStudioText();
  const { persons, worst } = useEngineering();
  const ok = worst === "ok";
  return (
    <Dialog>
      <DialogTrigger asChild>
        <button
          type="button"
          className={cn(
            "flex w-full items-center justify-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            ok
              ? "border-success/30 bg-success-soft text-success hover:border-success/50"
              : worst === "error"
                ? "border-destructive/30 bg-destructive-soft text-destructive hover:border-destructive/50"
                : "border-warning/30 bg-warning-soft text-warning hover:border-warning/50",
          )}
        >
          {ok ? (
            <>
              {fill(t("eng.pillOk"), { n: persons })}
              <span aria-hidden className="h-3 w-px bg-current opacity-30" />
              <CheckCircle2 className="size-3.5" aria-hidden />
            </>
          ) : (
            <>
              <AlertTriangle className="size-3.5" aria-hidden />
              {t("eng.pillReview")}
            </>
          )}
        </button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{t("eng.dialog")}</DialogTitle>
          <DialogDescription>{t("eng.dialogHint")}</DialogDescription>
        </DialogHeader>
        <CheckList />
      </DialogContent>
    </Dialog>
  );
}
