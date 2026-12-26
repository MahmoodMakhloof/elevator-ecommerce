"use client";

import { AlertTriangle, Factory, Loader2, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useStudioText } from "@/lib/cabin/studio-i18n";
import { useI18n } from "@/lib/i18n";
import { QUOTE_FAILED, QUOTE_THROTTLED, useCabinDesignStore } from "@/lib/store/cabinDesign.store";
import { cn, formatCurrency } from "@/lib/utils";
import { Tip } from "./Tip";

/**
 * The design's price, wherever it stands: the amount, «being priced», «couldn't, retry», or (when no factory
 * prices it automatically) that the price comes from the factories' offers. The server's own sentence for that
 * last case is English and about factories, not about the design, so it is never shown.
 * `inline`: the phone's status line, without the chip around it.
 */
export function StudioPrice({ inline = false }: { inline?: boolean }) {
  const t = useStudioText();
  const { locale } = useI18n();
  const quote = useCabinDesignStore((s) => s.quote);
  const loading = useCabinDesignStore((s) => s.quoteLoading);
  const error = useCabinDesignStore((s) => s.quoteError);
  const refresh = useCabinDesignStore((s) => s.refreshQuote);

  let body: React.ReactNode;
  if (quote && !error) {
    body = (
      <span className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
        {loading && <Loader2 className="size-3.5 animate-spin text-muted-foreground" aria-label={t("price.loading")} />}
        <span dir="ltr" className="tabular-nums">
          {formatCurrency(quote.total, locale, quote.currency)}
        </span>
      </span>
    );
  } else if (loading) {
    body = (
      <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
        <Loader2 className="size-3.5 animate-spin" aria-hidden />
        {t("price.pending")}
      </span>
    );
  } else if (error === QUOTE_FAILED) {
    // Nothing came back: say so and offer Retry (never an endless spinner).
    body = (
      <span className="flex items-center gap-1" data-testid="studio-price-failed">
        <Tip label={t("price.failed")} align="end">
          <span tabIndex={0} className="flex items-center gap-1 outline-none">
            <AlertTriangle className="size-4 shrink-0 text-warning" aria-hidden />
            <span className={cn("whitespace-nowrap text-sm font-medium text-foreground", inline ? "sr-only" : "max-2xl:sr-only")}>{t("price.failed")}</span>
          </span>
        </Tip>
        <Button variant="ghost" size="sm" className="-me-2 h-8 gap-1 px-2 text-sm font-semibold text-electric" onClick={() => void refresh()}>
          <RotateCw className="size-3.5" aria-hidden />
          {t("price.retry")}
        </Button>
      </span>
    );
  } else if (error === QUOTE_THROTTLED) {
    body = <span className="text-sm text-muted-foreground">{t("price.pending")}</span>;
  } else if (error) {
    // Only the price by offers: the review page sends the design to the factories.
    const label = (
      <span className="flex items-center gap-1.5 whitespace-nowrap text-[13px] font-medium text-foreground" data-testid="studio-price-offers">
        <Factory className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        {t(inline ? "price.offersShort" : "price.offers")}
      </span>
    );
    body = inline ? label : <Tip label={t("price.offersHint")} align="end">{label}</Tip>;
  } else return null;

  if (inline)
    return (
      <span className="shrink-0" aria-live="polite">
        <span className="sr-only">{t("price.label")}</span>
        {body}
      </span>
    );
  return (
    <div className="flex h-9 shrink-0 items-center gap-2 rounded-full border border-border bg-surface px-3 text-sm" aria-live="polite">
      {(quote || loading) && !error && <span className="text-xs font-medium text-muted-foreground">{t("price.label")}</span>}
      {body}
    </div>
  );
}
