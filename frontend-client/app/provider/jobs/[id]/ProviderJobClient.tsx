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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useAuthStore } from "@/lib/store/auth.store";
import { apiError, useMarket } from "@/components/market/shared";
import { servicesApi, type OfferInput, type ProviderJob } from "../../../technicians/_lib/api";
import { ELEVATOR_LABEL, STATUS_LABEL } from "../../../technicians/_lib/labels";
import { ReportDialog } from "../../../technicians/_ui/bits";
import { assetUrl } from "@/lib/used/asset";
import { DetailPageSkeleton } from "@/components/ui/list-page-skeleton";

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
  const { L, name, place, ago } = useMarket();
  const { user, sessionState } = useAuthStore();
  const [job, setJob] = useState<ProviderJob | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [f, setF] = useState({ visitFee: "", estimateMin: "", estimateMax: "", availability: "", note: "" });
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
        if (o) setF({ visitFee: str(o.visitFee), estimateMin: str(o.estimateMin), estimateMax: str(o.estimateMax), availability: o.availability ?? "", note: o.note ?? "" });
      })
      .catch((err) => setError(apiError(err, L("تعذّر تحميل الطلب", "Could not load the job"))));
  }, [id, L]);
  useEffect(() => {
    if (user) load();
  }, [user, load]);

  if (error) return <p className="mx-auto max-w-3xl px-4 py-8 text-destructive">{error}</p>;
  if (!job) return <DetailPageSkeleton />;
  const open = job.status === "OPEN";
  const offer = job.myOffer;

  const send = async () => {
    const body: OfferInput = {
      visitFee: num(f.visitFee),
      estimateMin: num(f.estimateMin),
      estimateMax: num(f.estimateMax),
      availability: f.availability.trim() || undefined,
      note: f.note.trim() || undefined,
    };
    if (body.visitFee == null && body.estimateMin == null && !body.note) return toast.error(L("أدخل رسوم المعاينة أو التكلفة أو ملاحظة.", "Enter a visit fee, an estimate or a note."));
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

  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-8">
      <Link href="/provider" className="text-sm text-primary">{L("← كل الطلبات", "← All jobs")}</Link>
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-xl font-bold">{job.title}</h1>
          <div className="flex gap-1">
            {job.urgent && <Badge variant="destructive">{L("عاجل", "Urgent")}</Badge>}
            <Badge variant={open ? "success" : "outline"}>{L(...STATUS_LABEL[job.status])}</Badge>
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          {name(job.category)} · {job.reference} · {place(job)} · {ago(job.createdAt)}
        </p>
        {job.description && <p className="whitespace-pre-line pt-2">{job.description}</p>}
        {job.images?.length ? (
          <div className="flex flex-wrap gap-2 pt-2">
            {job.images.map((u) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={u} src={u} alt="" className="size-24 rounded-md object-cover" />
            ))}
          </div>
        ) : null}
        {job.voiceNoteUrl && <audio controls src={assetUrl(job.voiceNoteUrl)} className="mt-2 w-full" />}
        {(e?.type || e?.floors || job.brand) && (
          <p className="text-sm">
            {L("المصعد", "Elevator")}: {[e?.type && ELEVATOR_LABEL[e.type] ? L(...ELEVATOR_LABEL[e.type]) : null, e?.floors ? L(`${e.floors} أدوار`, `${e.floors} floors`) : null, job.brand].filter(Boolean).join(" · ")}
          </p>
        )}
        {job.preferredTime && <p className="text-sm">{L("الموعد المناسب", "Preferred time")}: {job.preferredTime}</p>}
        <p className="text-xs text-muted-foreground">
          {L("العميل", "Customer")}: {job.requester.proType === "COMPANY" ? `${L("شركة", "Company")}${job.requester.companyName ? ` · ${job.requester.companyName}` : ""}` : job.requester.proType === "TECHNICIAN" ? L("فني", "Technician") : L("فرد", "Individual")} ·{" "}
          {L(`${job.requester.jobsCount} طلبات على مونترا`, `${job.requester.jobsCount} requests on Montra`)}
        </p>
      </div>

      <Card className="space-y-3 p-4">
        <h2 className="font-semibold">{L("عرضك", "Your offer")}</h2>
        {offer?.hiddenAt && <Badge variant="warning">{L(`أخفت الإدارة عرضك: ${offer.hiddenReason ?? ""}`, `Montra hid your offer: ${offer.hiddenReason ?? ""}`)}</Badge>}
        {offer?.contacted && <Badge variant="success">{L("تواصل معك العميل", "The customer contacted you")}</Badge>}
        {offer?.contacted && (
          <Link className="text-sm text-primary underline" href={`/provider/contracts?jobId=${job.id}`}>
            {L("اعرض عليه عقد صيانة شهريًا", "Offer them a monthly maintenance contract")}
          </Link>
        )}
        {!open && <p className="text-sm text-muted-foreground">{L("هذا الطلب لم يعد يستقبل عروضًا.", "This job no longer accepts offers.")}</p>}
        {open && !job.canOffer && !offer && (
          <div className="space-y-2 text-sm">
            <p>{L(`استخدمت كل الردود المجانية لهذا الشهر (${job.quota.limit ?? 0}).`, `You used all free answers this month (${job.quota.limit ?? 0}).`)}</p>
            <Button asChild size="sm" variant="electric"><Link href="/provider/subscription">{L("اشترك للرد بلا حدود", "Subscribe for unlimited answers")}</Link></Button>
          </div>
        )}
        {open && (job.canOffer || offer) && (
          <div className="space-y-3">
            <p className="text-xs text-muted-foreground">{L(`المبالغ بعملة ${job.country.currency}`, `Amounts in ${job.country.currency}`)}</p>
            <div className="grid gap-3 sm:grid-cols-3">
              <Input dir="ltr" inputMode="decimal" value={f.visitFee} onChange={(ev) => setF({ ...f, visitFee: ev.target.value })} placeholder={L("رسوم المعاينة (0 = مجانية)", "Visit fee (0 = free)")} />
              <Input dir="ltr" inputMode="decimal" value={f.estimateMin} onChange={(ev) => setF({ ...f, estimateMin: ev.target.value })} placeholder={L("التكلفة التقديرية من", "Estimate from")} />
              <Input dir="ltr" inputMode="decimal" value={f.estimateMax} onChange={(ev) => setF({ ...f, estimateMax: ev.target.value })} placeholder={L("إلى (اختياري)", "To (optional)")} />
            </div>
            <Input value={f.availability} maxLength={200} onChange={(ev) => setF({ ...f, availability: ev.target.value })} placeholder={L("المواعيد المتاحة (مثال: غدًا بعد العصر)", "Availability (e.g. tomorrow afternoon)")} />
            <Textarea value={f.note} maxLength={2000} onChange={(ev) => setF({ ...f, note: ev.target.value })} placeholder={L("ملاحظة للعميل", "Note to the customer")} />
            <p className="text-xs text-muted-foreground">{L("لا تكتب رقمك: سيظهر للعميل عندما يختار التواصل معك.", "Do not type your number: the customer sees it when they choose to contact you.")}</p>
            <div className="flex flex-wrap gap-2">
              <Button variant="electric" onClick={send} disabled={!!busy}>
                {busy === "send" && <Loader2 className="animate-spin" />}
                {offer?.status === "ACTIVE" ? L("تحديث العرض", "Update offer") : L("إرسال العرض", "Send offer")}
              </Button>
              {offer?.status === "ACTIVE" && <Button variant="ghost" onClick={() => act("withdraw")} disabled={!!busy}>{L("سحب العرض", "Withdraw offer")}</Button>}
            </div>
          </div>
        )}
      </Card>
      <div className="flex flex-wrap gap-2">
        {open && !offer && <Button variant="outline" onClick={() => act("decline")} disabled={!!busy}>{L("غير متاح لهذا الطلب", "Not available for this job")}</Button>}
        <Button variant="ghost" onClick={() => setReporting(true)}>
          <Flag />
          {L("إبلاغ عن الطلب", "Report job")}
        </Button>
      </div>
      <ReportDialog target={reporting ? { targetType: "JOB", jobId: job.id } : null} onClose={() => setReporting(false)} />
    </div>
  );
}
