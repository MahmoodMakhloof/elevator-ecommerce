"use client";

/**
 * Cabin order (buyer journey, v10): the remaining 60% «يُدفع نقدًا للمصنع عند
 * التسليم», the factory's shipping note / expected arrival once shipped, and
 * «إلغاء الطلب» (until a factory accepts it) behind a confirm sheet
 * (POST /cabin/orders/:id/cancel { reason? }).
 */
import { useState } from "react";
import { Banknote, Loader2, Truck } from "lucide-react";
import { toast } from "sonner";
import { apiClient } from "@/lib/api/client";
import type { CabinOrder } from "@/lib/cabin/types";
import { useV10, v10Date } from "@/lib/i18n/v10";
import { Price } from "@/components/v2/Price";
import { Sheet } from "@/components/v2/Sheet";

const errorText = (err: unknown, fallback: string) => {
  const m = (err as { response?: { data?: { message?: unknown } } })?.response?.data?.message;
  return typeof m === "string" && m ? m : Array.isArray(m) && typeof m[0] === "string" ? m[0] : fallback;
};

/** Total − deposit, paid in cash to the factory on delivery. */
export function CabinRemainingCard({ order }: { order: CabinOrder }) {
  const c = useV10();
  const rest = order.remainingAmount;
  if (rest == null || !(Number(rest) > 0) || order.status === "CANCELLED") return null;
  return (
    <section data-testid="cabin-remaining" className="flex items-center gap-3 rounded-lg bg-card p-4 shadow-1">
      <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-action-soft text-action-text">
        <Banknote className="size-5" strokeWidth={1.75} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-[15px] font-semibold">{c.cabin.remainingTitle}</span>
        <span className="text-[13px] text-muted-foreground">{c.cabin.remainingBody}</span>
      </span>
      <Price amount={Number(rest)} currency={order.currency} size="sm" className="shrink-0" />
    </section>
  );
}

/** Once shipped: the factory's note (carrier, driver phone…) and the expected arrival. */
export function CabinShippingCard({ order }: { order: CabinOrder }) {
  const c = useV10();
  if (order.status !== "SHIPPED" || (!order.shippingNote && !order.shippingEta)) return null;
  return (
    <section data-testid="cabin-shipping" className="flex items-start gap-3 rounded-lg bg-card p-4 shadow-1">
      <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-action-soft text-action-text">
        <Truck className="size-5" strokeWidth={1.75} />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <p className="m-0 text-[15px] font-semibold">{c.cabin.shippedTitle}</p>
        <dl className="m-0 flex flex-col gap-1 text-sm">
          {order.shippingEta ? (
            <div className="flex flex-wrap items-baseline gap-x-2">
              <dt className="text-muted-foreground">{c.cabin.eta}</dt>
              <dd className="m-0 font-medium">{v10Date(order.shippingEta, c.ar)}</dd>
            </div>
          ) : null}
          {order.shippingNote ? (
            <div className="flex flex-col gap-0.5">
              <dt className="text-muted-foreground">{c.cabin.factoryNote}</dt>
              <dd className="m-0 whitespace-pre-line break-words">{order.shippingNote}</dd>
            </div>
          ) : null}
        </dl>
      </div>
    </section>
  );
}

/** «إلغاء الطلب» while `canCancel`: a quiet danger link and a confirm sheet with an optional reason. */
export function CabinCancel({ order, onCancelled }: { order: CabinOrder; onCancelled: (o: CabinOrder) => void }) {
  const c = useV10();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  if (!order.canCancel) return null;
  const send = async () => {
    setBusy(true);
    try {
      const next = await apiClient.cancelCabinOrder(order.id, reason.trim() || undefined);
      toast.success(c.cabin.cancelled);
      setOpen(false);
      onCancelled(next);
    } catch (err) {
      toast.error(errorText(err, c.common.failed));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <button
        type="button"
        data-testid="cabin-cancel"
        onClick={() => setOpen(true)}
        className="focus-ring flex min-h-11 w-full items-center justify-center rounded-md text-sm font-semibold text-destructive"
      >
        {c.cabin.cancel}
      </button>
      <Sheet
        open={open}
        onOpenChange={(v) => !busy && setOpen(v)}
        title={c.cabin.cancelTitle}
        description={c.cabin.cancelBody}
        closeLabel={c.common.close}
        footer={
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => void send()}
              disabled={busy}
              aria-busy={busy}
              className="focus-ring press flex h-12 w-full items-center justify-center gap-2 rounded-md bg-destructive text-[15px] font-semibold text-destructive-foreground disabled:opacity-60"
            >
              {busy && <Loader2 aria-hidden className="size-5 animate-spin" />}
              {c.cabin.confirm}
            </button>
            <button type="button" onClick={() => setOpen(false)} disabled={busy} className="focus-ring flex min-h-11 items-center justify-center rounded-md text-sm font-semibold text-muted-foreground">
              {c.cabin.keep}
            </button>
          </div>
        }
      >
        <label className="flex flex-col gap-2 text-[13px] font-semibold">
          <span>
            {c.cabin.reason} <span className="font-normal text-muted-foreground">({c.common.optional})</span>
          </span>
          <textarea
            value={reason}
            maxLength={500}
            rows={3}
            onChange={(e) => setReason(e.target.value)}
            placeholder={c.cabin.reasonPlaceholder}
            className="w-full rounded-md border-[1.5px] border-input bg-card px-3 py-2 text-[15px] font-normal outline-none focus:border-action focus:shadow-focus"
          />
        </label>
      </Sheet>
    </>
  );
}
