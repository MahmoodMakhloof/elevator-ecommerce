"use client";

/**
 * «فني فوري» (INSTANT dispatch): the customer's live stepper on his job page.
 * searching → technician assigned → on the way → arrival confirmed → report →
 * paid → rate. Polls GET /service-jobs/:id/instant every 5 s while not final.
 * Payment is direct to the technician (cash / transfer): the customer only
 * confirms what he paid. Never shows a commission or any internal field.
 */

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Flag, Loader2, MapPin, Phone, Search, Truck, UserCheck, Wallet } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Avatar } from "@/components/v2/Avatar";
import { Rating } from "@/components/v2/Rating";
import { assetUrl } from "@/lib/used/asset";
import { cn } from "@/lib/utils";
import { apiError, useMarket } from "@/components/market/shared";
import { apiClient } from "@/lib/api/client";
import { servicesApi, type DirectPayMethod, type MontraPayMethod, type InstantReport, type InstantStage, type InstantView } from "../_lib/api";
import { RateBox } from "./bits";
import { TrustBadges } from "./trust";
import { useJobEvents, pollMs } from "@/lib/market-chat/use-job-events";

export const INSTANT_FINAL: InstantStage[] = ["PAID", "CANCELLED", "EXPIRED", "FELL_BACK"];

const STEPS: Array<{ key: InstantStage[]; ar: string; en: string }> = [
  { key: ["DISPATCHING"], ar: "نبحث لك عن فني", en: "Finding a technician" },
  { key: ["ACCEPTED"], ar: "تم تعيين فني", en: "Technician assigned" },
  { key: ["EN_ROUTE"], ar: "الفني في الطريق", en: "On the way" },
  { key: ["ARRIVED"], ar: "وصل الفني", en: "Arrived" },
  { key: ["REPORTED"], ar: "تقرير الزيارة والدفع", en: "Report and payment" },
  { key: ["PAID"], ar: "تمّت الخدمة", en: "Done" },
];

function stepIndex(s: InstantStage): number {
  const i = STEPS.findIndex((x) => x.key.includes(s));
  return i < 0 ? 0 : i;
}

/** «عندي اعتراض»: a reason (5+ characters) that an admin reads before deciding. Shared by customer and technician. */
export function DisputeBox({ onSubmit, hint }: { onSubmit: (reason: string) => Promise<unknown>; hint?: string }) {
  const { L } = useMarket();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const send = async () => {
    setBusy(true);
    try {
      await onSubmit(reason.trim());
      toast.success(L("وصل اعتراضك وسنراجعه", "Your objection was received and will be reviewed"));
      setOpen(false);
      setReason("");
    } catch (e) {
      toast.error(apiError(e, L("تعذّر إرسال الاعتراض", "Could not send the objection")));
    } finally {
      setBusy(false);
    }
  };
  if (!open) {
    return (
      <Button variant="outline" className="w-full" onClick={() => setOpen(true)}>
        <Flag className="size-4" />
        {L("عندي اعتراض على هذه الزيارة", "I object to this visit")}
      </Button>
    );
  }
  return (
    <section className="flex flex-col gap-3 rounded-lg bg-card p-4 shadow-1" aria-label={L("اعتراض", "Objection")}>
      <h3 className="m-0 text-base font-bold">{L("اكتب سبب اعتراضك", "Tell us what is wrong")}</h3>
      {hint && <p className="m-0 text-sm text-muted-foreground">{hint}</p>}
      <Textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={4} maxLength={1000} aria-label={L("سبب الاعتراض", "Reason")} />
      <div className="grid grid-cols-2 gap-2">
        <Button variant="electric" disabled={busy || reason.trim().length < 5} onClick={() => void send()}>
          {busy && <Loader2 className="animate-spin" />}
          {L("أرسل الاعتراض", "Send objection")}
        </Button>
        <Button variant="outline" disabled={busy} onClick={() => setOpen(false)}>
          {L("رجوع", "Back")}
        </Button>
      </div>
    </section>
  );
}

/** The technician's visit report (read-only), shared by customer and technician pages. */
export function ReportCard({ report, decimals }: { report: InstantReport; decimals: number }) {
  const { L, money } = useMarket();
  const m = (n: number) => money(n, report.currency, decimals);
  return (
    <div className="flex flex-col gap-3 rounded-lg bg-card p-4 shadow-1">
      <h3 className="m-0 text-base font-bold">{L("تقرير الزيارة", "Visit report")}</h3>
      <p className="m-0 whitespace-pre-line text-sm">{report.findings}</p>
      {report.workDone && (
        <p className="m-0 whitespace-pre-line text-sm text-muted-foreground">
          <b>{L("ما تم: ", "Work done: ")}</b>
          {report.workDone}
        </p>
      )}
      {report.recommendations && (
        <p className="m-0 whitespace-pre-line text-sm text-muted-foreground">
          <b>{L("توصيات: ", "Recommendations: ")}</b>
          {report.recommendations}
        </p>
      )}
      {report.photos.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {report.photos.map((u) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={u} src={assetUrl(u)} alt="" className="size-20 rounded-md object-cover" />
          ))}
        </div>
      )}
      <dl className="m-0 flex flex-col gap-1 text-sm">
        {report.parts.map((p, i) => (
          <div key={`${p.name}-${i}`} className="flex justify-between gap-2">
            <dt className="text-muted-foreground">{`${p.name} × ${p.qty}`}</dt>
            <dd className="m-0 tabular">{m(p.qty * p.unitPrice)}</dd>
          </div>
        ))}
        {report.labour > 0 && (
          <div className="flex justify-between gap-2">
            <dt className="text-muted-foreground">{L("المصنعية", "Labour")}</dt>
            <dd className="m-0 tabular">{m(report.labour)}</dd>
          </div>
        )}
        {report.visitFee > 0 && (
          <div className="flex justify-between gap-2">
            <dt className="text-muted-foreground">{L("رسوم الزيارة", "Visit fee")}</dt>
            <dd className="m-0 tabular">{m(report.visitFee)}</dd>
          </div>
        )}
        <div className="flex justify-between gap-2 border-t pt-2 font-bold">
          <dt>{L("الإجمالي", "Total")}</dt>
          <dd className="m-0 tabular">{m(report.total)}</dd>
        </div>
      </dl>
    </div>
  );
}

export function InstantStepper({ jobId, decimals, onChange, initial }: { jobId: string; decimals: number; onChange?: (v: InstantView) => void; initial?: InstantView }) {
  const { L, money } = useMarket();
  const [v, setV] = useState<InstantView | null>(initial ?? null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [method, setMethod] = useState<DirectPayMethod>("CASH");
  const [amount, setAmount] = useState("");
  const [montraMethod, setMontraMethod] = useState<MontraPayMethod>("WALLET");

  const load = useCallback(() => {
    servicesApi
      .instant(jobId)
      .then((r) => {
        setV(r);
        onChange?.(r);
      })
      .catch((err) => setError(apiError(err, L("تعذّر تحميل حالة الطلب", "Could not load the request state"))));
  }, [jobId, L, onChange]);
  useEffect(() => {
    load();
  }, [load]);
  const final = !!v && INSTANT_FINAL.includes(v.state);
  const { live } = useJobEvents(!final, load);
  useEffect(() => {
    if (final) return;
    const t = setInterval(load, pollMs(live, 5_000));
    return () => clearInterval(t);
  }, [final, load, live]);
  useEffect(() => {
    if (v?.report && !amount) setAmount(String(v.report.total));
  }, [v?.report, amount]);

  const act = async (key: string, fn: () => Promise<unknown>, ok?: string) => {
    setBusy(key);
    try {
      await fn();
      if (ok) toast.success(ok);
      load();
    } catch (err) {
      toast.error(apiError(err, L("تعذّر تنفيذ الطلب", "Could not complete the action")));
      load();
    } finally {
      setBusy(null);
    }
  };

  if (!v) {
    return error ? <p role="alert" className="m-0 rounded-md bg-signal-soft px-4 py-3 text-sm">{error}</p> : <div className="h-40 animate-pulse rounded-lg bg-muted" />;
  }
  const idx = stepIndex(v.state);
  const p = v.provider;
  const cancelled = v.state === "CANCELLED" || v.state === "EXPIRED";

  return (
    <div className="flex flex-col gap-4" aria-live="polite">
      {!cancelled && v.state !== "FELL_BACK" && v.state !== "DISPUTED" && (
        <ol className="m-0 flex list-none flex-wrap gap-2 p-0" aria-label={L("مراحل الطلب", "Request steps")}>
          {STEPS.map((s, i) => (
            <li
              key={s.en}
              aria-current={i === idx ? "step" : undefined}
              className={cn("rounded-full px-3 py-1 text-xs font-semibold", i < idx ? "bg-primary/15 text-primary" : i === idx ? "bg-ink text-white" : "bg-muted text-muted-foreground")}
            >
              {L(s.ar, s.en)}
            </li>
          ))}
        </ol>
      )}

      {v.state === "DISPATCHING" && (
        <section className="flex flex-col items-center gap-3 rounded-lg bg-card p-6 text-center shadow-1">
          <Search aria-hidden className="size-8 animate-pulse text-primary" />
          <h2 className="m-0 text-lg font-bold">{L("نبحث لك عن أقرب فني متاح", "Looking for the nearest available technician")}</h2>
          <p className="m-0 text-sm text-muted-foreground">
            {L("أول فني يقبل طلبك يظهر لك هنا فورًا. لو لم يتوفر أحد سنعرض طلبك على كل الفنيين ليرسلوا عروضهم.", "The first technician to accept shows up here at once. If nobody is available your request goes to all technicians to send offers.")}
          </p>
        </section>
      )}

      {v.state === "FELL_BACK" && (
        <p role="status" className="m-0 rounded-md bg-signal-soft px-4 py-3 text-sm text-signal-soft-foreground">
          {L("لم يتوفر فني فوري الآن، فعرضنا طلبك على الفنيين ليرسلوا عروضهم. ستجدها أدناه.", "No instant technician was free, so we opened your request to offers. They appear below.")}
        </p>
      )}
      {v.state === "EXPIRED" && (
        <p role="status" className="m-0 rounded-md bg-signal-soft px-4 py-3 text-sm text-signal-soft-foreground">
          {L("لم يتوفر فني متاح حاليًا. يمكنك إرسال الطلب مرة أخرى بعد قليل.", "No technician was available. You can send the request again shortly.")}
        </p>
      )}
      {v.state === "CANCELLED" && <p role="status" className="m-0 rounded-md bg-muted px-4 py-3 text-sm">{L("أُلغي هذا الطلب.", "This request was cancelled.")}</p>}

      {p && (
        <section className="flex flex-col gap-3 rounded-lg bg-card p-4 shadow-1" aria-label={L("الفني", "Technician")}>
          <div className="flex items-center gap-3">
            <Avatar name={p.displayName} src={p.logo} />
            <div className="min-w-0 flex-1">
              <p className="m-0 flex items-center gap-1 font-bold">
                <UserCheck aria-hidden className="size-4 text-primary" />
                <span className="truncate">{p.displayName}</span>
              </p>
              {p.ratingCount > 0 && <Rating value={p.rating} count={p.ratingCount} />}
            </div>
            {v.etaMinutes ? (
              <span className="flex items-center gap-1 rounded-md bg-muted px-2 py-1 text-xs font-semibold">
                <Truck aria-hidden className="size-4" />
                {L(`خلال ${v.etaMinutes} دقيقة`, `in ${v.etaMinutes} min`)}
              </span>
            ) : null}
          </div>
          <TrustBadges trust={p.trust} />
          {(p.phone || p.whatsappUrl) && (
            <div className="flex flex-wrap gap-2">
              {p.phone && (
                <Button asChild variant="outline" size="sm">
                  <a href={`tel:${p.phone}`}>
                    <Phone className="size-4" />
                    <bdi dir="ltr">{p.phone}</bdi>
                  </a>
                </Button>
              )}
              {p.whatsappUrl && (
                <Button asChild variant="outline" size="sm">
                  <a href={p.whatsappUrl} target="_blank" rel="noopener noreferrer">
                    {L("واتساب", "WhatsApp")}
                  </a>
                </Button>
              )}
            </div>
          )}
        </section>
      )}

      {v.state === "EN_ROUTE" && (
        <p className="m-0 flex items-center gap-2 text-sm text-muted-foreground">
          <MapPin aria-hidden className="size-4" />
          {L("الفني في الطريق إليك. أكّد وصوله عندما يصل.", "The technician is on the way. Confirm when he arrives.")}
        </p>
      )}
      {v.can.confirmArrival && (
        <Button variant="electric" className="w-full" disabled={busy !== null} onClick={() => void act("arrive", () => servicesApi.instantConfirmArrival(jobId), L("تم تأكيد الوصول", "Arrival confirmed"))}>
          {busy === "arrive" && <Loader2 className="animate-spin" />}
          {L("تأكيد وصول الفني", "Confirm the technician arrived")}
        </Button>
      )}
      {v.state === "ARRIVED" && <p className="m-0 text-sm text-muted-foreground">{L("الفني يعاين الآن، وسيرسل لك تقرير الزيارة.", "The technician is inspecting and will send you the visit report.")}</p>}

      {v.report && <ReportCard report={v.report} decimals={decimals} />}

      {v.can.confirmPayment && (
        <section className="flex flex-col gap-3 rounded-lg bg-card p-4 shadow-1" aria-label={L("تأكيد الدفع", "Confirm payment")}>
          <h3 className="m-0 flex items-center gap-2 text-base font-bold">
            <Wallet aria-hidden className="size-4" />
            {L("ادفع للفني مباشرة ثم أكّد", "Pay the technician directly, then confirm")}
          </h3>
          <p className="m-0 text-sm text-muted-foreground">{L("الدفع يتم بينك وبين الفني نقدًا أو بتحويل له. اكتب ما دفعته فعلًا.", "You pay the technician directly in cash or by transfer. Enter what you actually paid.")}</p>
          <div className="flex flex-wrap gap-2">
            {(["CASH", "TRANSFER_TO_TECH"] as DirectPayMethod[]).map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={method === m}
                onClick={() => setMethod(m)}
                className={cn("focus-ring press h-11 rounded-md px-4 text-sm font-semibold", method === m ? "bg-ink text-white" : "bg-muted")}
              >
                {m === "CASH" ? L("نقدًا", "Cash") : L("تحويل للفني", "Transfer to him")}
              </button>
            ))}
          </div>
          <Input value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))} inputMode="decimal" dir="ltr" aria-label={L("المبلغ المدفوع", "Amount paid")} />
          <Button
            variant="electric"
            disabled={busy !== null || !amount || Number(amount) < 0}
            onClick={() => void act("pay", () => servicesApi.instantConfirmPayment(jobId, { amountPaid: Number(amount), method }), L("شكرًا، تم تأكيد الدفع", "Thanks, payment confirmed"))}
          >
            {busy === "pay" && <Loader2 className="animate-spin" />}
            {L("أكّد الدفع", "Confirm payment")}
          </Button>
        </section>
      )}

      {v.can.pay && v.pay && (
        <section className="flex flex-col gap-3 rounded-lg bg-card p-4 shadow-1" aria-label={L("الدفع عبر مونترا", "Pay through Montra")}>
          <h3 className="m-0 flex items-center gap-2 text-base font-bold">
            <Wallet aria-hidden className="size-4" />
            {L(`ادفع ${money(v.pay.amount, v.pay.currency ?? "EGP", decimals)} لمونترا`, `Pay ${money(v.pay.amount, v.pay.currency ?? "EGP", decimals)} to Montra`)}
          </h3>
          <p className="m-0 text-sm text-muted-foreground">
            {L("ادفع لمونترا وليس للفني. نحتفظ بالمبلغ وندفعه للفني بعد انتهاء فترة الاعتراض، فإن حدثت مشكلة فمبلغك محفوظ.", "Pay Montra, not the technician. We hold the money and release it to him after the objection window, so your payment is protected.")}
          </p>
          {v.pay.charge?.status === "RECEIPT_SUBMITTED" ? (
            <p role="status" className="m-0 rounded-md bg-muted px-4 py-3 text-sm">{L("استلمنا إيصال التحويل وفريق مونترا يراجعه الآن. سيتأكد الدفع تلقائيًا.", "We received your transfer receipt and Montra is reviewing it. The payment confirms automatically.")}</p>
          ) : (
            <>
              {v.pay.charge?.rejectionReason && <p role="alert" className="m-0 text-xs text-destructive">{L(`رُفض الإيصال: ${v.pay.charge.rejectionReason}`, `Receipt rejected: ${v.pay.charge.rejectionReason}`)}</p>}
              <div className="flex flex-wrap gap-2">
                {([v.pay.methods.wallet ? "WALLET" : null, v.pay.methods.bankTransfer ? "BANK_TRANSFER" : null].filter(Boolean) as MontraPayMethod[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    aria-pressed={montraMethod === m}
                    onClick={() => setMontraMethod(m)}
                    className={cn("focus-ring press h-11 rounded-md px-4 text-sm font-semibold", montraMethod === m ? "bg-ink text-white" : "bg-muted")}
                  >
                    {m === "WALLET" ? L("من المحفظة", "From wallet") : L("تحويل بنكي", "Bank transfer")}
                  </button>
                ))}
              </div>
              {montraMethod === "WALLET" && (
                <>
                  <p className="m-0 text-sm text-muted-foreground">{L(`رصيد محفظتك: ${money(v.pay.walletBalance, v.pay.currency ?? "EGP", decimals)}`, `Your wallet balance: ${money(v.pay.walletBalance, v.pay.currency ?? "EGP", decimals)}`)}</p>
                  <Button
                    variant="electric"
                    disabled={busy !== null || v.pay.walletBalance < v.pay.amount}
                    onClick={() => void act("pay", () => servicesApi.instantPay(jobId, { method: "WALLET" }), L("تم الدفع، شكرًا", "Paid, thank you"))}
                  >
                    {busy === "pay" && <Loader2 className="animate-spin" />}
                    {L("ادفع من المحفظة", "Pay from wallet")}
                  </Button>
                  {v.pay.walletBalance < v.pay.amount && <p className="m-0 text-xs text-muted-foreground">{L("رصيد المحفظة لا يكفي. اشحنها أو اختر التحويل البنكي.", "Not enough in the wallet. Top it up or choose a bank transfer.")}</p>}
                </>
              )}
              {montraMethod === "BANK_TRANSFER" && (
                <div className="flex flex-col gap-2 rounded-md bg-muted p-3 text-sm">
                  <p className="m-0">{L("حوّل المبلغ إلى الحساب التالي ثم ارفع صورة الإيصال:", "Transfer the amount to this account, then upload the receipt:")}</p>
                  {Object.entries(v.pay.bankDetails ?? {}).filter(([, x]) => !!x).map(([k, x]) => (<p key={k} dir="auto" className="m-0 font-mono">{String(x)}</p>))}
                  {v.pay.charge?.referenceCode && <p className="m-0 text-xs text-muted-foreground">{L(`اكتب هذا المرجع في التحويل: ${v.pay.charge.referenceCode}`, `Write this reference on the transfer: ${v.pay.charge.referenceCode}`)}</p>}
                  <label className="cursor-pointer text-sm text-primary underline">
                    {busy === "receipt" ? L("جارٍ الرفع...", "Uploading...") : L("رفع إيصال التحويل", "Upload transfer receipt")}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      disabled={busy !== null}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = "";
                        if (!f) return;
                        void act(
                          "receipt",
                          async () => {
                            const { url } = await apiClient.uploadReceipt(f);
                            await servicesApi.instantPay(jobId, { method: "BANK_TRANSFER", proofImageUrl: url });
                          },
                          L("وصل الإيصال. تؤكده مونترا قريبًا.", "Receipt received. Montra will confirm it shortly."),
                        );
                      }}
                    />
                  </label>
                </div>
              )}
            </>
          )}
        </section>
      )}

      {v.state === "DISPUTED" && (
        <p role="status" className="m-0 rounded-md bg-signal-soft px-4 py-3 text-sm text-signal-soft-foreground">
          {L("الاعتراض قيد المراجعة عند فريق مونترا، وسنبلغك بالقرار.", "The objection is being reviewed by Montra. We will tell you the decision.")}
        </p>
      )}
      {v.resolution && v.state !== "DISPUTED" && (
        <p role="status" className="m-0 rounded-md bg-muted px-4 py-3 text-sm">
          {v.resolution.resolution === "REFUND" ? L("رجّعت مونترا مبلغك كاملًا إلى محفظتك.", "Montra refunded your payment in full to your wallet.") : v.resolution.resolution === "CANCEL" ? L("تم إلغاء الطلب بقرار من مونترا.", "Montra cancelled this request.") : v.resolution.resolution === "ADJUST" ? L("عدّلت مونترا المبلغ بعد مراجعة اعتراضك.", "Montra adjusted the amount after reviewing the objection.") : L("راجعت مونترا اعتراضك وتم تثبيت المبلغ.", "Montra reviewed the objection and kept the amount.")}
          {v.resolution.note ? ` ${v.resolution.note}` : ""}
        </p>
      )}

      {v.state === "PAID" && (
        <section className="flex flex-col gap-3 rounded-lg bg-card p-4 shadow-1">
          <p className="m-0 flex items-center gap-2 font-bold">
            <CheckCircle2 aria-hidden className="size-5 text-primary" />
            {L("تمّت الخدمة", "Service completed")}
            {v.payment?.amountConfirmed != null && <span className="text-sm font-normal text-muted-foreground">{money(v.payment.amountConfirmed, v.payment.currency, decimals)}</span>}
          </p>
          {v.review && (
            <RateBox rateableAt={v.review.rateableAt} myReview={v.review.mine} submit={(b) => servicesApi.instantReview(jobId, b)} onDone={() => load()} />
          )}
        </section>
      )}

      {v.can.dispute && (
        <DisputeBox
          onSubmit={async (r) => {
            await servicesApi.instantDispute(jobId, r);
            load();
          }}
          hint={v.disputeUntil ? L(`يمكنك الاعتراض حتى ${new Date(v.disputeUntil).toLocaleString("ar-EG")}.`, `You can object until ${new Date(v.disputeUntil).toLocaleString("en-GB")}.`) : undefined}
        />
      )}

      <div className="flex flex-wrap gap-2">
        {v.can.reassign && (
          <Button variant="outline" disabled={busy !== null} onClick={() => void act("reassign", () => servicesApi.instantReassign(jobId), L("نبحث لك عن فني آخر", "Looking for another technician"))}>
            {L("الفني لم يحضر: اطلب فنيًا آخر", "He did not come: get another technician")}
          </Button>
        )}
        {v.can.cancel && (
          <Button
            variant="outline"
            disabled={busy !== null}
            onClick={() => {
              if (window.confirm(L("هل تريد إلغاء الطلب؟", "Cancel this request?"))) void act("cancel", () => servicesApi.instantCancel(jobId), L("تم إلغاء الطلب", "Request cancelled"));
            }}
          >
            {L("إلغاء الطلب", "Cancel request")}
          </Button>
        )}
      </div>
    </div>
  );
}
