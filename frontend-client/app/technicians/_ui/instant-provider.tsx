"use client";

/**
 * «فني فوري» on the technician side: the pending-offer cards with a countdown
 * (on /provider) and my active instant jobs. Polls every 5 s while the tab is
 * visible. Accepting is first-come: a lost race says so plainly.
 */

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Loader2, MapPin, Timer, Zap } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { apiError, useMarket } from "@/components/market/shared";
import { servicesApi, type InstantActive, type InstantDues, type InstantPending } from "../_lib/api";
import { useJobEvents, pollMs } from "@/lib/market-chat/use-job-events";

/** Seconds left until `iso`, ticking once a second. */
export function useCountdown(iso: string | null | undefined, serverNow?: string): number {
  const [offset] = useState(() => (serverNow ? new Date(serverNow).getTime() - Date.now() : 0));
  const calc = useCallback(() => (iso ? Math.max(0, Math.round((new Date(iso).getTime() - (Date.now() + offset)) / 1000)) : 0), [iso, offset]);
  const [n, setN] = useState(calc);
  useEffect(() => {
    setN(calc());
    const t = setInterval(() => setN(calc()), 1000);
    return () => clearInterval(t);
  }, [calc]);
  return n;
}

export function fmtSeconds(n: number): string {
  const m = Math.floor(n / 60);
  const s = n % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function PendingCard({ item, serverTime, onDone }: { item: InstantPending; serverTime: string; onDone: () => void }) {
  const { L, name, place } = useMarket();
  const left = useCountdown(item.offerExpiresAt, serverTime);
  const [busy, setBusy] = useState<"accept" | "decline" | null>(null);
  const [eta, setEta] = useState(30);

  const accept = async () => {
    setBusy("accept");
    try {
      await servicesApi.instantAccept(item.id, eta);
      toast.success(L("قبلت الطلب. تحرك للعميل.", "Accepted. Head to the customer."));
      window.location.href = `/provider/instant/${item.id}`;
    } catch (err) {
      toast.error(apiError(err, L("لم يعد الطلب متاحًا", "The job is no longer available")));
      onDone();
    } finally {
      setBusy(null);
    }
  };
  const decline = async () => {
    setBusy("decline");
    try {
      await servicesApi.instantDecline(item.id);
    } catch {
      /* the next poll shows the truth */
    } finally {
      setBusy(null);
      onDone();
    }
  };
  if (left <= 0) return null;
  return (
    <li className="flex flex-col gap-3 rounded-lg border-2 border-primary bg-card p-4 shadow-1">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="m-0 flex items-center gap-1 text-xs font-semibold text-primary">
            <Zap aria-hidden className="size-4" />
            {L("طلب فني فوري", "Instant request")}
            {item.urgent && <span className="ms-2 rounded bg-signal-soft px-2 py-0.5 text-signal-soft-foreground">{L("عاجل", "Urgent")}</span>}
          </p>
          <h3 className="m-0 mt-1 text-base font-bold">{item.title}</h3>
          <p className="m-0 mt-1 flex flex-wrap items-center gap-2 text-[13px] text-muted-foreground">
            <span>{name(item.category)}</span>
            <span className="flex items-center gap-1">
              <MapPin aria-hidden className="size-3.5" />
              {item.distanceKm != null ? L(`${item.distanceKm.toFixed(1)} كم منك`, `${item.distanceKm.toFixed(1)} km away`) : place(item)}
            </span>
          </p>
        </div>
        <span role="timer" aria-label={L("الوقت المتبقي", "Time left")} className="flex shrink-0 items-center gap-1 rounded-md bg-ink px-2 py-1 text-sm font-bold text-white tabular">
          <Timer aria-hidden className="size-4" />
          {fmtSeconds(left)}
        </span>
      </div>
      <label className="flex items-center gap-2 text-sm">
        {L("سأصل خلال", "I will arrive in")}
        <select value={eta} onChange={(e) => setEta(Number(e.target.value))} className="h-10 rounded border bg-card px-2 text-sm">
          {[15, 30, 45, 60, 90, 120].map((m) => (
            <option key={m} value={m}>{L(`${m} دقيقة`, `${m} min`)}</option>
          ))}
        </select>
      </label>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="electric" disabled={busy !== null} onClick={() => void accept()}>
          {busy === "accept" && <Loader2 className="animate-spin" />}
          {L("اقبل", "Accept")}
        </Button>
        <Button variant="outline" disabled={busy !== null} onClick={() => void decline()}>
          {L("رفض", "Decline")}
        </Button>
      </div>
    </li>
  );
}

const STATE_LABEL: Record<string, [string, string]> = {
  ACCEPTED: ["قبلته", "Accepted"],
  EN_ROUTE: ["في الطريق", "On the way"],
  ARRIVED: ["وصلت", "Arrived"],
  REPORTED: ["بانتظار تأكيد الدفع", "Awaiting payment confirmation"],
  PAID: ["مكتمل", "Completed"],
  DISPUTED: ["اعتراض قيد المراجعة", "Objection under review"],
};

/** «عليك مستحقات لمونترا»: open commission invoices, and a firm line when they already pause new instant jobs. */
export function DuesBanner({ dues }: { dues: InstantDues | null | undefined }) {
  const { L, money } = useMarket();
  if (!dues || dues.open <= 0) return null;
  return (
    <div role={dues.blocked ? "alert" : "status"} className={`flex flex-col gap-2 rounded-lg px-4 py-3 text-sm ${dues.blocked ? "bg-signal-soft text-signal-soft-foreground" : "bg-muted"}`}>
      <p className="m-0 font-semibold">
        {dues.blocked
          ? L(`وصلت مستحقاتك لمونترا (${money(dues.open, dues.currency)}) إلى الحد المسموح، فتوقفت الطلبات الفورية الجديدة عنك حتى تسدد.`, `Your dues to Montra (${money(dues.open, dues.currency)}) reached the limit, so new instant jobs are paused until you pay.`)
          : L(`عليك مستحقات لمونترا: ${money(dues.open, dues.currency)} (${dues.count} فاتورة).`, `You owe Montra ${money(dues.open, dues.currency)} (${dues.count} invoice${dues.count === 1 ? "" : "s"}).`)}
      </p>
      <Link href={dues.link || "/account/charges"} className="focus-ring w-fit font-semibold text-action-text underline">
        {L("سدد من فواتير مونترا", "Pay under Montra invoices")}
      </Link>
    </div>
  );
}

/** Pending offers + my active instant jobs. Renders nothing when there is none. */
export function InstantInbox({ enabled }: { enabled: boolean }) {
  const { L, name } = useMarket();
  const [pending, setPending] = useState<{ items: InstantPending[]; serverTime: string } | null>(null);
  const [active, setActive] = useState<InstantActive[]>([]);
  const [dues, setDues] = useState<InstantDues | null>(null);
  const load = useCallback(() => {
    void servicesApi.instantPending().then((r) => { setPending(r); setDues(r.dues ?? null); }).catch(() => undefined);
    void servicesApi.instantActive().then((r) => setActive(r.items.filter((i) => i.state !== "PAID" && i.state !== "SETTLED"))).catch(() => undefined);
  }, []);
  const { live } = useJobEvents(enabled, load);
  useEffect(() => {
    if (!enabled) return;
    load();
    const t = setInterval(() => {
      if (document.visibilityState === "visible") load();
    }, pollMs(live, 5_000));
    return () => clearInterval(t);
  }, [enabled, load, live]);

  const offers = pending?.items ?? [];
  if (!offers.length && !active.length && !(dues && dues.open > 0)) return null;
  return (
    <section className="flex flex-col gap-3" aria-label={L("طلبات فورية", "Instant requests")}>
      <DuesBanner dues={dues} />
      {offers.length > 0 && (
        <ul className="m-0 flex list-none flex-col gap-3 p-0" aria-live="assertive">
          {offers.map((i) => (
            <PendingCard key={i.id} item={i} serverTime={pending!.serverTime} onDone={load} />
          ))}
        </ul>
      )}
      {active.length > 0 && (
        <ul className="m-0 flex list-none flex-col divide-y divide-divider rounded-lg bg-card p-0 shadow-1">
          {active.map((a) => (
            <li key={a.id}>
              <Link href={`/provider/instant/${a.id}`} className="focus-ring flex min-h-[64px] items-center justify-between gap-3 px-4 py-3">
                <span className="flex min-w-0 flex-col">
                  <span className="truncate font-medium">{a.title}</span>
                  <span className="text-[13px] text-muted-foreground">{name(a.category)}</span>
                </span>
                <span className="shrink-0 rounded-md bg-muted px-2 py-1 text-xs font-semibold">{L(...(STATE_LABEL[a.state] ?? [a.state, a.state]))}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
