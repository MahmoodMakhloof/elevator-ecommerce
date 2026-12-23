"use client";

/**
 * OWNER: agent "COMPLETE-SERVICES". One maintenance contract, for the customer
 * («عقودي»: accept/decline, confirm or dispute visits, request a needed part in
 * the open market, cancel) or the provider («عقود الصيانة»: log visits with
 * notes/photos/issues, withdraw, cancel, renew). Money stays off-platform.
 */

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { CheckCircle2, Loader2, MessageCircle, Phone, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { RowsSkeleton } from "./list";
import { ErrorState } from "@/components/v2/StateView";
import { useAuthStore } from "@/lib/store/auth.store";
import { apiClient } from "@/lib/api/client";
import { compressImage } from "@/lib/market/compress";
import { apiError, useMarket } from "@/components/market/shared";
import { localDay } from "@/lib/utils";
import { VISIT_STATUS_LABEL, contractsApi, partDraftUrl, type Contract, type ContractVisit, type PartyContact } from "../_lib/contracts";
import { ContractStatusBadge } from "./trust";
import { arElevators, arMonths, arVisits } from "@/lib/i18n/plural";

type Role = "customer" | "provider";

export function ContractDetail({ role }: { role: Role }) {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { L, money } = useMarket();
  const { user, sessionState } = useAuthStore();
  const [c, setC] = useState<Contract | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [accepting, setAccepting] = useState(false);
  const [reasonFor, setReasonFor] = useState<"cancel" | "decline" | null>(null);
  const [reason, setReason] = useState("");
  const [dispute, setDispute] = useState<ContractVisit | null>(null);
  const [logging, setLogging] = useState<ContractVisit | null>(null);
  const self = role === "customer" ? `/technicians/contracts/${id}` : `/provider/contracts/${id}`;

  useEffect(() => {
    if (sessionState === "anonymous") router.replace(`/login?redirect=${encodeURIComponent(self)}`);
  }, [sessionState, router, self]);
  const load = useCallback(() => {
    (role === "customer" ? contractsApi.get(id) : contractsApi.providerGet(id))
      .then(setC)
      .catch((err) => setError(apiError(err, L("تعذّر تحميل العقد", "Could not load the contract"))));
  }, [id, role, L]);
  useEffect(() => {
    if (user) load();
  }, [user, load]);

  const run = async (key: string, fn: () => Promise<Contract>, ok?: string) => {
    setBusy(key);
    try {
      setC(await fn());
      if (ok) toast.success(ok);
      return true;
    } catch (err) {
      toast.error(apiError(err, L("تعذّر تنفيذ الطلب", "Could not complete the action")));
      return false;
    } finally {
      setBusy(null);
    }
  };

  if (error && !c) return <ErrorState className="mx-auto max-w-xl" message={error} onRetry={() => window.location.reload()} />;
  if (!c) return <div className="mx-auto max-w-3xl px-4 py-6"><RowsSkeleton rows={3} height="h-32" /></div>;
  const d = c.currencyDecimals;
  const date = (s: string | null) => (s ? new Date(s).toLocaleDateString("en-GB") : "—");
  const other: PartyContact | null = role === "customer" ? c.providerContact : c.customerContact;
  // One main button on the schedule: the visit whose turn it is.
  const nextVisit = c.visits?.find((v) => v.canLog && v.status === "SCHEDULED")?.id;

  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-8">
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-xl font-bold">{L("عقد صيانة", "Maintenance contract")} {c.reference}</h1>
          <ContractStatusBadge status={c.status} />
        </div>
        <p className="text-sm text-muted-foreground">
          {role === "customer" ? (
            <Link className="hover:underline" href={`/technicians/${c.provider.id}`}>{c.provider.displayName}</Link>
          ) : (
            other?.name ?? L("العميل", "The customer")
          )}{" "}
          · {c.buildingAddress}
        </p>
      </div>

      <section className="rounded-lg bg-card shadow-1 grid gap-4 p-4 text-sm sm:grid-cols-2">
        <p>{L("عدد المصاعد", "Elevators")}: <b>{c.elevatorsCount}</b>{c.brand ? ` (${c.brand})` : ""}</p>
        <p>{L("الزيارات", "Visits")}: <b>{L(`${c.visitsPerMonth} شهريًا`, `${c.visitsPerMonth} / month`)}</b></p>
        <p>{L("السعر الشهري", "Monthly price")}: <b>{money(c.monthlyPrice, c.currency, d)}</b></p>
        <p>{L("القيمة الإجمالية", "Total value")}: <b>{money(c.totalValue, c.currency, d)}</b></p>
        <p>{L("المدة", "Term")}: <b>{L(arMonths(c.months), `${c.months} months`)}</b> {L(`(من ${date(c.startDate)} إلى ${date(c.endDate)})`, `(${date(c.startDate)} to ${date(c.endDate)})`)}</p>
        <p>
          {L("الدفع", "Payment")}:{" "}
          {c.billing === "IN_APP"
            ? L("عبر مونترا (قريبًا)", "Through Montra (coming soon)")
            : L("مباشرةً بين الطرفين — مونترا تسجّل السعر المتفق عليه فقط", "Directly between you — Montra only records the agreed price")}
        </p>
        {c.terms && <p className="whitespace-pre-line sm:col-span-2">{L("الشروط", "Terms")}: {c.terms}</p>}
        {c.proposalExpiresAt && <p className="text-xs text-muted-foreground sm:col-span-2">{L("صالح للرد حتى", "Answer before")} {date(c.proposalExpiresAt)}</p>}
        {c.cancelReason && <p className="text-destructive sm:col-span-2">{L("سبب الإلغاء", "Cancel reason")}: {c.cancelReason}</p>}
        {c.declineReason && <p className="text-muted-foreground sm:col-span-2">{L("سبب الرفض", "Decline reason")}: {c.declineReason}</p>}
      </section>

      {other && (other.phone || other.whatsapp) && (
        <section className="rounded-lg bg-card shadow-1 flex flex-wrap items-center gap-2 p-4">
          <span className="w-full text-sm font-semibold sm:w-auto">{role === "customer" ? L("تواصل مع مقدّم الخدمة", "Contact the provider") : L("بيانات العميل", "Customer contact")}</span>
          {other.phone && (
            <Button asChild size="sm" variant="outline">
              <a href={`tel:${other.phone}`} dir="ltr"><Phone />{other.phone}</a>
            </Button>
          )}
          {other.whatsappUrl && (
            <Button asChild size="sm" variant="success">
              <a href={other.whatsappUrl} target="_blank" rel="noreferrer"><MessageCircle />{L("واتساب", "WhatsApp")}</a>
            </Button>
          )}
        </section>
      )}

      <div className="flex flex-wrap gap-2">
        {c.can.accept && (
          <Button disabled={!!busy} onClick={() => setAccepting(true)}>{L("قبول العقد", "Accept the contract")}</Button>
        )}
        {c.can.decline && <Button variant="outline" disabled={!!busy} onClick={() => setReasonFor("decline")}>{L("رفض", "Decline")}</Button>}
        {c.can.withdraw && <Button variant="outline" disabled={!!busy} onClick={() => run("withdraw", () => contractsApi.withdraw(c.id))}>{L("سحب العرض", "Withdraw the offer")}</Button>}
        {c.can.renew && (
          <Button variant="electric" disabled={!!busy} onClick={async () => {
            setBusy("renew");
            try {
              const n = await contractsApi.renew(c.id, {});
              toast.success(L("أُرسل عرض التجديد للعميل", "Renewal offer sent"));
              router.push(`/provider/contracts/${n.id}`);
            } catch (err) {
              toast.error(apiError(err, L("تعذّر إرسال التجديد", "Could not send the renewal")));
            } finally {
              setBusy(null);
            }
          }}>
            {L("اقترح التجديد", "Propose renewal")}
          </Button>
        )}
        {c.can.cancel && <Button variant="ghost" className="text-destructive" disabled={!!busy} onClick={() => setReasonFor("cancel")}>{L("إلغاء العقد", "Cancel the contract")}</Button>}
      </div>

      {c.visits && c.visits.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-semibold">
            {L("جدول الزيارات", "Visit schedule")}{" "}
            <span className="text-xs font-normal text-muted-foreground">
              {L(`مؤكدة ${c.summary.confirmed} من ${c.summary.total}`, `${c.summary.confirmed} of ${c.summary.total} confirmed`)}
              {c.summary.missed ? ` · ${L("فائتة", "missed")} ${c.summary.missed}` : ""}
            </span>
          </h2>
          {c.visits.map((v) => (
            <section key={v.id} className="rounded-lg bg-card shadow-1 flex flex-col gap-2 p-4">
              <div className="flex items-center justify-between gap-2 text-sm">
                <span>
                  #{v.seq} · {L("موعدها", "due")} {date(v.dueDate)}
                  {v.visitedAt && ` · ${L("تمت في", "done on")} ${date(v.visitedAt)}`}
                </span>
                <Badge variant={v.status === "CONFIRMED" ? "success" : v.status === "LOGGED" || v.status === "DISPUTED" ? "warning" : "secondary"}>
                  {L(...VISIT_STATUS_LABEL[v.status])}
                  {v.confirmedBy === "AUTO" ? L(" (تلقائيًا)", " (auto)") : ""}
                </Badge>
              </div>
              {v.notes && <p className="whitespace-pre-line text-sm">{v.notes}</p>}
              {v.photos.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {v.photos.map((u) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <a key={u} href={u} target="_blank" rel="noreferrer"><img src={u} alt="" className="size-16 rounded object-cover" /></a>
                  ))}
                </div>
              )}
              {v.issues.map((i) => (
                <div key={i.index} className="rounded-md bg-muted/50 p-2 text-sm">
                  <p className="font-medium">{i.title}{i.needsPart && <Badge variant="info" className="ms-2">{L("يحتاج قطعة", "Needs a part")}</Badge>}</p>
                  {i.description && <p className="text-muted-foreground">{i.description}</p>}
                  {i.partRequestId && (
                    <Link className="text-primary underline" href={`/market/requests/${i.partRequestId}`}>{L("طلب القطعة في السوق المفتوح", "The part request in the open market")}</Link>
                  )}
                  {role === "customer" && i.partRequestDraft && (
                    <Button size="sm" variant="electric" className="mt-1" onClick={() => router.push(partDraftUrl(i.partRequestDraft!))}>
                      {L("اطلب القطعة من السوق", "Request the part from the market")}
                    </Button>
                  )}
                </div>
              ))}
              {v.disputeNote && <p className="text-sm text-warning">{L("اعتراض العميل", "Customer dispute")}: {v.disputeNote}</p>}
              <div className="flex flex-wrap gap-2">
                {v.canConfirm && (
                  <>
                    <Button size="sm" variant="success" disabled={!!busy} onClick={() => run(`confirm-${v.id}`, () => contractsApi.confirmVisit(c.id, v.id))}>
                      <CheckCircle2 />{L("تأكيد الزيارة", "Confirm the visit")}
                    </Button>
                    <Button size="sm" variant="outline" disabled={!!busy} onClick={() => setDispute(v)}>{L("اعتراض", "Dispute")}</Button>
                  </>
                )}
                {v.canLog && (
                  <Button size="sm" variant={v.id === nextVisit ? "default" : "outline"} onClick={() => setLogging(v)}>
                    {v.status === "SCHEDULED" || v.status === "MISSED" ? L("تسجيل الزيارة", "Log the visit") : L("تعديل التسجيل", "Edit the log")}
                  </Button>
                )}
              </div>
            </section>
          ))}
        </section>
      )}

      {/* A year of visits starts here: one look at the terms before it does. */}
      <Dialog open={accepting} onOpenChange={setAccepting}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{L("قبول عقد الصيانة", "Accept the maintenance contract")}</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-1 text-sm">
            <p className="font-semibold">{c.provider.displayName}</p>
            <p>
              {L(
                `${arElevators(c.elevatorsCount)} · ${arVisits(c.visitsPerMonth)} شهريًا · ${arMonths(c.months)}`,
                `${c.elevatorsCount} ${c.elevatorsCount === 1 ? "elevator" : "elevators"} · ${c.visitsPerMonth} ${c.visitsPerMonth === 1 ? "visit" : "visits"} a month · ${c.months} ${c.months === 1 ? "month" : "months"}`,
              )}
            </p>
            <p>{money(c.monthlyPrice, c.currency, d)} {L("شهريًا", "a month")}</p>
            <p className="text-muted-foreground">
              {L("تُجدول الزيارات فور القبول، والدفع مباشرةً بينك وبين الشركة. يمكنك إلغاء العقد لاحقًا.", "The visits are scheduled once you accept, and you pay the company directly. You can cancel later.")}
            </p>
          </div>
          <DialogFooter>
            <Button
              disabled={!!busy}
              onClick={async () => {
                await run("accept", () => contractsApi.accept(c.id), L("بدأ العقد وجُدولت الزيارات", "The contract started and visits are scheduled"));
                setAccepting(false);
              }}
            >
              {busy === "accept" && <Loader2 className="animate-spin" />}
              {L("قبول العقد", "Accept the contract")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!reasonFor} onOpenChange={(o) => !o && setReasonFor(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{reasonFor === "cancel" ? L("إلغاء العقد", "Cancel the contract") : L("رفض العرض", "Decline the offer")}</DialogTitle>
          </DialogHeader>
          {reasonFor === "cancel" && (
            <p className="text-sm text-muted-foreground">{L("تُلغى الزيارات القادمة، وتبقى الزيارات المسجلة قابلة للتأكيد.", "Upcoming visits are cancelled; logged visits can still be confirmed.")}</p>
          )}
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder={L("السبب", "Reason")} />
          <DialogFooter>
            <Button
              disabled={!!busy || (reasonFor === "cancel" && reason.trim().length < 3)}
              onClick={async () => {
                const ok = await run(reasonFor!, () =>
                  reasonFor === "decline"
                    ? contractsApi.decline(c.id, reason.trim() || undefined)
                    : role === "customer"
                      ? contractsApi.cancel(c.id, reason.trim())
                      : contractsApi.providerCancel(c.id, reason.trim()),
                );
                if (ok) {
                  setReasonFor(null);
                  setReason("");
                }
              }}
            >
              {L("تأكيد", "Confirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!dispute} onOpenChange={(o) => !o && setDispute(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{L("اعتراض على الزيارة", "Dispute the visit")}</DialogTitle>
          </DialogHeader>
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder={L("ما المشكلة؟", "What went wrong?")} />
          <DialogFooter>
            <Button
              disabled={!!busy || reason.trim().length < 3}
              onClick={async () => {
                if (await run("dispute", () => contractsApi.disputeVisit(c.id, dispute!.id, reason.trim()))) {
                  setDispute(null);
                  setReason("");
                }
              }}
            >
              {L("إرسال", "Send")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {logging && <LogVisitDialog contract={c} visit={logging} onClose={() => setLogging(null)} onSaved={(n) => { setC(n); setLogging(null); }} />}
    </div>
  );
}

/** Provider: log a visit (date, notes, photo URLs from uploads, issues found; "needs a part" gives the customer a part-request draft). */
function LogVisitDialog({ contract, visit, onClose, onSaved }: { contract: Contract; visit: ContractVisit; onClose: () => void; onSaved: (c: Contract) => void }) {
  const { L } = useMarket();
  const [visitedAt, setVisitedAt] = useState(visit.visitedAt?.slice(0, 10) ?? localDay());
  const [notes, setNotes] = useState(visit.notes ?? "");
  const [photos, setPhotos] = useState<string[]>(visit.photos);
  const [uploading, setUploading] = useState(false);
  const [issues, setIssues] = useState(visit.issues.map((i) => ({ title: i.title, description: i.description ?? "", needsPart: i.needsPart })));
  const [busy, setBusy] = useState(false);

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setUploading(true);
    try {
      for (const f of Array.from(files).slice(0, 10 - photos.length)) {
        const { url } = await apiClient.uploadImage(await compressImage(f));
        setPhotos((p) => [...p, url]);
      }
    } catch (err) {
      toast.error(apiError(err, L("تعذّر رفع الصورة", "Could not upload the photo")));
    } finally {
      setUploading(false);
    }
  };
  const save = async () => {
    setBusy(true);
    try {
      const n = await contractsApi.logVisit(contract.id, visit.id, {
        visitedAt: new Date(`${visitedAt}T12:00:00Z`).toISOString(),
        notes: notes.trim() || undefined,
        photos,
        issues: issues.filter((i) => i.title.trim().length >= 2).map((i) => ({ title: i.title.trim(), description: i.description.trim() || undefined, needsPart: i.needsPart })),
      });
      toast.success(L("سُجلت الزيارة وأُبلغ العميل لتأكيدها", "Visit logged; the customer was asked to confirm"));
      onSaved(n);
    } catch (err) {
      toast.error(apiError(err, L("تعذّر تسجيل الزيارة", "Could not log the visit")));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{L(`تسجيل الزيارة رقم ${visit.seq}`, `Log visit #${visit.seq}`)}</DialogTitle>
        </DialogHeader>
        <label className="space-y-1 text-sm">
          <span>{L("تاريخ الزيارة", "Visit date")}</span>
          <Input type="date" value={visitedAt} max={localDay()} onChange={(e) => setVisitedAt(e.target.value)} />
        </label>
        <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={L("ما تم في الزيارة (تزييت، فحص الفرامل، ضبط الأبواب…)", "What was done (lubrication, brake check, door adjustment…)")} />
        <div className="space-y-1 text-sm">
          <span>{L("صور", "Photos")}</span>
          <div className="flex flex-wrap gap-2">
            {photos.map((u) => (
              <button key={u} type="button" onClick={() => setPhotos((p) => p.filter((x) => x !== u))} title={L("حذف", "Remove")}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={u} alt="" className="size-14 rounded object-cover" />
              </button>
            ))}
            {photos.length < 10 && (
              <label className="flex size-14 cursor-pointer items-center justify-center rounded border border-dashed">
                {uploading ? <Loader2 className="animate-spin" /> : <Plus />}
                <input type="file" accept="image/*" multiple className="hidden" onChange={(e) => upload(e.target.files)} />
              </label>
            )}
          </div>
        </div>
        <div className="space-y-2">
          <p className="text-sm font-medium">{L("ملاحظات ومشكلات", "Issues found")}</p>
          {issues.map((i, idx) => (
            <div key={idx} className="space-y-1 rounded-md border p-2">
              <div className="flex gap-2">
                <Input value={i.title} placeholder={L("المشكلة", "Issue")} onChange={(e) => setIssues((l) => l.map((x, j) => (j === idx ? { ...x, title: e.target.value } : x)))} />
                <Button size="icon" variant="ghost" onClick={() => setIssues((l) => l.filter((_, j) => j !== idx))} aria-label={L("حذف", "Remove")}><Trash2 /></Button>
              </div>
              <Input value={i.description} placeholder={L("تفاصيل (اختياري)", "Details (optional)")} onChange={(e) => setIssues((l) => l.map((x, j) => (j === idx ? { ...x, description: e.target.value } : x)))} />
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={i.needsPart} onChange={(e) => setIssues((l) => l.map((x, j) => (j === idx ? { ...x, needsPart: e.target.checked } : x)))} />
                {L("تحتاج قطعة غيار (يصل العميل طلب جاهز للسوق المفتوح)", "Needs a spare part (the customer gets a ready open-market request)")}
              </label>
            </div>
          ))}
          {issues.length < 10 && (
            <Button size="sm" variant="outline" onClick={() => setIssues((l) => [...l, { title: "", description: "", needsPart: false }])}><Plus />{L("إضافة مشكلة", "Add an issue")}</Button>
          )}
        </div>
        <DialogFooter>
          <Button onClick={save} disabled={busy || uploading}>{busy && <Loader2 className="animate-spin" />}{L("حفظ", "Save")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
