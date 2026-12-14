"use client";

/**
 * OWNER: agent "PROVIDERS". One of my jobs with its offers. Contact details in
 * an offer stay masked until «تواصل» (recorded; rating 24 h later).
 * `?rate=<offerId>` (rating reminder) highlights that offer.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Flag, Headphones, Loader2, MessageCircle } from "lucide-react";
import { AcceptContract, JobCloseActions, OfferContractTerms } from "@/components/v10/JobSheets";
import { useV10 } from "@/lib/i18n/v10";
import { supportHref } from "@/lib/support-ref";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { BackButton } from "@/components/v2/AppBar";
import { Avatar } from "@/components/v2/Avatar";
import { FloorIndicator } from "@/components/v2/FloorIndicator";
import { Img } from "@/components/v2/Img";
import { Price } from "@/components/v2/Price";
import { Rating } from "@/components/v2/Rating";
import { Sheet } from "@/components/v2/Sheet";
import { StatusBadge } from "@/components/v2/StatusBadge";
import { ErrorState, OfflineBanner, SignInState } from "@/components/v2/StateView";
import { useFlows } from "@/lib/i18n/flows";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/lib/store/auth.store";
import { apiError, useMarket } from "@/components/market/shared";
import { servicesApi, type Contact, type JobDetail, type JobOffer } from "../../_lib/api";
import { KIND_LABEL } from "../../_lib/labels";
import { Radiating } from "@/components/market/v2/Radiating";
import { useFlip } from "@/components/motion/useFlip";
import { ContactDialog, RateBox, ReportDialog } from "../../_ui/bits";
import { JobStatusBadge } from "../MyJobsClient";
import { DealBox } from "../../_ui/trust";
import { InstantStepper } from "../../_ui/instant";
import { WorkGallery } from "../../_ui/works";
import { contractsApi } from "../../_lib/contracts";
import { assetUrl } from "@/lib/used/asset";
import { ProviderDisclaimer } from "@/components/legal/SafetyDisclaimer";
import { useJobEvents, pollMs } from "@/lib/market-chat/use-job-events";

export function JobDetailClient() {
  const { id } = useParams<{ id: string }>();
  const rate = useSearchParams().get("rate");
  const router = useRouter();
  const { L, ar, name, place, ago } = useMarket();
  const f = useFlows();
  const v10 = useV10();
  const [openId, setOpenId] = useState<string | null>(null);
  const { user, sessionState } = useAuthStore();
  const [job, setJob] = useState<JobDetail | null>(null);
  // v7 motion (visual only): the reach passed as ?sent= after sending, and offers that polling brings drop in.
  const sentParam = Number(useSearchParams().get("sent"));
  const reach = Number.isFinite(sentParam) && sentParam > 0 ? sentParam : null;
  const offersRef = useRef<HTMLDivElement>(null);
  useFlip(offersRef, (job?.offers ?? []).map((o) => o.id).join(","));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [contact, setContact] = useState<{ name: string; c: Contact } | null>(null);
  const [report, setReport] = useState<string | null>(null);
  // ?rate=<offerId> (rating reminder) opens that offer.
  useEffect(() => {
    if (rate) setOpenId(rate);
  }, [rate]);

  useEffect(() => {
    if (sessionState === "anonymous") router.replace(`/login?redirect=${encodeURIComponent(`/technicians/jobs/${id}`)}`);
  }, [sessionState, router, id]);
  const load = useCallback(() => {
    servicesApi
      .myJob(id)
      .then(setJob)
      .catch((err) => setError(apiError(err, L("تعذّر تحميل الطلب", "Could not load the request"))));
  }, [id, L]);
  // Instant jobs also push `job.updated` over the chat socket; polling stays as the fallback (30 s anyway here).
  const { live } = useJobEvents(!!user, load);
  useEffect(() => {
    if (!user) return;
    load();
    const t = setInterval(load, pollMs(live, 30_000));
    return () => clearInterval(t);
  }, [user, load, live]);

  if (sessionState === "anonymous") return <SignInState redirect={`/technicians/jobs/${id}`} />;
  if (error && !job) {
    return (
      <div data-v2 className="mx-auto max-w-xl">
        <OfflineBanner className="mx-4 mt-4" />
        <ErrorState message={error} onRetry={() => { setError(null); load(); }} />
      </div>
    );
  }
  if (!job) return <JobSkeleton />;
  const d = job.country.currencyDecimals;
  const Chevron = ar ? ChevronLeft : ChevronRight;
  const selected = openId ? job.offers.find((o) => o.id === openId) ?? null : null;
  // «فني فوري»: an INSTANT job has its own live stepper until it falls back to offers.
  if (job.instant && job.instant.state !== "FELL_BACK") {
    return (
      <div data-v2 className="min-h-[100dvh] bg-background pb-8 lg:min-h-0">
        <header className="bg-ink text-white">
          <div className="mx-auto w-full max-w-3xl px-2 pb-6 pt-2 lg:px-8 lg:pt-6">
            <div className="flex min-h-[52px] items-start gap-1">
              <BackButton href="/technicians/jobs" label={L("طلباتي", "My requests")} tone="ink" />
              <div className="flex min-w-0 flex-1 flex-col gap-1 pe-2 pt-2">
                <h1 className="m-0 text-[22px] font-bold leading-[1.35]">{job.title}</h1>
                <p className="m-0 text-[13px] text-on-ink-muted">{[name(job.category), job.reference, place(job), ago(job.createdAt)].filter(Boolean).join(" · ")}</p>
              </div>
            </div>
          </div>
        </header>
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 pt-4 lg:px-8 lg:pt-8">
          <OfflineBanner />
          <InstantStepper jobId={job.id} decimals={d} initial={job.instant} onChange={(v) => v.state === "FELL_BACK" && load()} />
        </div>
      </div>
    );
  }

  const onContact = async (o: JobOffer) => {
    setBusy(o.id);
    try {
      const c = await servicesApi.contactOffer(o.id);
      setContact({ name: o.provider.displayName, c });
      setJob((prev) =>
        prev ? { ...prev, offers: prev.offers.map((x) => (x.id === o.id ? { ...x, contacted: true, revealId: c.revealId, rateableAt: c.rateableAt, note: c.note ?? x.note, availability: c.availability ?? x.availability, contactMasked: false } : x)) } : prev,
      );
    } catch (err) {
      toast.error(apiError(err, L("تعذّر جلب بيانات التواصل", "Could not load the contact details")));
    } finally {
      setBusy(null);
    }
  };
  return (
    <div data-v2 className="min-h-[100dvh] bg-background pb-8 lg:min-h-0">
      {/* Hero: the job's floors on navy. */}
      <header className="bg-ink text-white">
        <div className="mx-auto w-full max-w-3xl px-2 pb-6 pt-2 lg:px-8 lg:pt-6">
          <div className="flex min-h-[52px] items-start gap-1">
            <BackButton href="/technicians/jobs" label={L("طلباتي", "My requests")} tone="ink" />
            <div className="flex min-w-0 flex-1 flex-col gap-1 pe-2 pt-2">
              <h1 className="m-0 text-[22px] font-bold leading-[1.35]">{job.title}</h1>
              <p className="m-0 flex flex-wrap items-center gap-2 text-[13px] text-on-ink-muted">
                <JobStatusBadge status={job.status} />
                <span>{[name(job.category), job.reference, place(job), ago(job.createdAt)].filter(Boolean).join(" · ")}</span>
              </p>
            </div>
          </div>
          <FloorIndicator current={jobFloor(job)} floors={f.provider.jobFloors} tone="dark" label={f.provider.floorsLabel} className="mt-4 px-2 lg:px-0" />
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 pt-4 lg:px-8 lg:pt-8">
        <OfflineBanner />
        {job.hiddenAt && (
          <p role="status" className="m-0 rounded-md bg-signal-soft px-4 py-3 text-sm text-signal-soft-foreground">
            {L("أخفت الإدارة هذا الطلب عن مقدّمي الخدمة.", "Montra hid this request from providers.")}
          </p>
        )}

        <DealBox deal={job.deal ?? null} submit={(b) => contractsApi.answerJobDeal(job.id, b)} onDone={(dv) => setJob((prev) => (prev ? { ...prev, deal: dv } : prev))} />

        <section className="flex flex-col gap-3" aria-labelledby="offers-h">
          <h2 id="offers-h" className="m-0 text-base font-bold">{L("العروض", "Offers")}</h2>
          {job.offers.length > 0 ? <ProviderDisclaimer /> : null}
          {job.offers.length === 0 && job.status === "OPEN" ? (
            // v7 motion: the request reaching nearby providers; the real reach (providersNotified) when we have it.
            <div className="flex flex-col items-center gap-2 rounded-lg bg-card px-4 py-6 text-center shadow-1">
              <Radiating />
              {reach ? <p className="m-0 text-sm font-medium">{L(`أُرسل طلبك إلى ${reach} مقدّم خدمة.`, `Your request was sent to ${reach} providers.`)}</p> : null}
              <p className="m-0 text-sm text-muted-foreground">{L("لم تصل عروض بعد. سنبلغك فور وصول أول عرض.", "No offers yet. We will tell you as soon as the first one arrives.")}</p>
            </div>
          ) : job.offers.length === 0 ? (
            <p className="m-0 rounded-lg bg-card p-4 text-sm text-muted-foreground shadow-1">{L("لم تصل عروض.", "No offers arrived.")}</p>
          ) : (
            <div ref={offersRef} className="contents">
              <ul className="m-0 flex list-none flex-col divide-y divide-divider rounded-lg bg-card p-0 shadow-1">
                {job.offers.map((o) => (
                  <li key={o.id} data-flip={o.id}>
                    <button
                      type="button"
                      data-testid="job-offer-row"
                      onClick={() => setOpenId(o.id)}
                      className={cn(
                        "focus-ring flex min-h-[72px] w-full items-center gap-3 rounded-lg px-4 py-3 text-start transition-colors duration-200 hover:bg-muted",
                        rate === o.id && "bg-action-soft/60",
                      )}
                    >
                      <Avatar name={o.provider.displayName} src={o.provider.logo} shape="round" size="sm" />
                      <span className="flex min-w-0 flex-1 flex-col gap-1">
                        <span className="truncate text-[15px] font-medium">{o.provider.displayName}</span>
                        <span className="flex flex-wrap items-center gap-2 text-[13px] text-muted-foreground">
                          {o.provider.ratingCount > 0 && <Rating value={o.provider.rating} count={o.provider.ratingCount} />}
                          <span>{L(...KIND_LABEL[o.provider.kind])}</span>
                          {o.contacted && <StatusBadge tone="verified">{L("تواصلت", "Contacted")}</StatusBadge>}
                        </span>
                      </span>
                      <span className="flex shrink-0 flex-col items-end gap-1">
                        {o.visitFee != null ? (
                          Number(o.visitFee) > 0 ? (
                            <Price amount={o.visitFee} currency={o.currency} decimals={d} size="sm" />
                          ) : (
                            <span className="text-[13px] font-medium text-success">{L("معاينة مجانية", "Free visit")}</span>
                          )
                        ) : o.estimateMin != null ? (
                          <Price amount={o.estimateMin} currency={o.currency} decimals={d} size="sm" />
                        ) : null}
                        {o.visitFee != null && <span className="text-xs text-muted-foreground">{L("رسوم المعاينة", "Visit fee")}</span>}
                      </span>
                      <Chevron aria-hidden className="size-5 shrink-0 text-text-faint" strokeWidth={1.75} />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <section className="flex flex-col gap-3 rounded-lg bg-card p-4 shadow-1">
          <h2 className="m-0 text-base font-bold">{L("تفاصيل الطلب", "Request details")}</h2>
          {job.otherService && <p className="m-0 text-[15px] font-semibold">{job.otherService}</p>}
          {job.description && <p className="m-0 whitespace-pre-line text-[15px] leading-relaxed">{job.description}</p>}
          {job.images?.length ? (
            <div className="flex flex-wrap gap-2">
              {job.images.map((u) => (
                <Img key={u} src={u} frameClassName="size-20 rounded-sm" />
              ))}
            </div>
          ) : null}
          {job.voiceNoteUrl && <audio controls src={assetUrl(job.voiceNoteUrl)} className="h-11 w-full" />}
        </section>

        <JobCloseActions job={job} onChanged={(status) => setJob((prev) => (prev ? { ...prev, status, canClose: false } : prev))} />
        <Link
          href={supportHref("JOB", job.id, job.reference)}
          className="focus-ring flex min-h-11 items-center justify-center gap-2 self-center rounded-md px-3 text-[13px] font-semibold text-action-text"
        >
          <Headphones aria-hidden className="size-4" strokeWidth={1.75} />
          {v10.support.help}
        </Link>
      </div>

      {/* The offer sheet: the only «تواصل», then rating and report. */}
      <Sheet
        open={!!selected}
        onOpenChange={(v) => !v && setOpenId(null)}
        title={selected?.provider.displayName ?? ""}
        description={selected ? L(...KIND_LABEL[selected.provider.kind]) : undefined}
        closeLabel={L("إغلاق", "Close")}
        footer={
          selected ? (
            <button
              type="button"
              onClick={() => void onContact(selected)}
              disabled={busy === selected.id}
              className="focus-ring press flex h-[54px] w-full items-center justify-center gap-2 rounded-md bg-action text-base font-semibold text-action-foreground hover:bg-action-hover disabled:opacity-60"
            >
              {busy === selected.id ? <Loader2 aria-hidden className="size-5 animate-spin" /> : <MessageCircle aria-hidden className="size-5" strokeWidth={1.75} />}
              {selected.contacted ? L("بيانات التواصل", "Contact details") : L("تواصل مع الفني", "Contact the technician")}
            </button>
          ) : undefined
        }
      >
        {selected && (
          <div className="flex flex-col gap-4">
            <dl className="m-0 flex flex-col divide-y divide-divider text-sm">
              {selected.visitFee != null && (
                <div className="flex items-baseline justify-between gap-4 py-2">
                  <dt className="text-muted-foreground">{L("رسوم المعاينة", "Visit fee")}</dt>
                  <dd className="m-0">{Number(selected.visitFee) > 0 ? <Price amount={selected.visitFee} currency={selected.currency} decimals={d} size="sm" /> : L("معاينة مجانية", "Free visit")}</dd>
                </div>
              )}
              {selected.estimateMin != null && (
                <div className="flex items-baseline justify-between gap-4 py-2">
                  <dt className="text-muted-foreground">{L("التكلفة التقديرية", "Estimate")}</dt>
                  <dd className="m-0 flex items-baseline gap-1" dir="ltr">
                    <Price amount={selected.estimateMin} currency={selected.currency} decimals={d} size="sm" />
                    {selected.estimateMax != null && (
                      <>
                        <span aria-hidden>–</span>
                        <Price amount={selected.estimateMax} currency={selected.currency} decimals={d} size="sm" />
                      </>
                    )}
                  </dd>
                </div>
              )}
              {selected.availability && (
                <div className="flex items-baseline justify-between gap-4 py-2">
                  <dt className="shrink-0 text-muted-foreground">{L("المواعيد المتاحة", "Availability")}</dt>
                  <dd className="m-0 text-end">{selected.availability}</dd>
                </div>
              )}
            </dl>
            <OfferContractTerms offer={selected} decimals={d} />
            <AcceptContract offer={selected} />
            {selected.note && <p className="m-0 whitespace-pre-line text-sm text-muted-foreground">{selected.note}</p>}
            {selected.works && (
              <div className="flex flex-col gap-2 border-t border-divider pt-3">
                <p className="m-0 text-sm font-semibold">{L(`أعماله السابقة في ${name(selected.works.category)}`, `Their past work in ${name(selected.works.category)}`)}</p>
                <WorkGallery groups={[selected.works]} showService={false} />
              </div>
            )}
            {selected.contactMasked && <p className="m-0 rounded-md bg-signal-soft px-3 py-2 text-[13px] text-signal-soft-foreground">{L("أُخفيت أرقام من العرض حتى تتواصل.", "Numbers in this offer are hidden until you contact.")}</p>}
            <Link href={`/technicians/${selected.provider.id}`} className="focus-ring flex min-h-11 items-center self-start rounded-xs text-sm font-semibold text-action-text">
              {f.provider.viewProfile}
            </Link>
            {selected.contacted && (
              <div className="border-t border-divider pt-4">
                <RateBox
                  rateableAt={selected.rateableAt}
                  myReview={selected.myReview}
                  submit={(b) => servicesApi.rateOffer(selected.id, b)}
                  onDone={(r) => setJob((prev) => (prev ? { ...prev, offers: prev.offers.map((x) => (x.id === selected.id ? { ...x, myReview: r } : x)) } : prev))}
                />
              </div>
            )}
            <button type="button" onClick={() => setReport(selected.id)} className="focus-ring flex min-h-11 items-center gap-2 self-start rounded-md text-sm font-semibold text-muted-foreground hover:text-foreground">
              <Flag aria-hidden className="size-5" strokeWidth={1.75} />
              {L("إبلاغ", "Report")}
            </button>
          </div>
        )}
      </Sheet>
      <ContactDialog contact={contact?.c ?? null} name={contact?.name ?? ""} onClose={() => setContact(null)} />
      <ReportDialog target={report ? { targetType: "OFFER", offerId: report } : null} onClose={() => setReport(null)} />
    </div>
  );
}

/** Where a job stands as floors: request → offers → contact → work → rating. */
function jobFloor(job: JobDetail): number {
  if (job.offers.some((o) => o.myReview)) return 5;
  if (job.deal?.answer === "HIRED") return 4;
  if (job.offers.some((o) => o.contacted)) return 3;
  if (job.offers.length > 0) return 2;
  return 1;
}

function JobSkeleton() {
  return (
    <div aria-busy className="min-h-[100dvh] bg-background lg:min-h-0">
      <div className="bg-ink">
        <div className="mx-auto max-w-3xl px-4 pb-6 pt-4 lg:px-8">
          <div className="h-[52px]" />
          <div className="mt-4 flex justify-between px-2">
            {[0, 1, 2, 3, 4].map((i) => (
              <span key={i} className="size-[30px] rounded-full bg-ink-2" />
            ))}
          </div>
        </div>
      </div>
      <div className="mx-auto flex max-w-3xl flex-col gap-3 px-4 pt-4 lg:px-8 lg:pt-8">
        {[0, 1, 2].map((i) => (
          <div key={i} className="skeleton h-[72px] rounded-lg" />
        ))}
      </div>
    </div>
  );
}
