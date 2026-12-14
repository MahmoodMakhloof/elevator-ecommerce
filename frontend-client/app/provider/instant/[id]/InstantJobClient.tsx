"use client";

/**
 * «فني فوري»: the technician's job screen. Offered: masked preview + accept
 * (first come) with a countdown. Mine: customer, address, contact, then
 * on the way → arrived → visit report → waiting for the customer's payment
 * confirmation. Payment is direct (cash / transfer). Once paid he sees what Montra takes
 * and what he keeps, and can object inside the dispute window.
 */

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Loader2, MapPin, Navigation, Phone } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { BackButton } from "@/components/v2/AppBar";
import { ErrorState, OfflineBanner } from "@/components/v2/StateView";
import { apiError, useMarket } from "@/components/market/shared";
import { servicesApi, type InstantProviderJob } from "../../../technicians/_lib/api";
import { DisputeBox, ReportCard } from "../../../technicians/_ui/instant";
import { fmtSeconds, useCountdown } from "../../../technicians/_ui/instant-provider";
import { ProviderGate, useMyProvider } from "../../_guard";
import { useJobEvents, pollMs } from "@/lib/market-chat/use-job-events";

export function InstantJobClient() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { L, name, place, money } = useMarket();
  const { me, error } = useMyProvider(`/provider/instant/${id}`);
  const [job, setJob] = useState<InstantProviderJob | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [eta, setEta] = useState(30);
  const hasProfile = !!me?.profile;

  const load = useCallback(() => {
    servicesApi
      .instantJob(id)
      .then((j) => {
        setJob(j);
        setErr(null);
      })
      .catch((e) => setErr(apiError(e, L("الطلب لم يعد متاحًا", "This job is no longer available"))));
  }, [id, L]);
  const { live } = useJobEvents(hasProfile, load);
  useEffect(() => {
    if (!hasProfile) return;
    load();
    const t = setInterval(() => {
      if (document.visibilityState === "visible") load();
    }, pollMs(live, 5_000));
    return () => clearInterval(t);
  }, [hasProfile, load, live]);

  const left = useCountdown(job?.offerExpiresAt ?? null);
  const act = async (key: string, fn: () => Promise<unknown>, ok?: string) => {
    setBusy(key);
    try {
      await fn();
      if (ok) toast.success(ok);
      load();
    } catch (e) {
      toast.error(apiError(e, L("تعذّر تنفيذ الإجراء", "Could not complete the action")));
      load();
    } finally {
      setBusy(null);
    }
  };

  return (
    <ProviderGate me={me} error={error}>
      <div data-v2 className="mx-auto flex max-w-2xl flex-col gap-4 px-4 py-6">
        <BackButton href="/provider" label={L("الطلبات", "Jobs")} />
        <OfflineBanner />
        {err && !job ? (
          <ErrorState message={err} onRetry={load} />
        ) : !job ? (
          <div className="h-40 animate-pulse rounded-lg bg-muted" />
        ) : (
          <>
            <header className="flex flex-col gap-1">
              <h1 className="m-0 text-xl font-bold">{job.title}</h1>
              <p className="m-0 text-[13px] text-muted-foreground">{[name(job.category), job.reference, place(job)].filter(Boolean).join(" · ")}</p>
            </header>
            {job.description && <p className="m-0 whitespace-pre-line rounded-lg bg-card p-4 text-sm shadow-1">{job.description}</p>}

            {!job.mine && job.state === "DISPATCHING" && (
              <section className="flex flex-col gap-3 rounded-lg border-2 border-primary bg-card p-4 shadow-1">
                <p className="m-0 flex items-center justify-between font-bold">
                  <span>{L("الطلب معروض عليك", "This job is offered to you")}</span>
                  <span role="timer" className="tabular">{fmtSeconds(left)}</span>
                </p>
                {job.distanceKm != null && <p className="m-0 text-sm text-muted-foreground">{L(`يبعد عنك ${job.distanceKm.toFixed(1)} كم`, `${job.distanceKm.toFixed(1)} km away`)}</p>}
                <label className="flex items-center gap-2 text-sm">
                  {L("سأصل خلال", "I will arrive in")}
                  <select value={eta} onChange={(e) => setEta(Number(e.target.value))} className="h-10 rounded border bg-card px-2 text-sm">
                    {[15, 30, 45, 60, 90, 120].map((m) => (
                      <option key={m} value={m}>{L(`${m} دقيقة`, `${m} min`)}</option>
                    ))}
                  </select>
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <Button variant="electric" disabled={busy !== null || left <= 0} onClick={() => void act("accept", () => servicesApi.instantAccept(id, eta), L("قبلت الطلب", "Accepted"))}>
                    {busy === "accept" && <Loader2 className="animate-spin" />}
                    {L("اقبل", "Accept")}
                  </Button>
                  <Button variant="outline" disabled={busy !== null} onClick={() => void servicesApi.instantDecline(id).finally(() => router.push("/provider"))}>
                    {L("رفض", "Decline")}
                  </Button>
                </div>
              </section>
            )}

            {job.mine && (
              <>
                <section className="flex flex-col gap-2 rounded-lg bg-card p-4 shadow-1">
                  <h2 className="m-0 text-base font-bold">{L("العميل والعنوان", "Customer and address")}</h2>
                  {job.customer?.name && <p className="m-0 text-sm">{job.customer.name}</p>}
                  {job.address?.line && (
                    <p className="m-0 flex items-center gap-1 text-sm">
                      <MapPin aria-hidden className="size-4" />
                      {job.address.line}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2">
                    {job.customer?.phone && (
                      <Button asChild variant="outline" size="sm">
                        <a href={`tel:${job.customer.phone}`}>
                          <Phone className="size-4" />
                          <bdi dir="ltr">{job.customer.phone}</bdi>
                        </a>
                      </Button>
                    )}
                    {job.customer?.whatsappUrl && (
                      <Button asChild variant="outline" size="sm">
                        <a href={job.customer.whatsappUrl} target="_blank" rel="noopener noreferrer">{L("واتساب", "WhatsApp")}</a>
                      </Button>
                    )}
                    {job.address?.latitude != null && job.address.longitude != null && (
                      <Button asChild variant="outline" size="sm">
                        <a href={`https://www.google.com/maps/dir/?api=1&destination=${job.address.latitude},${job.address.longitude}`} target="_blank" rel="noopener noreferrer">
                          <Navigation className="size-4" />
                          {L("الاتجاهات", "Directions")}
                        </a>
                      </Button>
                    )}
                  </div>
                </section>

                <div className="flex flex-col gap-2">
                  {job.can?.enRoute && (
                    <Button variant="electric" disabled={busy !== null} onClick={() => void act("route", () => servicesApi.instantEnRoute(id), L("تم إبلاغ العميل أنك في الطريق", "The customer knows you are on the way"))}>
                      {busy === "route" && <Loader2 className="animate-spin" />}
                      {L("أنا في الطريق", "I am on the way")}
                    </Button>
                  )}
                  {job.can?.claimArrival && (
                    <Button variant="electric" disabled={busy !== null} onClick={() => void act("arrived", () => servicesApi.instantArrived(id), L("بانتظار تأكيد العميل للوصول", "Waiting for the customer to confirm"))}>
                      {busy === "arrived" && <Loader2 className="animate-spin" />}
                      {L("وصلت", "I arrived")}
                    </Button>
                  )}
                  {job.state === "ARRIVED" || job.state === "REPORTED" ? (
                    <Button asChild variant="electric">
                      <Link href={`/provider/instant/${id}/report`}>{job.report ? L("عدّل تقرير الزيارة", "Edit the visit report") : L("اكتب تقرير الزيارة", "Write the visit report")}</Link>
                    </Button>
                  ) : null}
                  {job.can?.cancel && (
                    <Button
                      variant="outline"
                      disabled={busy !== null}
                      onClick={() => {
                        if (window.confirm(L("إلغاء الطلب سيعيده لفني آخر ويؤثر على تقييمك. متأكد؟", "Cancelling returns the job to another technician and affects your record. Sure?"))) {
                          void servicesApi.instantProviderCancel(id).then(() => router.push("/provider")).catch((e) => toast.error(apiError(e, L("تعذّر الإلغاء", "Could not cancel"))));
                        }
                      }}
                    >
                      {L("إلغاء", "Cancel")}
                    </Button>
                  )}
                </div>

                {job.state === "ARRIVED" && !job.report && <p className="m-0 text-sm text-muted-foreground">{L("اكتب تقرير الزيارة ليؤكد العميل الدفع.", "Write the visit report so the customer can confirm payment.")}</p>}
                {job.report && <ReportCard report={job.report} decimals={job.country.currencyDecimals} />}
                {job.state === "REPORTED" && <p className="m-0 rounded-md bg-muted px-4 py-3 text-sm">{L("بانتظار تأكيد العميل للدفع.", "Waiting for the customer to confirm payment.")}</p>}
                {(job.state === "PAID" || job.state === "SETTLED") && <p className="m-0 rounded-md bg-muted px-4 py-3 text-sm">{L("تمّت الخدمة وتأكّد الدفع.", "Completed and payment confirmed.")}</p>}
                {job.state === "DISPUTED" && (
                  <p role="status" className="m-0 rounded-md bg-signal-soft px-4 py-3 text-sm text-signal-soft-foreground">
                    {L("فُتح اعتراض على هذه الزيارة وتراجعه مونترا. لن تُحسب العمولة قبل القرار.", "An objection was opened on this visit and Montra is reviewing it. No commission is taken before the decision.")}
                    {job.dispute?.reason ? ` «${job.dispute.reason}»` : ""}
                  </p>
                )}
                {job.dispute?.resolution?.resolution && job.state !== "DISPUTED" && (
                  <p role="status" className="m-0 rounded-md bg-muted px-4 py-3 text-sm">
                    {L("قرار مونترا في الاعتراض: ", "Montra's decision on the objection: ")}
                    {job.dispute.resolution.resolution === "CANCEL" ? L("إلغاء الطلب", "request cancelled") : job.dispute.resolution.resolution === "ADJUST" ? L("تعديل المبلغ", "amount adjusted") : L("تثبيت المبلغ", "amount kept")}
                    {job.dispute.resolution.note ? ` — ${job.dispute.resolution.note}` : ""}
                  </p>
                )}
                {job.money && (
                  <section className="flex flex-col gap-2 rounded-lg bg-card p-4 shadow-1" aria-label={L("حسابك في هذا الطلب", "Your share of this job")}>
                    <h2 className="m-0 text-base font-bold">{L("حسابك في هذا الطلب", "Your share of this job")}</h2>
                    <dl className="m-0 flex flex-col gap-1 text-sm">
                      <div className="flex justify-between gap-2">
                        <dt className="text-muted-foreground">{job.money.mode === "THROUGH_MONTRA" ? L("دفعه العميل لمونترا", "Paid by the customer to Montra") : L("المحصّل من العميل", "Collected from the customer")}</dt>
                        <dd className="m-0 tabular">{money(job.money.gross, job.money.currency)}</dd>
                      </div>
                      {job.money.commission > 0 && (
                        <div className="flex justify-between gap-2">
                          <dt className="text-muted-foreground">{L(`عمولة مونترا (${job.money.commissionPercent ?? 0}%)`, `Montra commission (${job.money.commissionPercent ?? 0}%)`)}</dt>
                          <dd className="m-0 tabular">{money(job.money.commission, job.money.currency)}</dd>
                        </div>
                      )}
                      <div className="flex justify-between gap-2 border-t pt-2 font-bold">
                        <dt>{L("يبقى لك", "You keep")}</dt>
                        <dd className="m-0 tabular">{money(job.money.net, job.money.currency)}</dd>
                      </div>
                    </dl>
                    {job.money.mode === "THROUGH_MONTRA" && (
                      <p className="m-0 rounded-md bg-muted px-3 py-2 text-xs">
                        {job.money.paidToWallet
                          ? L("وصل صافي مبلغك إلى محفظتك في مونترا، وتقدر تسحبه.", "Your net amount reached your Montra wallet. You can withdraw it.")
                          : job.money.heldByMontra
                            ? L(`العميل دفع لمونترا. يصل صافي مبلغك إلى محفظتك بعد انتهاء مهلة الاعتراض${job.money.settleAfter ? ` (${new Date(job.money.settleAfter).toLocaleString("ar-EG")})` : ""}.`, `The customer paid Montra. Your net lands in your wallet after the objection window${job.money.settleAfter ? ` (${new Date(job.money.settleAfter).toLocaleString("en-GB")})` : ""}.`)
                            : L("الدفع يتم عبر مونترا.", "Payment goes through Montra.")}
                      </p>
                    )}
                    {job.money.mode !== "THROUGH_MONTRA" && job.money.commission > 0 && !job.money.settled && job.money.settleAfter && (
                      <p className="m-0 text-xs text-muted-foreground">{L(`تُحتسب العمولة بعد انتهاء مهلة الاعتراض (${new Date(job.money.settleAfter).toLocaleString("ar-EG")}).`, `The commission is taken once the objection window ends (${new Date(job.money.settleAfter).toLocaleString("en-GB")}).`)}</p>
                    )}
                    {job.money.charge && (
                      <Button asChild variant="outline" size="sm">
                        <Link href="/account/charges">{L("فاتورة العمولة: ادفعها من فواتير مونترا", "Commission invoice: pay it under Montra invoices")}</Link>
                      </Button>
                    )}
                  </section>
                )}
                {job.can?.dispute && (
                  <DisputeBox
                    onSubmit={async (r) => {
                      await servicesApi.instantProviderDispute(id, r);
                      load();
                    }}
                  />
                )}
              </>
            )}
            {!job.mine && job.state !== "DISPATCHING" && <p className="m-0 text-sm text-muted-foreground">{L("هذا الطلب أخذه فني آخر.", "Another technician took this job.")}</p>}
          </>
        )}
      </div>
    </ProviderGate>
  );
}
