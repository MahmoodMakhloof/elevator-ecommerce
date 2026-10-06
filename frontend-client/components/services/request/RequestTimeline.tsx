"use client";

import { Ban, Check, XCircle } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";
import { JOURNEY } from "@/lib/services/labels";
import type { ServiceRequestStatus } from "@/lib/services/types";

interface Props {
  status: ServiceRequestStatus;
}

/**
 * The six-step booking journey (see `JOURNEY` in `lib/services/labels.ts`).
 * CANCELLED and DECLINED are terminal side-exits, not a point on that
 * journey, so they render a banner instead — the same convention
 * `app/(account)/orders/[id]/page.tsx` uses for a cancelled order.
 */
export function RequestTimeline({ status }: Props) {
  const { locale } = useI18n();
  const ar = locale === "ar";

  if (status === "CANCELLED" || status === "DECLINED") {
    const isCancelled = status === "CANCELLED";
    return (
      <Card
        className={cn(
          isCancelled ? "border-destructive/30 bg-destructive-soft" : "border-border bg-surface",
        )}
      >
        <CardContent className="flex items-center gap-3 p-5 text-small md:p-6">
          {isCancelled ? (
            <Ban className="size-5 shrink-0 text-destructive" />
          ) : (
            <XCircle className="size-5 shrink-0 text-muted-foreground" />
          )}
          <span className="font-medium text-foreground">
            {isCancelled
              ? ar
                ? "تم إلغاء هذا الطلب"
                : "This request was cancelled"
              : ar
                ? "تم رفض عرض السعر لهذا الطلب"
                : "The quote for this request was declined"}
          </span>
        </CardContent>
      </Card>
    );
  }

  // The last step whose `reachedAt` list includes the current status. Steps
  // are cumulative (e.g. QUOTED appears in "book", "pay", "visit" and
  // "quote"), so the highest matching index is the furthest point reached.
  const currentIndex = JOURNEY.reduce(
    (acc, step, idx) => (step.reachedAt.includes(status) ? idx : acc),
    0,
  );

  return (
    <Card>
      <CardContent className="p-4 sm:p-6">
        <h2 className="sr-only">{ar ? "مراحل الطلب" : "Request progress"}</h2>
        <ol className="flex items-start">
          {JOURNEY.map((step, idx) => {
            const reached = idx <= currentIndex;
            const current = idx === currentIndex;
            return (
              <li
                key={step.key}
                aria-current={current ? "step" : undefined}
                className="relative flex min-w-0 flex-1 flex-col items-center gap-2 text-center"
              >
                {/* Connector to the next step: runs from this circle's centre to the next one's. */}
                {idx < JOURNEY.length - 1 && (
                  <span
                    aria-hidden="true"
                    className={cn(
                      "absolute top-4 h-0.5 w-full start-1/2 sm:top-4.5",
                      idx < currentIndex ? "bg-success" : "bg-border",
                    )}
                  />
                )}
                <div
                  className={cn(
                    "relative flex size-8 shrink-0 items-center justify-center rounded-full border-2 transition-colors sm:size-9",
                    reached && !current && "border-success bg-success-soft text-success",
                    current && "border-primary bg-primary text-primary-foreground shadow-sm",
                    !reached && "border-border bg-surface text-muted-foreground",
                  )}
                >
                  {reached && !current ? (
                    <Check className="size-4" />
                  ) : (
                    <span className="text-caption font-bold">{idx + 1}</span>
                  )}
                </div>
                <span
                  className={cn(
                    "hidden w-full px-0.5 text-caption font-medium leading-tight sm:block",
                    reached ? "text-foreground" : "text-muted-foreground",
                  )}
                >
                  {ar ? step.ar : step.en}
                </span>
              </li>
            );
          })}
        </ol>
        {/* Phones: six labels don't fit 390px, so name only the current step. */}
        <p className="mt-3 text-center text-small text-muted-foreground sm:hidden">
          {ar
            ? `المرحلة ${currentIndex + 1} من ${JOURNEY.length} · `
            : `Step ${currentIndex + 1} of ${JOURNEY.length} · `}
          <span className="font-semibold text-foreground">
            {ar ? JOURNEY[currentIndex].ar : JOURNEY[currentIndex].en}
          </span>
        </p>
      </CardContent>
    </Card>
  );
}
