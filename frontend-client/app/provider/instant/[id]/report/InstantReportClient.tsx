"use client";

/** «تقرير الزيارة»: findings, work done, parts, labour, visit fee, photos. The total is computed here and again by the server. */

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ImagePlus, Loader2, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { BackButton } from "@/components/v2/AppBar";
import { apiClient } from "@/lib/api/client";
import { compressImage } from "@/lib/market/compress";
import { apiError, useMarket } from "@/components/market/shared";
import { servicesApi, type InstantProviderJob, type InstantReportPart } from "../../../../technicians/_lib/api";
import { ProviderGate, useMyProvider } from "../../../_guard";

const MAX_PHOTOS = 6;
const MAX_PARTS = 30;

export function InstantReportClient() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { L, money } = useMarket();
  const { me, error } = useMyProvider(`/provider/instant/${id}/report`);
  const [job, setJob] = useState<InstantProviderJob | null>(null);
  const [findings, setFindings] = useState("");
  const [workDone, setWorkDone] = useState("");
  const [recommendations, setRecommendations] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const [parts, setParts] = useState<Array<{ name: string; qty: string; unitPrice: string }>>([]);
  const [labour, setLabour] = useState("");
  const [visitFee, setVisitFee] = useState("");
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (!me?.profile) return;
    servicesApi
      .instantJob(id)
      .then((j) => {
        setJob(j);
        const r = j.report;
        if (r) {
          setFindings(r.findings);
          setWorkDone(r.workDone ?? "");
          setRecommendations(r.recommendations ?? "");
          setPhotos(r.photos);
          setParts(r.parts.map((p: InstantReportPart) => ({ name: p.name, qty: String(p.qty), unitPrice: String(p.unitPrice) })));
          setLabour(r.labour ? String(r.labour) : "");
          setVisitFee(r.visitFee ? String(r.visitFee) : "");
        }
      })
      .catch(() => toast.error(L("تعذّر تحميل الطلب", "Could not load the job")));
  }, [me?.profile, id, L]);

  const num = (s: string) => (s.trim() === "" ? 0 : Number(s));
  const total = parts.reduce((a, p) => a + (Number(p.qty) || 0) * (Number(p.unitPrice) || 0), 0) + num(labour) + num(visitFee);
  const currency = job?.country.currency ?? "EGP";
  const decimals = job?.country.currencyDecimals ?? 2;

  const addFiles = async (files: FileList | null) => {
    if (!files) return;
    setUploading(true);
    try {
      for (const f of Array.from(files).slice(0, MAX_PHOTOS - photos.length)) {
        const { url } = await apiClient.uploadImage(await compressImage(f));
        setPhotos((p) => [...p, url].slice(0, MAX_PHOTOS));
      }
    } catch (e) {
      toast.error(apiError(e, L("تعذّر رفع الصورة", "Could not upload the image")));
    } finally {
      setUploading(false);
    }
  };

  const submit = async () => {
    if (findings.trim().length < 2) return toast.error(L("اكتب ما وجدته في الزيارة.", "Write what you found."));
    for (const p of parts) if (!p.name.trim() || !(Number(p.qty) >= 1) || !(Number(p.unitPrice) >= 0)) return toast.error(L("راجع بيانات القطع.", "Check the parts."));
    setBusy(true);
    try {
      await servicesApi.instantReport(id, {
        findings: findings.trim(),
        workDone: workDone.trim() || undefined,
        recommendations: recommendations.trim() || undefined,
        photos: photos.length ? photos : undefined,
        parts: parts.length ? parts.map((p) => ({ name: p.name.trim(), qty: Math.round(Number(p.qty)), unitPrice: Number(p.unitPrice) })) : undefined,
        labour: num(labour) || undefined,
        visitFee: num(visitFee) || undefined,
      });
      toast.success(L("أُرسل التقرير للعميل.", "Report sent to the customer."));
      router.push(`/provider/instant/${id}`);
    } catch (e) {
      toast.error(apiError(e, L("تعذّر إرسال التقرير", "Could not send the report")));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ProviderGate me={me} error={error}>
      <div data-v2 className="mx-auto flex max-w-2xl flex-col gap-4 px-4 py-6">
        <BackButton href={`/provider/instant/${id}`} label={L("الطلب", "The job")} />
        <h1 className="m-0 text-xl font-bold">{L("تقرير الزيارة", "Visit report")}</h1>
        <section className="flex flex-col gap-4 rounded-lg bg-card p-4 shadow-1">
          <div className="space-y-1">
            <label className="text-sm font-semibold" htmlFor="rp-findings">{L("ماذا وجدت؟", "What did you find?")}</label>
            <Textarea id="rp-findings" value={findings} onChange={(e) => setFindings(e.target.value)} maxLength={4000} />
          </div>
          <div className="space-y-1">
            <label className="text-sm font-semibold" htmlFor="rp-work">{L("ما الذي تم تنفيذه؟ (اختياري)", "Work done (optional)")}</label>
            <Textarea id="rp-work" value={workDone} onChange={(e) => setWorkDone(e.target.value)} maxLength={4000} />
          </div>
          <div className="space-y-1">
            <label className="text-sm font-semibold" htmlFor="rp-rec">{L("توصيات (اختياري)", "Recommendations (optional)")}</label>
            <Textarea id="rp-rec" value={recommendations} onChange={(e) => setRecommendations(e.target.value)} maxLength={4000} />
          </div>
          <div className="space-y-2">
            <p className="m-0 text-sm font-semibold">{L("صور (اختياري)", "Photos (optional)")}</p>
            <div className="flex flex-wrap gap-2">
              {photos.map((u, i) => (
                <div key={u} className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={u} alt="" className="size-20 rounded-md object-cover" />
                  <button type="button" className="absolute -end-2 -top-2 rounded-full bg-card p-1 shadow" onClick={() => setPhotos((p) => p.filter((_, j) => j !== i))} aria-label={L("حذف", "Remove")}>
                    <X className="size-3" />
                  </button>
                </div>
              ))}
              {photos.length < MAX_PHOTOS && (
                <label className="flex size-20 cursor-pointer items-center justify-center rounded-md border border-dashed">
                  {uploading ? <Loader2 className="animate-spin" /> : <ImagePlus />}
                  <input type="file" accept="image/*" multiple className="hidden" onChange={(e) => void addFiles(e.target.files)} />
                </label>
              )}
            </div>
          </div>
          <div className="space-y-2">
            <p className="m-0 text-sm font-semibold">{L("القطع المستخدمة", "Parts used")}</p>
            {parts.map((p, i) => (
              <div key={i} className="grid grid-cols-[1fr_64px_96px_36px] items-center gap-2">
                <Input value={p.name} onChange={(e) => setParts((a) => a.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} placeholder={L("اسم القطعة", "Part")} maxLength={120} />
                <Input value={p.qty} onChange={(e) => setParts((a) => a.map((x, j) => (j === i ? { ...x, qty: e.target.value.replace(/\D/g, "") } : x)))} inputMode="numeric" dir="ltr" aria-label={L("الكمية", "Qty")} />
                <Input value={p.unitPrice} onChange={(e) => setParts((a) => a.map((x, j) => (j === i ? { ...x, unitPrice: e.target.value.replace(/[^\d.]/g, "") } : x)))} inputMode="decimal" dir="ltr" aria-label={L("سعر الوحدة", "Unit price")} />
                <button type="button" onClick={() => setParts((a) => a.filter((_, j) => j !== i))} aria-label={L("حذف", "Remove")}>
                  <X className="size-4" />
                </button>
              </div>
            ))}
            {parts.length < MAX_PARTS && (
              <button type="button" onClick={() => setParts((a) => [...a, { name: "", qty: "1", unitPrice: "" }])} className="focus-ring flex h-11 items-center gap-1 rounded-md bg-muted px-3 text-sm font-semibold">
                <Plus className="size-4" />
                {L("أضف قطعة", "Add a part")}
              </button>
            )}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="text-sm font-semibold" htmlFor="rp-labour">{L("المصنعية", "Labour")}</label>
              <Input id="rp-labour" value={labour} onChange={(e) => setLabour(e.target.value.replace(/[^\d.]/g, ""))} inputMode="decimal" dir="ltr" />
            </div>
            <div className="space-y-1">
              <label className="text-sm font-semibold" htmlFor="rp-visit">{L("رسوم الزيارة", "Visit fee")}</label>
              <Input id="rp-visit" value={visitFee} onChange={(e) => setVisitFee(e.target.value.replace(/[^\d.]/g, ""))} inputMode="decimal" dir="ltr" />
            </div>
          </div>
          <p className="m-0 flex justify-between border-t pt-3 font-bold">
            <span>{L("الإجمالي", "Total")}</span>
            <span className="tabular">{money(total, currency, decimals)}</span>
          </p>
          <Button variant="electric" disabled={busy || uploading} onClick={() => void submit()}>
            {busy && <Loader2 className="animate-spin" />}
            {L("أرسل التقرير للعميل", "Send the report to the customer")}
          </Button>
        </section>
      </div>
    </ProviderGate>
  );
}
