"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Loader2, Lock, MessageCircle, Phone } from "lucide-react";
import { toast } from "sonner";
import { ErrorState, OfflineBanner, SignInState } from "@/components/v2/StateView";
import { TenderHero, TenderSkeleton, tenderFloor } from "@/components/tenders/flows";
import { useFlows } from "@/lib/i18n/flows";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAuthStore } from "@/lib/store/auth.store";
import { tendersApi } from "@/lib/tenders/api";
import type { BidderTender, TenderFile, TenderService } from "@/lib/tenders/types";
import { FollowUpBox, TeaserTrust } from "@/lib/tenders/trust";
import { AttachmentsInput, FeePanel, FileList, ServiceChips, TenderStatusBadge, apiError, useTenders } from "@/components/tenders/shared";
import { currencyLabel } from "@/components/v2/Price";

interface BidForm {
  totalAmount: string;
  breakdown: Partial<Record<TenderService, string>>;
  executionDays: string;
  warranty: string;
  paymentTerms: string;
  notes: string;
  files: TenderFile[];
}

const emptyForm: BidForm = { totalAmount: "", breakdown: {}, executionDays: "", warranty: "", paymentTerms: "", notes: "", files: [] };

/** A bidder's view: teaser → pay entry → full file → sealed bid (edit/withdraw until the deadline) → outcome. */
export function ProviderTenderClient() {
  const { L, ar, money, name, date, serviceLabel, n } = useTenders();
  const f = useFlows();
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { user, sessionState } = useAuthStore();
  const [d, setD] = useState<BidderTender | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<BidForm>(emptyForm);
  const [busy, setBusy] = useState(false);

  const fill = useCallback((v: BidderTender) => {
    setD(v);
    if (v.joined && v.myBid) {
      const b = v.myBid;
      setForm({
        totalAmount: String(b.totalAmount),
        breakdown: Object.fromEntries(b.breakdown.map((x) => [x.service, String(x.amount)])),
        executionDays: b.executionDays != null ? String(b.executionDays) : "",
        warranty: b.warranty ?? "",
        paymentTerms: b.paymentTerms ?? "",
        notes: b.notes ?? "",
        files: b.files,
      });
    }
  }, []);

  const load = useCallback(async () => {
    try {
      fill(await tendersApi.bidderGet(id));
    } catch (err) {
      setError(apiError(err, L("تعذّر تحميل المناقصة", "Could not load the tender")));
    }
  }, [id, L, fill]);

  useEffect(() => {
    if (sessionState === "anonymous") router.replace(`/login?redirect=/provider/tenders/${id}`);
  }, [sessionState, router, id]);
  useEffect(() => {
    if (user) void load();
  }, [user, load]);

  if (sessionState === "anonymous") return <SignInState redirect={`/provider/tenders/${id}`} />;
  if (error && !d) {
    return (
      <div data-v2 className="mx-auto max-w-xl">
        <OfflineBanner className="mx-4 mt-4" />
        <ErrorState message={error} onRetry={() => { setError(null); void load(); }} />
      </div>
    );
  }
  if (!d) return <TenderSkeleton />;
  const t = d.teaser;
  const cur = (n: number) => money(n, t.currency, t.currencyDecimals);
  const PRIMARY = "focus-ring press flex h-[52px] w-full items-center justify-center gap-2 rounded-md bg-action text-base font-semibold text-action-foreground hover:bg-action-hover disabled:opacity-60";
  const SECONDARY = "focus-ring press flex h-12 items-center justify-center gap-2 rounded-md border-[1.5px] border-border-strong bg-card px-4 text-[15px] font-semibold disabled:opacity-60";
  const CARD = "flex flex-col gap-3 rounded-lg bg-card p-4 shadow-1";
  const NOTE = "m-0 rounded-md bg-divider px-4 py-3 text-sm leading-relaxed";

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const total = Number(form.totalAmount);
    if (!(total > 0)) {
      toast.error(L("اكتب السعر الإجمالي", "Enter the total price"));
      return;
    }
    setBusy(true);
    try {
      const breakdown = t.services
        .filter((s) => form.breakdown[s] && Number(form.breakdown[s]) >= 0)
        .map((s) => ({ service: s, amount: Number(form.breakdown[s]) }));
      fill(
        await tendersApi.bid(id, {
          totalAmount: total,
          breakdown,
          executionDays: form.executionDays ? Number(form.executionDays) : undefined,
          warranty: form.warranty.trim() || undefined,
          paymentTerms: form.paymentTerms.trim() || undefined,
          notes: form.notes.trim() || undefined,
          attachments: form.files,
        }),
      );
      toast.success(L("حُفظ عرضك (مغلق حتى الموعد النهائي)", "Bid saved (sealed until the deadline)"));
    } catch (err) {
      toast.error(apiError(err, L("تعذّر حفظ العرض", "Could not save the bid")));
    } finally {
      setBusy(false);
    }
  };

  const withdraw = async () => {
    if (!window.confirm(L("سحب عرضك؟ يمكنك تقديمه من جديد قبل الموعد النهائي.", "Withdraw your bid? You can bid again before the deadline."))) return;
    setBusy(true);
    try {
      fill(await tendersApi.withdraw(id));
    } catch (err) {
      toast.error(apiError(err, L("تعذّر سحب العرض", "Could not withdraw")));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div data-v2 className="min-h-[100dvh] bg-background pb-8 lg:min-h-0">
      <TenderHero
        title={t.title}
        back={{ href: "/provider/tenders", label: f.provider.tenders }}
        badge={<TenderStatusBadge status={t.status} />}
        meta={[t.reference, [name(t.region ?? null), n.country(t.countryCode)].filter(Boolean).join(L("، ", ", ")), `${f.tender.deadline}: ${date(t.deadline)}`].join(" · ")}
        floor={tenderFloor(t.status, false)}
        deadline={t.status === "OPEN" ? t.deadline : null}
      />
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 pt-4 lg:px-8 lg:pt-8">
        <OfflineBanner />
        <ServiceChips services={t.services} />
        <TeaserTrust scale={t.scale} companiesJoined={t.companiesJoined} customer={t.customer} currency={t.currency} />

        {!d.joined && (
          <>
            <p className={NOTE}>
              {t.linesCount || t.filesCount ? L(`في المناقصة ${n.contents(t.linesCount, t.filesCount)}. `, `This tender has ${n.contents(t.linesCount, t.filesCount)}. `) : null}
              {L("انضم إليها لترى الوصف الكامل وتقدّم عرضك.", "Join to see the full description and to bid.")}
            </p>
            {d.canJoin ? (
              <FeePanel
                title={L("رسوم دخول المناقصة", "Tender entry fee")}
                freeAction={L("انضم إلى المناقصة", "Join the tender")}
                amount={t.entryFee}
                currency={t.currency}
                decimals={t.currencyDecimals}
                pending={d.pendingPayment}
                onPay={async (m) => {
                  const r = await tendersApi.join(id, m);
                  if (r.joined) {
                    fill(r.detail);
                    toast.success(L("انضممت إلى المناقصة", "You joined the tender"));
                  }
                  return r;
                }}
                onChanged={() => void load()}
              />
            ) : d.pendingPayment?.status === "RECEIPT_SUBMITTED" ? (
              <p role="status" className="m-0 rounded-md bg-signal-soft px-4 py-3 text-sm text-signal-soft-foreground">{L("إيصالك قيد المراجعة.", "Your receipt is under review.")}</p>
            ) : !d.eligible ? (
              <p className={NOTE}>{L("هذه المناقصة متاحة للشركات الموثّقة فقط.", "This tender is open to verified companies only.")}</p>
            ) : null}
          </>
        )}

        {d.joined && (
          <>
            {d.outcome === "WON" && d.customerContact && (
              <section className={CARD}>
                <h2 className="m-0 text-base font-bold">{L("رست عليك المناقصة. تواصل مع العميل", "You won. Contact the customer")}</h2>
                <p className="m-0 text-[15px]">{d.customerContact.name}</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {d.customerContact.phone && (
                    <a href={`tel:${d.customerContact.phone}`} className={SECONDARY}>
                      <Phone aria-hidden className="size-5" strokeWidth={1.75} />
                      <bdi dir="ltr" className="tabular">{d.customerContact.phone}</bdi>
                    </a>
                  )}
                  {d.customerContact.whatsappUrl && (
                    <a href={d.customerContact.whatsappUrl} target="_blank" rel="noopener noreferrer" className={SECONDARY}>
                      <MessageCircle aria-hidden className="size-5" strokeWidth={1.75} />
                      {L("واتساب", "WhatsApp")}
                    </a>
                  )}
                </div>
              </section>
            )}
            {d.outcome === "WON" && d.followUp && (
              <FollowUpBox
                mine={d.followUp.mine}
                other={d.followUp.customer}
                otherLabel={L("رأي العميل", "The customer says")}
                submit={async (st) => setD(await tendersApi.bidderProgress(t.id, st))}
                rate={{ allowed: !!d.canRateCustomer, done: d.myCustomerReview ?? null, submit: async (r, c) => setD(await tendersApi.rateCustomer(t.id, r, c)) }}
              />
            )}
            {d.outcome === "LOST" && <p className={NOTE}>{L("رست المناقصة على شركة أخرى. شكرًا لمشاركتك.", "The tender was awarded to another company. Thank you for taking part.")}</p>}
            {d.outcome === "CANCELLED" && (
              <p className={NOTE}>
                {L("أُلغيت المناقصة.", "The tender was cancelled.")}
                {d.participantStatus === "REFUNDED" && L(" أُعيدت رسوم الدخول إلى محفظتك.", " Your entry fee went back to your wallet.")}
              </p>
            )}

            <section className={CARD}>
              <h2 className="m-0 text-base font-bold">{L("ملف المناقصة", "Tender file")}</h2>
              {d.tender.description && <p className="m-0 whitespace-pre-line text-sm leading-relaxed">{d.tender.description}</p>}
              {d.tender.siteVisitNote && (
                <p className="m-0 text-sm">
                  <span className="font-medium">{L("معاينة الموقع: ", "Site visit: ")}</span>
                  {d.tender.siteVisitNote}
                </p>
              )}
              <FileList files={d.tender.files} />
              {d.tender.items.length > 0 && (
                <ul className="m-0 flex list-none flex-col divide-y divide-divider border-t border-divider p-0">
                  {d.tender.items.map((it) => (
                    <li key={it.id} className="flex items-baseline justify-between gap-3 py-2 text-sm">
                      <span className="min-w-0">
                        {it.name}
                        {it.specs && <span className="block text-[13px] text-muted-foreground">{it.specs}</span>}
                      </span>
                      <bdi dir="ltr" className="shrink-0 tabular">{it.quantity} {it.unit ?? ""}</bdi>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {d.canBid ? (
              <form onSubmit={submit} className={CARD}>
                <h2 className="m-0 flex items-center gap-2 text-base font-bold">
                  <Lock aria-hidden className="size-5" strokeWidth={1.75} />
                  {d.myBid?.status === "SUBMITTED" ? L("عرضك (يمكنك تعديله)", "Your bid (editable)") : L("قدّم عرضك", "Place your bid")}
                </h2>
                <div className="flex flex-col gap-2">
                  <Label htmlFor="b-total">{L("السعر الإجمالي", "Total price")} ({currencyLabel(t.currency, ar)})</Label>
                  <Input id="b-total" type="number" inputMode="decimal" dir="ltr" min={0.001} step="any" required value={form.totalAmount} onChange={(e) => setForm({ ...form, totalAmount: e.target.value })} className="h-12 text-[17px] font-bold tabular" />
                </div>
                {t.services.length > 1 && (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {t.services.map((s) => (
                      <div key={s} className="flex flex-col gap-2">
                        <Label htmlFor={`b-${s}`}>{serviceLabel(s)} {L("(اختياري)", "(optional)")}</Label>
                        <Input id={`b-${s}`} type="number" inputMode="decimal" dir="ltr" min={0} step="any" value={form.breakdown[s] ?? ""} onChange={(e) => setForm({ ...form, breakdown: { ...form.breakdown, [s]: e.target.value } })} className="h-12 tabular" />
                      </div>
                    ))}
                  </div>
                )}
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="flex flex-col gap-2">
                    <Label htmlFor="b-days">{L("مدة التنفيذ أو التوريد (أيام)", "Execution / delivery (days)")}</Label>
                    <Input id="b-days" type="number" inputMode="numeric" dir="ltr" min={0} max={3650} value={form.executionDays} onChange={(e) => setForm({ ...form, executionDays: e.target.value })} className="h-12 tabular" />
                  </div>
                  <div className="flex flex-col gap-2">
                    <Label htmlFor="b-warranty">{L("الضمان", "Warranty")}</Label>
                    <Input id="b-warranty" maxLength={200} value={form.warranty} onChange={(e) => setForm({ ...form, warranty: e.target.value })} className="h-12" />
                  </div>
                </div>
                <div className="flex flex-col gap-2">
                  <Label htmlFor="b-terms">{L("شروط الدفع", "Payment terms")}</Label>
                  <Textarea id="b-terms" rows={2} maxLength={2000} value={form.paymentTerms} onChange={(e) => setForm({ ...form, paymentTerms: e.target.value })} />
                </div>
                <div className="flex flex-col gap-2">
                  <Label htmlFor="b-notes">{L("ملاحظات", "Notes")}</Label>
                  <Textarea id="b-notes" rows={3} maxLength={4000} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
                </div>
                <div className="flex flex-col gap-2">
                  <Label>{L("مرفقات العرض (مثل جدول الكميات مسعّرًا)", "Bid attachments (e.g. the priced bill of quantities)")}</Label>
                  <AttachmentsInput value={form.files} onChange={(files) => setForm({ ...form, files })} max={10} />
                </div>
                <div className="flex flex-col gap-2 border-t border-divider pt-4">
                  <p className="m-0 text-center text-[13px] text-muted-foreground">{L("لا يرى العميل ولا الشركات الأخرى سعرك قبل الموعد النهائي.", "Neither the customer nor other companies see your price before the deadline.")}</p>
                  <button type="submit" className={PRIMARY} disabled={busy}>
                    {busy && <Loader2 aria-hidden className="size-5 animate-spin" />}
                    {d.myBid?.status === "SUBMITTED" ? L("احفظ التعديل", "Save changes") : L("قدّم العرض مختومًا", "Submit the sealed bid")}
                  </button>
                  {d.myBid?.status === "SUBMITTED" && (
                    <button type="button" disabled={busy} onClick={() => void withdraw()} className="focus-ring flex min-h-11 items-center justify-center rounded-md text-sm font-semibold text-destructive disabled:opacity-50">
                      {L("اسحب العرض", "Withdraw")}
                    </button>
                  )}
                </div>
              </form>
            ) : (
              d.myBid && (
                <section className={CARD}>
                  <h2 className="m-0 text-base font-bold">{L("عرضك", "Your bid")}</h2>
                  {d.myBid.status === "WITHDRAWN" ? (
                    <p className="m-0 text-sm text-muted-foreground">{L("سحبت عرضك.", "You withdrew your bid.")}</p>
                  ) : (
                    <>
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="text-sm text-muted-foreground">{f.tender.total}</span>
                        <bdi dir="ltr" className="text-[22px] font-bold tabular">{cur(d.myBid.totalAmount)}</bdi>
                      </div>
                      {d.myBid.executionDays != null && (
                        <div className="flex items-baseline justify-between gap-3 text-sm">
                          <span className="text-muted-foreground">{f.tender.delivery}</span>
                          <span>{f.common.days(d.myBid.executionDays)}</span>
                        </div>
                      )}
                      <FileList files={d.myBid.files} />
                    </>
                  )}
                </section>
              )
            )}
          </>
        )}
      </div>
    </div>
  );
}
