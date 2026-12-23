"use client";

/**
 * «المرحلة 2 من 5: العروض» over a thin five-part line: a quote request's floors where the
 * numbered FloorIndicator has no room (a side card, a list card). Same colours: done =
 * action, current = signal, upcoming = border. One sentence for screen readers.
 */
import { useI18n } from "@/lib/i18n";
import { useV2 } from "@/lib/i18n/v2";
import { MARKET_FLOORS } from "@/lib/market/floors";
import { cn } from "@/lib/utils";

export function StageLine({ current, className }: { current: number; className?: string }) {
  const { locale } = useI18n();
  const c = useV2();
  const total = MARKET_FLOORS.length;
  const at = Math.max(0, Math.min(current, total));
  const floor = MARKET_FLOORS[at];
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <p className="m-0 text-sm text-muted-foreground tabular">
        {floor ? (
          <>
            {c.market.stageOf(at + 1, total)} <strong className="font-bold text-foreground">{locale === "ar" ? floor.ar : floor.en}</strong>
          </>
        ) : (
          c.market.stagesDone
        )}
      </p>
      <span aria-hidden className="flex gap-1">
        {MARKET_FLOORS.map((f, i) => (
          <span key={f.key} className={cn("h-1.5 flex-1 rounded-full transition-colors duration-300", i < at ? "bg-action" : i === at ? "bg-signal" : "bg-border")} />
        ))}
      </span>
    </div>
  );
}
