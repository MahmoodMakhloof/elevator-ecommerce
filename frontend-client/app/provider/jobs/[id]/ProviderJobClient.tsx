"use client";

/**
 * OWNER: agent "PROVIDERS". A job sent to me (marks it seen): the customer
 * stays anonymous; offer = visit fee and/or estimate range, availability,
 * note. Edits are free; a new offer may need the monthly quota (paid phases).
 */

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Flag, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { BackButton } from "@/components/v2/AppBar";
import { FloorIndicator } from "@/components/v2/FloorIndicator";
import { Img } from "@/components/v2/Img";
import { StatusBadge } from "@/components/v2/StatusBadge";
import { ErrorState, OfflineBanner, SignInState } from "@/components/v2/StateView";
import { useFlows } from "@/lib/i18n/flows";
import { RowsSkeleton } from "../../../technicians/_ui/list";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useAuthStore } from "@/lib/store/auth.store";
import { apiError, useMarket } from "@/components/market/shared";
import { servicesApi, type OfferInput, type ProviderJob } from "../../../technicians/_lib/api";
import { ELEVATOR_LABEL, STATUS_LABEL } from "../../../technicians/_lib/labels";
import { ReportDialog } from "../../../technicians/_ui/bits";
import { assetUrl } from "@/lib/used/asset";
import { arFloors, arMonths, arRequests, arVisits } from "@/lib/i18n/plural";
import { currencyLabel, formatAmount } from "@/components/v2/Price";

const num = (s: string) => {
  const v = s.replace(/[,\s]/g, "");
  if (!v) return undefined;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : undefined;
};
const str = (v: string | number | null | undefined) => (v == null ? "" : String(Number(v)));

export function ProviderJobClient() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { L, ar, name, place, ago, money } = useMarket();
  const fl = useFlows();
  const { user, sessionState } = useAuthStore();
  const [job, setJob] = useState<ProviderJob | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [f, setF] = useState({ visitFee: "", estimateMin: "", estimateMax: "", availability: "", note: "", monthlyPrice: "", visitsPerMonth: "", months: "" });
  const [busy, setBusy] = useState<string | null>(null);
  const [reporting, setReporting] = useState(false);

  useEffect(() => {
    if (sessionState === "anonymous") router.replace(`/login?redirect=${encodeURIComponent(`/provider/jobs/${id}`)}`);
  }, [sessionState, router, id]);
  const load = useCallback(() => {
    servicesApi
      .job(id)
      .then((j) => {
        setJob(j);
        const o = j.myOffer;
        if (o)
          setF({
            visitFee: str(o.visitFee),
            estimateMin: str(o.estimateMin),
            estimateMax: str(o.estimateMax),
            availability: o.availability ?? "",
            note: o.note ?? "",
            monthlyPrice: str(o.monthlyPrice),
            visitsPerMonth: str(o.visitsPerMonth),
            months: str(o.months),
          });
      })
      .catch((err) => setError(apiError(err, L("تعذّر تحميل الطلب", "Could not load the job"))));
  }, [id, L]);
  useEffect(() => {
    if (user) load();
  }, [user, load]);

  if (sessionState === "anonymous") return <SignInState redirect={`/provider/jobs/${id}`} />;
  if (error && !job) {
    return (
      <div data-v2 className="mx-auto max-w-xl">
        <OfflineBanner className="mx-4 mt-4" />
        <ErrorState message={error} onRetry={() => { setError(null); load(); }} />
      </div>
    );
  }
  if (!job) return <div aria-busy className="mx-auto flex max-w-3xl flex-col gap-3 px-4 py-6"><div className="skeleton h-40 rounded-xl" /><RowsSkeleton rows={2} height="h-48" /></div>;
  const open = job.status === "OPEN";
  const offer = job.myOffer;

  // Maintenance jobs: the offer may carry contract terms (all three or none).
  const slug = String(job.category?.slug ?? "").toLowerCase();
  // Contract terms are a company product (owner, 2026-12-21): technicians price per job.
  const isCompany = user?.proType === "COMPANY";
  const contractJob = isCompany && (slug === "maintenance" || slug.startsWith("maintenance-"));
  const send = async () => {
    const terms = contractJob ? [num(f.monthlyPrice), num(f.visitsPerMonth), num(f.months)] : [undefined, undefined, undefined];
    const given = terms.filter((v) => v != null).length;
    if (given > 0 && given < 3) {
      return toast.error(L("أدخل السعر الشهري وعدد الزيارات في الشهر ومدة العقد بالأشهر، أو اترك الثلاثة فارغة.", "Enter the monthly price, visits per month and contract months, or leave all three empty."));
    }
    const [monthlyPrice, visitsPerMonth, months] = terms;
    if (given === 3 && (!Number.isInteger(visitsPerMonth) || visitsPerMonth! < 1 || visitsPerMonth! > 8 || !Number.isInteger(months) || months! < 1 || months! > 36 || !(monthlyPrice! > 0))) {
      return toast.error(L("الزيارات من 1 إلى 8 شهريًا، والمدة من 1 إلى 36 شهرًا، والسعر أكبر من صفر.", "Visits 1–8 per month, length 1–36 months, and a price above zero."));
    }
    const body: OfferInput = {
      ...(given === 3 ? { monthlyPrice, visitsPerMonth, months } : {}),
      visitFee: num(f.visitFee),
      estimateMin: num(f.estimateMin),
      estimateMax: num(f.estimateMax),
      availability: f.availability.trim() || undefined,
      note: f.note.trim() || undefined,
    };
    if (body.visitFee == null && body.estimateMin == null && !body.note && body.monthlyPrice == null)
      return toast.error(L("أدخل رسوم المعاينة أو التكلفة أو شروط العقد أو ملاحظة.", "Enter a visit fee, an estimate, contract terms or a note."));
    setBusy("send");
    try {
      await servicesApi.submitOffer(job.id, body);
      toast.success(offer ? L("تم تحديث عرضك.", "Your offer was updated.") : L("تم إرسال عرضك.", "Your offer was sent."));
      load();
    } catch (err) {
      toast.error(apiError(err, L("تعذّر إرسال العرض", "Could not send the offer")));
    } finally {
      setBusy(null);
    }
  };
  const act = async (kind: "withdraw" | "decline") => {
    setBusy(kind);
    try {
      if (kind === "withdraw") await servicesApi.withdrawOffer(job.id);
      else await servicesApi.declineJob(job.id);
      if (kind === "decline") router.push("/provider");
      else load();
    } catch (err) {
      toast.error(apiError(err, L("تعذّر تنفيذ الطلب", "Could not complete the action")));
    } finally {
      setBusy(null);
    }
  };
  const e = job.elevator;

  const cash = (v: string | number) => money(v, offer?.currency ?? job.country.currency, job.country.currencyDecimals);
  const between = (min: string | number, max: string | number | null) =>
    max != null && Number(max) > Number(min) ? `\u2066${formatAmount(min, job.country.currencyDecimals)} – ${formatAmount(max, job.country.currencyDecimals)}\u2069 ${currencyLabel(offer?.currency ?? job.country.currency, ar)}` : cash(min);
  /** My offer in words, for when the job is closed and the form is gone. */
  const sent: Array<[string, string]> = !offer
    ? []
    : (
        [
          [L("رسوم المعاينة", "Visit fee"), offer.visitFee == null ? null : Number(offer.visitFee) > 0 ? cash(offer.visitFee) : L("معاينة مجانية", "Free visit")],
          [L("التكلفة التقديرية", "Estimate"), offer.estimateMin == null ? null : between(offer.estimateMin, offer.estimateMax)],
          [
            L("عقد صيانة شهري", "Monthly contract"),
            offer.monthlyPrice == null || !offer.visitsPerMonth || !offer.months
              ? null
              : L(
                  `${cash(offer.monthlyPrice)} شهريًا · ${arVisits(offer.visitsPerMonth)} شهريًا · ${arMonths(offer.months)}`,
                  `${cash(offer.monthlyPrice)} a month · ${offer.visitsPerMonth} ${offer.visitsPerMonth === 1 ? "visit" : "visits"} a month · ${offer.months} ${offer.months === 1 ? "month" : "months"}`,
                ),
          ],
          [L("المواعيد المتاحة", "Availability"), offer.availability],
          [L("ملاحظة للعميل", "Note to the customer"), offer.note],
        ] as Array<[string, string | null]>
      ).filter((row): row is [string, string] => !!row[1]);

  // Floors from the provider's side: request → offers → contact → work → rating.
  const floor = !offer || offer.status !== "ACTIVE" ? 1 : offer.contacted ? 3 : 2;
  const FIELD = "flex flex-col gap-2 text-sm";
  return (
    <div data-v2 className="min-h-[100dvh] bg-background pb-8 lg:min-h-0">
      <header className="bg-ink text-white">
        <div className="mx-auto w-full max-w-3xl px-2 pb-6 pt-2 lg:px-8 lg:pt-6">
          <div className="flex min-h-[52px] items-start gap-1">
            <BackButton href="/provider" label={L("كل الطلبات", "All jobs")} tone="ink" />
            <div className="flex min-w-0 flex-1 flex-col gap-1 pe-2 pt-2">
              <h1 className="m-0 text-[22px] font-bold leading-[1.35]">{job.title}</h1>
              <p className="m-0 flex flex-wrap items-center gap-2 text-[13px] text-on-ink-muted">
                {job.urgent && <StatusBadge tone="danger">{L("عاجل", "Urgent")}</StatusBadge>}
                <StatusBadge tone={open ? "success" : "neutral"}>{L(...STATUS_LABEL[job.status])}</StatusBadge>
                <span>{[name(job.category), job.reference, place(job), ago(job.createdAt)].filter(Boolean).join(" · ")}</span>
              </p>
            </div>
          </div>
          {open && <FloorIndicator current={floor} floors={fl.provider.jobFloors} tone="dark" label={fl.provider.floorsLabel} className="mt-4 px-2 lg:px-0" />}
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 pt-4 lg:px-8 lg:pt-8">
        <OfflineBanner />
        <section className="flex flex-col gap-3 rounded-lg bg-card p-4 shadow-1">
          <h2 className="m-0 text-base font-bold">{L("تفاصيل الطلب", "Job details")}</h2>
          {job.otherService && <p className="m-0 text-[15px] font-semibold">{job.otherService}</p>}
          {job.description && <p className="m-0 whitespace-pre-line text-[15px] leading-relaxed">{job.description}</p>}
          {job.images?.length ? (
            <div className="flex flex-wrap gap-2">
              {job.images.map((u) => (
                <Img key={u} src={u} frameClassName="size-24 rounded-sm" />
              ))}
            </div>
          ) : null}
          {job.voiceNoteUrl && <audio controls src={assetUrl(job.voiceNoteUrl)} className="h-11 w-full" />}
          <dl className="m-0 flex flex-col divide-y divide-divider border-t border-divider text-sm">
            {(e?.type || e?.floors || job.brand) && (
              <div className="flex items-baseline justify-between gap-4 py-2">
                <dt className="shrink-0 text-muted-foreground">{L("المصعد", "Elevator")}</dt>
                <dd className="m-0 text-end">{[e?.type && ELEVATOR_LABEL[e.type] ? L(...ELEVATOR_LABEL[e.type]) : null, e?.floors ? L(arFloors(e.floors), `${e.floors} ${e.floors === 1 ? "floor" : "floors"}`) : null, job.brand].filter(Boolean).join(" · ")}</dd>
              </div>
            )}
            {job.preferredTime && (
              <div className="flex items-baseline justify-between gap-4 py-2">
                <dt className="shrink-0 text-muted-foreground">{L("الموعد المناسب", "Preferred time")}</dt>
                <dd className="m-0 text-end">{job.preferredTime}</dd>
              </div>
            )}
            <div className="flex items-baseline justify-between gap-4 py-2">
              <dt className="shrink-0 text-muted-foreground">{L("العميل", "Customer")}</dt>
              <dd className="m-0 text-end">
                {job.requester.proType === "COMPANY" ? `${L("شركة", "Company")}${job.requester.companyName ? ` · ${job.requester.companyName}` : ""}` : job.requester.proType === "TECHNICIAN" ? L("فني", "Technician") : L("فرد", "Individual")} ·{" "}
                {L(`${arRequests(job.requester.jobsCount)} على مونترا`, `${job.requester.jobsCount} ${job.requester.jobsCount === 1 ? "request" : "requests"} on Montra`)}
              </dd>
            </div>
          </dl>
        </section>

        <section className="flex flex-col gap-4 rounded-lg bg-card p-4 shadow-1">
          <h2 className="m-0 text-base font-bold">{L("عرضك", "Your offer")}</h2>
          {offer?.hiddenAt && <p className="m-0 rounded-md bg-signal-soft px-3 py-2 text-sm text-signal-soft-foreground">{L(`أخفت الإدارة عرضك: ${offer.hiddenReason ?? ""}`, `Montra hid your offer: ${offer.hiddenReason ?? ""}`)}</p>}
          {offer?.contacted && (
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge tone="success">{L("تواصل معك العميل", "The customer contacted you")}</StatusBadge>
              {isCompany ? (
                <Link className="focus-ring flex min-h-11 items-center rounded-xs text-sm font-semibold text-action-text" href={`/provider/contracts?jobId=${job.id}`}>
                  {L("اعرض عليه عقد صيانة شهريًا", "Offer them a monthly maintenance contract")}
                </Link>
              ) : null}
            </div>
          )}
          {/* What I offered stays readable once the form is gone: this is what the customer agreed to. */}
          {!open && sent.length ? (
            <dl className="m-0 flex flex-col divide-y divide-divider text-sm">
              {sent.map(([label, value]) => (
                <div key={label} className="flex items-baseline justify-between gap-4 py-2">
                  <dt className="shrink-0 text-muted-foreground">{label}</dt>
                  <dd className="m-0 min-w-0 break-words text-end font-semibold">{value}</dd>
                </div>
              ))}
            </dl>
          ) : null}
          {!open && <p className="m-0 text-sm text-muted-foreground">{L("هذا الطلب لم يعد يستقبل عروضًا.", "This job no longer accepts offers.")}</p>}
          {open && !job.canOffer && !offer && (
            <div className="flex flex-col gap-3 text-sm">
              <p className="m-0">{L(`استخدمت كل الردود المجانية لهذا الشهر (${job.quota.limit ?? 0}).`, `You used all free answers this month (${job.quota.limit ?? 0}).`)}</p>
              <Link href="/provider/subscription" className="focus-ring press flex h-12 items-center justify-center rounded-md bg-action px-5 text-[15px] font-semibold text-action-foreground">{L("اشترك للرد بلا حدود", "Subscribe for unlimited answers")}</Link>
            </div>
          )}
          {open && (job.canOffer || offer) && (
            <>
              <div className="grid gap-3 sm:grid-cols-3">
                <label className={FIELD}>
                  <span className="font-medium">{L("رسوم المعاينة", "Visit fee")} ({currencyLabel(job.country.currency, ar)})</span>
                  <Input dir="ltr" inputMode="decimal" className="h-12 tabular" value={f.visitFee} onChange={(ev) => setF({ ...f, visitFee: ev.target.value })} />
                  <span className="text-[13px] text-muted-foreground">{L("اكتب 0 إذا كانت المعاينة مجانية.", "Type 0 if the visit is free.")}</span>
                </label>
                <label className={FIELD}>
                  <span className="font-medium">{L("التكلفة التقديرية من", "Estimate from")}</span>
                  <Input dir="ltr" inputMode="decimal" className="h-12 tabular" value={f.estimateMin} onChange={(ev) => setF({ ...f, estimateMin: ev.target.value })} />
                </label>
                <label className={FIELD}>
                  <span className="font-medium">{L("إلى (اختياري)", "To (optional)")}</span>
                  <Input dir="ltr" inputMode="decimal" className="h-12 tabular" value={f.estimateMax} onChange={(ev) => setF({ ...f, estimateMax: ev.target.value })} />
                </label>
              </div>
              {contractJob && (
                <fieldset data-testid="offer-contract-fields" className="m-0 flex flex-col gap-3 rounded-md border border-divider p-3">
                  <legend className="px-1 text-sm font-semibold">{L("عقد صيانة شهري (اختياري)", "Monthly maintenance contract (optional)")}</legend>
                  <p className="m-0 text-[13px] text-muted-foreground">
                    {L("أدخل الثلاثة معًا ليقبل العميل العقد بضغطة واحدة، أو اتركها فارغة.", "Fill all three so the customer can accept in one tap, or leave them empty.")}
                  </p>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <label className={FIELD}>
                      <span className="font-medium">{L("السعر الشهري", "Monthly price")} ({currencyLabel(job.country.currency, ar)})</span>
                      <Input dir="ltr" inputMode="decimal" className="h-12 tabular" value={f.monthlyPrice} onChange={(ev) => setF({ ...f, monthlyPrice: ev.target.value })} />
                    </label>
                    <label className={FIELD}>
                      <span className="font-medium">{L("الزيارات شهريًا", "Visits per month")}</span>
                      <Input dir="ltr" inputMode="numeric" className="h-12 tabular" value={f.visitsPerMonth} onChange={(ev) => setF({ ...f, visitsPerMonth: ev.target.value })} placeholder="1–8" />
                    </label>
                    <label className={FIELD}>
                      <span className="font-medium">{L("المدة بالأشهر", "Months")}</span>
                      <Input dir="ltr" inputMode="numeric" className="h-12 tabular" value={f.months} onChange={(ev) => setF({ ...f, months: ev.target.value })} placeholder="1–36" />
                    </label>
                  </div>
                </fieldset>
              )}
              <label className={FIELD}>
                <span className="font-medium">{L("المواعيد المتاحة", "Availability")}</span>
                <Input className="h-12" value={f.availability} maxLength={200} onChange={(ev) => setF({ ...f, availability: ev.target.value })} placeholder={L("مثال: غدًا بعد العصر", "e.g. tomorrow afternoon")} />
              </label>
              <label className={FIELD}>
                <span className="font-medium">{L("ملاحظة للعميل", "Note to the customer")}</span>
                <Textarea value={f.note} maxLength={2000} onChange={(ev) => setF({ ...f, note: ev.target.value })} />
              </label>
              <div className="flex flex-col gap-2 border-t border-divider pt-4">
                <p className="m-0 text-center text-[13px] text-muted-foreground">{L("لا تكتب رقمك: سيظهر للعميل عندما يختار التواصل معك.", "Do not type your number: the customer sees it when they choose to contact you.")}</p>
                <button type="button" onClick={() => void send()} disabled={!!busy} className="focus-ring press flex h-[54px] w-full items-center justify-center gap-2 rounded-md bg-action text-base font-semibold text-action-foreground hover:bg-action-hover disabled:opacity-60">
                  {busy === "send" && <Loader2 aria-hidden className="size-5 animate-spin" />}
                  {offer?.status === "ACTIVE" ? L("حدّث العرض", "Update offer") : L("أرسل العرض", "Send offer")}
                </button>
                {offer?.status === "ACTIVE" && (
                  <button type="button" onClick={() => void act("withdraw")} disabled={!!busy} className="focus-ring flex min-h-11 items-center justify-center rounded-md text-sm font-semibold text-destructive disabled:opacity-50">
                    {L("اسحب العرض", "Withdraw offer")}
                  </button>
                )}
              </div>
            </>
          )}
        </section>
        <div className="flex flex-wrap items-center gap-2">
          {open && !offer && (
            <button type="button" onClick={() => void act("decline")} disabled={!!busy} className="focus-ring flex min-h-11 items-center rounded-md px-3 text-sm font-semibold text-muted-foreground hover:text-foreground disabled:opacity-50">
              {L("غير متاح لهذا الطلب", "Not available for this job")}
            </button>
          )}
          <button type="button" onClick={() => setReporting(true)} className="focus-ring flex min-h-11 items-center gap-2 rounded-md px-3 text-sm font-semibold text-muted-foreground hover:text-foreground">
            <Flag aria-hidden className="size-5" strokeWidth={1.75} />
            {L("إبلاغ عن الطلب", "Report job")}
          </button>
        </div>
      </div>
      <ReportDialog target={reporting ? { targetType: "JOB", jobId: job.id } : null} onClose={() => setReporting(false)} />
    </div>
  );
}
