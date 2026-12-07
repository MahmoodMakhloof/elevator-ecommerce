"use client";

/**
 * «ادفع قبل …»: the payment deadline of an order waiting for the customer's
 * transfer (API `paymentDueAt`; null → nothing). A live countdown under the
 * date; once it passes, one calm sentence on what to do. Store and cabin orders.
 */
import { useEffect, useState } from "react";
import { Clock } from "lucide-react";
import { useV10, v10Date } from "@/lib/i18n/v10";
import { cn } from "@/lib/utils";

function useNow(active: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [active]);
  return now;
}

export function PayDeadline({ dueAt, className }: { dueAt: string | null | undefined; className?: string }) {
  const c = useV10();
  const target = dueAt ? new Date(dueAt).getTime() : NaN;
  const valid = Number.isFinite(target);
  const now = useNow(valid);
  if (!valid) return null;
  const s = Math.max(0, Math.floor((target - now) / 1000));
  const overdue = s === 0;
  const days = Math.floor(s / 86400);
  const rest = s % 86400;
  const clock = [Math.floor(rest / 3600), Math.floor((rest % 3600) / 60), rest % 60].map((v) => String(v).padStart(2, "0")).join(":");
  return (
    <section
      role="status"
      data-testid="pay-deadline"
      className={cn(
        "flex items-start gap-3 rounded-lg px-4 py-3",
        overdue ? "bg-destructive-soft text-destructive" : "bg-signal-soft text-signal-soft-foreground",
        className,
      )}
    >
      <Clock aria-hidden className="mt-0.5 size-5 shrink-0" strokeWidth={1.75} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="m-0 text-[15px] font-semibold">{c.pay.title(v10Date(dueAt, c.ar, true))}</p>
        <p className="m-0 text-[13px] leading-relaxed">{overdue ? c.pay.overdue : c.pay.body}</p>
      </div>
      {!overdue && (
        <span className="flex shrink-0 flex-col items-end gap-0.5">
          <span className="text-xs">{c.pay.left}</span>
          <span className="flex items-baseline gap-1 text-[15px] font-bold">
            {days > 0 ? <span>{c.pay.days(days)}</span> : null}
            <span dir="ltr" className="tabular">{clock}</span>
          </span>
        </span>
      )}
    </section>
  );
}
