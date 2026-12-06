"use client";

/**
 * OWNER: agent "PROVIDERS". One of my jobs with its offers. Contact details in
 * an offer stay masked until «تواصل» (recorded; rating 24 h later).
 * `?rate=<offerId>` (rating reminder) highlights that offer.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Flag, Loader2, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useAuthStore } from "@/lib/store/auth.store";
import { apiError, useMarket } from "@/components/market/shared";
import { servicesApi, type Contact, type JobDetail, type JobOffer } from "../../_lib/api";
import { KIND_LABEL } from "../../_lib/labels";
import { Radiating } from "@/components/market/v2/Radiating";
import { useFlip } from "@/components/motion/useFlip";
import { ContactDialog, RateBox, ReportDialog, Stars } from "../../_ui/bits";
import { JobStatusBadge } from "../MyJobsClient";
import { DealBox } from "../../_ui/trust";
import { contractsApi } from "../../_lib/contracts";
import { assetUrl } from "@/lib/used/asset";
import { DetailPageSkeleton } from "@/components/ui/list-page-skeleton";

export function JobDetailClient() {
  const { id } = useParams<{ id: string }>();
  const rate = useSearchParams().get("rate");
  const router = useRouter();
  const { L, name, money, place, ago } = useMarket();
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

  useEffect(() => {
    if (sessionState === "anonymous") router.replace(`/login?redirect=${encodeURIComponent(`/technicians/jobs/${id}`)}`);
  }, [sessionState, router, id]);
  const load = useCallback(() => {
    servicesApi
      .myJob(id)
      .then(setJob)
      .catch((err) => setError(apiError(err, L("تعذّر تحميل الطلب", "Could not load the request"))));
  }, [id, L]);
  useEffect(() => {
    if (!user) return;
    load();
    const t = setInterval(load, 30_000);
    return () => clearInterval(t);
  }, [user, load]);

  if (error) return <p className="mx-auto max-w-3xl px-4 py-8 text-destructive">{error}</p>;
  if (!job) return <DetailPageSkeleton />;
  const d = job.country.currencyDecimals;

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
  const close = async (kind: "close" | "cancel") => {
    setBusy(kind);
    try {
      const r = await servicesApi.closeJob(job.id, kind);
      setJob((prev) => (prev ? { ...prev, status: r.status, canClose: false } : prev));
    } catch (err) {
      toast.error(apiError(err, L("تعذّر تنفيذ الطلب", "Could not complete the action")));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-8">
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-xl font-bold">{job.title}</h1>
          <JobStatusBadge status={job.status} />
        </div>
        <p className="text-xs text-muted-foreground">
          {name(job.category)} · {job.reference} · {place(job)} · {ago(job.createdAt)}
        </p>
        {job.hiddenAt && <Badge variant="warning">{L("أخفت الإدارة هذا الطلب عن مقدّمي الخدمة.", "Montra hid this request from providers.")}</Badge>}
        {job.description && <p className="whitespace-pre-line pt-2">{job.description}</p>}
        {job.images?.length ? (
          <div className="flex flex-wrap gap-2 pt-2">
            {job.images.map((u) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={u} src={u} alt="" className="size-20 rounded-md object-cover" />
            ))}
          </div>
        ) : null}
        {job.voiceNoteUrl && <audio controls src={assetUrl(job.voiceNoteUrl)} className="mt-2 w-full" />}
      </div>

      <DealBox deal={job.deal ?? null} submit={(b) => contractsApi.answerJobDeal(job.id, b)} onDone={(d) => setJob((prev) => (prev ? { ...prev, deal: d } : prev))} />
      <h2 className="font-semibold">{L("العروض", "Offers")}</h2>
      {job.offers.length === 0 && job.status === "OPEN" && (
        // v7 motion: the request reaching nearby providers; the real reach (providersNotified) when we have it.
        <div className="flex flex-col items-center gap-2 rounded-lg bg-card py-6 shadow-1">
          <Radiating />
          {reach ? <p className="m-0 text-sm font-semibold">{L(`أُرسل طلبك إلى ${reach} مقدّم خدمة.`, `Your request was sent to ${reach} providers.`)}</p> : null}
        </div>
      )}
      {job.offers.length === 0 && <p className="text-sm text-muted-foreground">{L("لم تصل عروض بعد. سنبلغك فور وصول أول عرض.", "No offers yet. We will tell you as soon as the first one arrives.")}</p>}
      <div ref={offersRef} className="contents">
      {job.offers.map((o) => (
        <Card key={o.id} data-flip={o.id} className={`space-y-2 p-4 ${rate === o.id ? "border-2 border-electric" : ""}`}>
          <div className="flex items-center justify-between gap-2">
            <Link href={`/technicians/${o.provider.id}`} className="font-semibold hover:underline">{o.provider.displayName}</Link>
            <span className="flex items-center gap-1 text-xs text-muted-foreground">
              {o.provider.ratingCount > 0 && <Stars value={o.provider.rating} size={3} />}
              {L(...KIND_LABEL[o.provider.kind])}
            </span>
          </div>
          {o.visitFee != null && (
            <p className="text-sm">
              {L("رسوم المعاينة", "Visit fee")}: {Number(o.visitFee) > 0 ? money(o.visitFee, o.currency, d) : L("معاينة مجانية", "Free visit")}
            </p>
          )}
          {o.estimateMin != null && (
            <p className="text-sm">
              {L("التكلفة التقديرية", "Estimate")}: {money(o.estimateMin, o.currency, d)}
              {o.estimateMax != null ? ` – ${money(o.estimateMax, o.currency, d)}` : ""}
            </p>
          )}
          {o.availability && <p className="text-sm">{L("المواعيد المتاحة", "Availability")}: {o.availability}</p>}
          {o.note && <p className="whitespace-pre-line text-sm text-muted-foreground">{o.note}</p>}
          {o.contactMasked && <p className="text-xs text-warning">{L("أُخفيت أرقام من العرض حتى تتواصل.", "Numbers in this offer are hidden until you contact.")}</p>}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="success" onClick={() => onContact(o)} disabled={busy === o.id}>
              {busy === o.id ? <Loader2 className="animate-spin" /> : <MessageCircle />}
              {o.contacted ? L("تم التواصل", "Contacted") : L("تواصل", "Contact")}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setReport(o.id)}>
              <Flag />
              {L("إبلاغ", "Report")}
            </Button>
          </div>
          {o.contacted && (
            <RateBox
              rateableAt={o.rateableAt}
              myReview={o.myReview}
              submit={(b) => servicesApi.rateOffer(o.id, b)}
              onDone={(r) => setJob((prev) => (prev ? { ...prev, offers: prev.offers.map((x) => (x.id === o.id ? { ...x, myReview: r } : x)) } : prev))}
            />
          )}
        </Card>
      ))}
      </div>

      {job.canClose && (
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => close("close")} disabled={!!busy}>{L("وجدت فنيًا", "I found a technician")}</Button>
          <Button variant="ghost" onClick={() => close("cancel")} disabled={!!busy}>{L("إلغاء الطلب", "Cancel request")}</Button>
        </div>
      )}
      <ContactDialog contact={contact?.c ?? null} name={contact?.name ?? ""} onClose={() => setContact(null)} />
      <ReportDialog target={report ? { targetType: "OFFER", offerId: report } : null} onClose={() => setReport(null)} />
    </div>
  );
}
