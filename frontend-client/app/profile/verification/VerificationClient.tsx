"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BadgeCheck, Building2, CheckCircle2, Clock, Loader2, Upload, Wrench, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { apiClient } from "@/lib/api/client";
import { compressImage } from "@/lib/market/compress";
import { useAuthStore } from "@/lib/store/auth.store";
import type { Country, MyVerification, ProType } from "@/lib/market/types";
import { DOC_LABELS, apiError, flag, useMarket } from "@/components/market/shared";

/**
 * Technicians and installation companies send their documents once; after an
 * admin approves, every trader sees the badge on their requests and can price
 * for a professional.
 */
export function VerificationClient() {
  const { L, name, proLabel } = useMarket();
  const router = useRouter();
  const { user, sessionState, fetchUser } = useAuthStore();
  const [mine, setMine] = useState<MyVerification | null>(null);
  const [countries, setCountries] = useState<Country[]>([]);
  const [type, setType] = useState<ProType>("TECHNICIAN");
  const [countryCode, setCountryCode] = useState("EG");
  const [companyName, setCompanyName] = useState("");
  const [note, setNote] = useState("");
  const [docs, setDocs] = useState<Record<string, string>>({});
  const [uploading, setUploading] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (sessionState === "anonymous") router.replace("/login?redirect=/profile/verification");
  }, [sessionState, router]);

  useEffect(() => {
    if (!user) return;
    apiClient.getMyVerification().then(setMine).catch(() => undefined);
    apiClient.getCountries(true).then(setCountries).catch(() => undefined);
    if (user.countryCode) setCountryCode(user.countryCode);
  }, [user]);

  const country = countries.find((c) => c.code === countryCode);
  const required = country?.proDocs[type] ?? mine?.requiredDocuments?.[type] ?? [];

  const upload = async (kind: string, file: File | undefined) => {
    if (!file) return;
    setUploading(kind);
    try {
      const { url } = await apiClient.uploadVerificationDoc(await compressImage(file, { maxSide: 2200, quality: 0.85 }));
      setDocs((d) => ({ ...d, [kind]: url }));
    } catch (err) {
      toast.error(apiError(err, L("تعذّر رفع المستند", "Could not upload the document")));
    } finally {
      setUploading(null);
    }
  };

  const submit = async () => {
    setSubmitting(true);
    try {
      await apiClient.submitVerification({
        type,
        countryCode,
        companyName: type === "COMPANY" ? companyName.trim() : undefined,
        documents: Object.entries(docs).map(([kind, url]) => ({ kind, url: String(url) })),
        note: note.trim() || undefined,
      });
      toast.success(L("تم إرسال طلبك للمراجعة", "Sent for review"));
      setMine(await apiClient.getMyVerification());
      await fetchUser();
    } catch (err) {
      toast.error(apiError(err, L("تعذّر إرسال الطلب", "Could not submit")));
    } finally {
      setSubmitting(false);
    }
  };

  if (!mine) return <Loader2 className="mx-auto my-16 size-6 animate-spin text-muted-foreground" />;

  const pending = mine.latest?.status === "PENDING";
  const ready = required.every((k) => docs[k]) && (type !== "COMPANY" || companyName.trim().length >= 2);

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-8">
      <div className="space-y-2">
        <h1 className="text-2xl font-bold">{L("توثيق الفنيين والشركات", "Technician & company verification")}</h1>
        <p className="text-muted-foreground">
          {L(
            "التجار يرون شارة «موثّق» على طلباتك، فيعرفون أنك فني أو شركة تركيب ويعطونك سعر المحترفين.",
            "Traders see a “verified” badge on your requests, know you are a professional, and price accordingly.",
          )}
        </p>
      </div>

      {mine.proType && (
        <Card className="flex items-center gap-3 border-success/40 bg-success-soft p-4">
          <BadgeCheck className="size-6 text-success" />
          <div>
            <p className="font-semibold">{proLabel(mine.proType)}</p>
            {mine.companyName && <p className="text-sm">{mine.companyName}</p>}
          </div>
        </Card>
      )}

      {pending && (
        <Card className="space-y-3 p-4" role="status">
          <div className="flex items-center gap-3">
            <Clock className="size-5 text-warning" />
            <div>
              <p className="font-semibold">{L("استلمنا طلبك وهو قيد المراجعة", "We received your request and it is under review")}</p>
              {mine.latest?.createdAt && (
                <p className="text-xs text-muted-foreground">
                  {L("تاريخ الإرسال: ", "Submitted on ")}
                  {new Date(mine.latest.createdAt).toLocaleDateString()}
                </p>
              )}
            </div>
          </div>
          <ol className="list-decimal space-y-1.5 ps-5 text-sm text-muted-foreground">
            <li>{L("يراجع فريق مونترا مستنداتك — عادةً خلال يوم عمل.", "The Montra team reviews your documents, usually within one working day.")}</li>
            <li>{L("سيصلك إشعار بالنتيجة (القبول أو سبب الرفض)، ولا داعي للبقاء على هذه الصفحة.", "You will get a notification with the result (approval, or the reason if declined); you do not need to stay on this page.")}</li>
            <li>{L("بعد القبول تظهر للتجار شارة «موثّق» على طلباتك.", "After approval, traders see the “verified” badge on your requests.")}</li>
          </ol>
        </Card>
      )}

      {mine.latest?.status === "REJECTED" && (
        <Card className="flex items-start gap-3 border-destructive/30 p-4">
          <XCircle className="mt-0.5 size-5 text-destructive" />
          <div>
            <p className="font-semibold">{L("لم يُقبل الطلب السابق", "Your last request was not approved")}</p>
            {mine.latest.rejectionReason && <p className="text-sm text-muted-foreground">{mine.latest.rejectionReason}</p>}
          </div>
        </Card>
      )}

      {!pending && (
        <Card className="space-y-5 p-5">
          <div className="grid grid-cols-2 gap-3">
            {(["TECHNICIAN", "COMPANY"] as ProType[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setType(t);
                  setDocs({});
                }}
                aria-pressed={type === t}
                className={`flex flex-col items-center gap-2 rounded-md border p-4 text-sm font-semibold ${
                  type === t ? "border-electric bg-electric/5 text-electric" : "hover:bg-muted"
                }`}
              >
                {t === "TECHNICIAN" ? <Wrench className="size-6" /> : <Building2 className="size-6" />}
                {t === "TECHNICIAN" ? L("فني مصاعد", "Elevator technician") : L("شركة تركيب / صيانة", "Installation / maintenance company")}
              </button>
            ))}
          </div>

          <label className="block space-y-1.5 text-sm">
            <span className="font-medium">{L("دولة المستندات", "Country of the documents")}</span>
            <select
              className="h-11 w-full rounded-md border border-input bg-background px-3"
              value={countryCode}
              onChange={(e) => {
                setCountryCode(e.target.value);
                setDocs({});
              }}
            >
              {countries.map((c) => (
                <option key={c.code} value={c.code}>
                  {flag(c.code)} {name(c)}
                </option>
              ))}
            </select>
          </label>

          {type === "COMPANY" && (
            <div className="space-y-1.5">
              <Label htmlFor="v-company">{L("اسم الشركة", "Company name")}</Label>
              <Input id="v-company" maxLength={200} value={companyName} onChange={(e) => setCompanyName(e.target.value)} />
            </div>
          )}

          <div className="space-y-3">
            <p className="text-sm font-medium">{L("المستندات المطلوبة (صورة واضحة لكل مستند)", "Required documents (a clear photo of each)")}</p>
            {required.map((kind) => {
              const [ar, en] = DOC_LABELS[kind] ?? [kind, kind];
              return (
                <label key={kind} className="flex cursor-pointer items-center justify-between gap-3 rounded-md border p-3">
                  <span className="text-sm">{L(ar, en)}</span>
                  {uploading === kind ? (
                    <Loader2 className="size-5 animate-spin" />
                  ) : docs[kind] ? (
                    <CheckCircle2 className="size-5 text-success" />
                  ) : (
                    <span className="flex items-center gap-1 text-sm font-medium text-primary">
                      <Upload className="size-4" /> {L("رفع", "Upload")}
                    </span>
                  )}
                  <input type="file" accept="image/*" hidden onChange={(e) => void upload(kind, e.target.files?.[0])} />
                </label>
              );
            })}
            <p className="text-xs text-muted-foreground">
              {L("مستنداتك محفوظة بشكل خاص ولا يراها إلا فريق المراجعة.", "Your documents are stored privately; only the review team sees them.")}
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="v-note">{L("ملاحظة (اختياري)", "Note (optional)")}</Label>
            <Textarea id="v-note" rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
          </div>

          <Button variant="electric" size="lg" className="w-full" disabled={!ready || submitting} onClick={() => void submit()}>
            {submitting && <Loader2 className="animate-spin" />}
            {L("إرسال للمراجعة", "Submit for review")}
          </Button>
        </Card>
      )}
    </div>
  );
}
