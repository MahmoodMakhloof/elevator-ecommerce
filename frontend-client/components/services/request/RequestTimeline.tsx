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
        <CardContent className="flex items-center gap-3 p-5 text-sm">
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
      <CardContent className="p-6">
        <div className="flex items-center overflow-x-auto">
          {JOURNEY.map((step, idx) => {
            const reached = idx <= currentIndex;
            const current = idx === currentIndex;
            return (
              <div key={step.key} className="flex min-w-16 flex-1 items-center last:flex-none">
                <div className="flex flex-col items-center gap-2 text-center">
                  <div
                    className={cn(
                      "flex size-9 shrink-0 items-center justify-center rounded-full border-2 transition-colors",
                      reached && !current && "border-success bg-success-soft text-success",
                      current && "border-primary bg-primary text-primary-foreground shadow-sm",
                      !reached && "border-border bg-surface text-muted-foreground",
                    )}
                  >
                    {reached && !current ? (
                      <Check className="size-4" />
                    ) : (
                      <span className="text-xs font-bold">{idx + 1}</span>
                    )}
                  </div>
                  <span
                    className={cn(
                      "text-[11px] font-medium leading-tight",
                      reached ? "text-foreground" : "text-muted-foreground",
                    )}
                  >
                    {ar ? step.ar : step.en}
                  </span>
                </div>
                {idx < JOURNEY.length - 1 && (
                  <div
                    className={cn(
                      "mx-1.5 h-0.5 flex-1 rounded-full transition-colors sm:mx-2",
                      idx < currentIndex ? "bg-success" : "bg-border",
                    )}
                  />
                )}
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
