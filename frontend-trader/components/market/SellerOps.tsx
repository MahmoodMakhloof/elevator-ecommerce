"use client";

/**
 * Seller follow-ups on an open-market request (v10):
 *  - DeclineDialog: «غير متاح» with a reason (OUT_OF_STOCK | NOT_MY_CATEGORY |
 *    PRICE_UNKNOWN | OTHER + note) → POST /trader/market/requests/:id/decline
 *  - TraderDealCard: «هل تمت الصفقة؟» once a customer revealed my contact on my
 *    offer → POST /trader/market/offers/:offerId/deal { SOLD | NOT_SOLD, amount? };
 *    400 DEAL_REPORT_TOO_SOON (before 48 h) shows a friendly sentence.
 */
import * as React from "react";
import { Handshake, Loader2 } from "lucide-react";
import { toast } from "react-hot-toast";

import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { apiClient, type DeclineReason, type TraderDealOutcome } from "@/lib/api/client";
import { getErrorMessage } from "@/lib/api/errors";
import { useI18n } from "@/lib/i18n";
import { parseAmount, useV10 } from "@/lib/i18n/v10";
import { cn } from "@/lib/utils";

const REASONS: DeclineReason[] = ["OUT_OF_STOCK", "NOT_MY_CATEGORY", "PRICE_UNKNOWN", "OTHER"];

const radio = (on: boolean) =>
  cn(
    "focus-ring press flex min-h-12 w-full items-center gap-3 rounded-md px-4 text-start text-sm font-semibold",
    on ? "border-2 border-action bg-action-soft text-action-text" : "border border-border bg-card text-foreground",
  );

function Dot({ on }: { on: boolean }) {
  return (
    <span aria-hidden className={cn("grid size-5 shrink-0 place-items-center rounded-full border-2", on ? "border-action" : "border-border-strong")}>
      <span className={cn("size-2 rounded-full", on ? "bg-action" : "bg-transparent")} />
    </span>
  );
}

export function DeclineDialog({
  requestId,
  open,
  onOpenChange,
  onDeclined,
}: {
  requestId: string;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onDeclined: () => void;
}) {
  const { t, locale } = useI18n();
  const c = useV10();
  const [reason, setReason] = React.useState<DeclineReason | null>(null);
  const [note, setNote] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  React.useEffect(() => {
    if (open) {
      setReason(null);
      setNote("");
    }
  }, [open]);

  const send = async () => {
    setBusy(true);
    try {
      await apiClient.declineMarketRequest(requestId, reason ? { reason, ...(note.trim() ? { note: note.trim().slice(0, 500) } : {}) } : undefined);
      onOpenChange(false);
      onDeclined();
    } catch (err) {
      toast.error(getErrorMessage(err, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent dir={locale === "ar" ? "rtl" : "ltr"} data-testid="decline-dialog">
        <DialogHeader>
          <DialogTitle>{c.decline.title}</DialogTitle>
          <DialogDescription>{c.decline.body}</DialogDescription>
        </DialogHeader>
        <div role="radiogroup" aria-label={c.decline.title} className="flex flex-col gap-2">
          {REASONS.map((r) => (
            <button key={r} type="button" role="radio" aria-checked={reason === r} onClick={() => setReason(r)} className={radio(reason === r)}>
              <Dot on={reason === r} />
              {c.decline.reasons[r]}
            </button>
          ))}
        </div>
        {reason === "OTHER" && (
          <label className="flex flex-col gap-2 text-sm font-medium">
            <span>
              {c.decline.note} <span className="font-normal text-muted-foreground">({c.common.optional})</span>
            </span>
            <Textarea value={note} maxLength={500} rows={3} placeholder={c.decline.notePlaceholder} onChange={(e) => setNote(e.target.value)} />
          </label>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            {c.common.cancel}
          </Button>
          <Button type="button" onClick={() => void send()} disabled={busy} aria-busy={busy}>
            {busy && <Loader2 aria-hidden className="size-4 animate-spin" />}
            {c.decline.confirm}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** «هل تمت الصفقة؟»: a card on the request page and its dialog (opened by ?deal= from the notification). */
export function TraderDealCard({
  offerId,
  currency,
  autoOpen = false,
}: {
  offerId: string;
  currency: string;
  autoOpen?: boolean;
}) {
  const { t, locale } = useI18n();
  const c = useV10();
  const [open, setOpen] = React.useState(autoOpen);
  const [outcome, setOutcome] = React.useState<TraderDealOutcome | null>(null);
  const [amount, setAmount] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [saved, setSaved] = React.useState<TraderDealOutcome | null>(null);
  React.useEffect(() => {
    if (autoOpen) setOpen(true);
  }, [autoOpen]);

  const n = parseAmount(amount);
  const amountBad = outcome === "SOLD" && amount.trim() !== "" && !(Number.isFinite(n) && n > 0);

  const send = async () => {
    if (!outcome || amountBad) return;
    setBusy(true);
    setNotice(null);
    try {
      await apiClient.reportTraderDeal(offerId, { outcome, ...(outcome === "SOLD" && amount.trim() ? { amount: n } : {}) });
      toast.success(c.deal.saved);
      setSaved(outcome);
      setOpen(false);
    } catch (err) {
      const data = (err as { response?: { data?: { code?: unknown; retryAt?: unknown } } })?.response?.data;
      if (data?.code === "DEAL_REPORT_TOO_SOON") {
        const at = typeof data.retryAt === "string" ? new Date(data.retryAt) : null;
        const when =
          at && !Number.isNaN(at.getTime())
            ? at.toLocaleString(locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })
            : "";
        setNotice(c.deal.tooSoon(when));
      } else {
        toast.error(getErrorMessage(err, t));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <section data-testid="trader-deal-card" className="flex flex-wrap items-center gap-3 rounded-lg bg-card p-4 shadow-1">
        <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-action-soft text-action-text">
          <Handshake className="size-5" strokeWidth={1.75} />
        </span>
        <p className="m-0 min-w-0 flex-1 text-sm font-semibold">
          {saved ? (
            <>
              {c.deal.yourAnswer}: <span className="font-normal">{saved === "SOLD" ? c.deal.sold : c.deal.notSold}</span>
            </>
          ) : (
            c.deal.card
          )}
        </p>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="focus-ring press h-11 shrink-0 rounded-md border-[1.5px] border-action px-4 text-[13px] font-semibold text-action-text"
        >
          {saved ? c.deal.change : c.deal.answer}
        </button>
      </section>

      <Dialog open={open} onOpenChange={(o) => !busy && setOpen(o)}>
        <DialogContent dir={locale === "ar" ? "rtl" : "ltr"} data-testid="trader-deal-dialog">
          <DialogHeader>
            <DialogTitle>{c.deal.title}</DialogTitle>
            <DialogDescription>{c.deal.body}</DialogDescription>
          </DialogHeader>
          <div role="radiogroup" aria-label={c.deal.title} className="flex flex-col gap-2">
            {(["SOLD", "NOT_SOLD"] as const).map((o) => (
              <button key={o} type="button" role="radio" aria-checked={outcome === o} onClick={() => setOutcome(o)} className={radio(outcome === o)}>
                <Dot on={outcome === o} />
                {o === "SOLD" ? c.deal.sold : c.deal.notSold}
              </button>
            ))}
          </div>
          {outcome === "SOLD" && (
            <label className="flex flex-col gap-2 text-sm font-medium">
              <span>
                {c.deal.amount} <span className="font-normal text-muted-foreground">({c.common.optional})</span>
              </span>
              <span className="flex h-12 items-center gap-2 rounded-md border-[1.5px] border-input bg-card px-3 focus-within:border-action">
                <input
                  inputMode="decimal"
                  dir="ltr"
                  maxLength={14}
                  value={amount}
                  aria-invalid={amountBad || undefined}
                  onChange={(e) => setAmount(e.target.value)}
                  className="h-full min-w-0 flex-1 bg-transparent text-base font-bold tabular-nums outline-none"
                />
                <span className="text-xs text-muted-foreground">{currency}</span>
              </span>
            </label>
          )}
          {notice && (
            <p role="status" className="m-0 rounded-md bg-signal-soft px-3 py-2 text-[13px] text-signal-soft-foreground">
              {notice}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={busy}>
              {c.common.cancel}
            </Button>
            <Button type="button" onClick={() => void send()} disabled={!outcome || busy || amountBad} aria-busy={busy}>
              {busy && <Loader2 aria-hidden className="size-4 animate-spin" />}
              {c.deal.confirm}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
