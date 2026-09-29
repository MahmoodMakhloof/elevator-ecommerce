"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { isAxiosError } from "axios";
import { toast } from "react-hot-toast";
import { ArrowRight, CalendarPlus, CheckCircle2, ImagePlus, Loader2, Pause, Play, X, XCircle } from "lucide-react";
import { apiClient } from "@/lib/api/client";
import {
  INVOICE_STATUS_LABELS,
  MaintenanceSubscription,
  MaintenanceVisit,
  SUBSCRIPTION_STATUS_META,
  VISIT_STATUS_LABELS,
  formatContractDate,
} from "@/lib/maintenance";
import { formatCairoDate } from "@/lib/service-requests";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ReceiptReview } from "@/components/service-requests/ReceiptReview";
import { formatCurrency } from "@/lib/utils";

function errorMessage(err: unknown, fallback: string): string {
  if (isAxiosError(err)) {
    const msg = (err.response?.data as { message?: string } | undefined)?.message;
    if (msg) return Array.isArray(msg) ? msg.join("، ") : msg;
  }
  return fallback;
}

/** "2026-10-05T09:00" in the admin's local time → ISO. */
const toIso = (local: string) => new Date(local).toISOString();

export default function MaintenanceContractPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [sub, setSub] = useState<MaintenanceSubscription | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [editVisit, setEditVisit] = useState<MaintenanceVisit | null>(null);
  const [completeVisit, setCompleteVisit] = useState<MaintenanceVisit | null>(null);

  const load = useCallback(async () => {
    try {
      setSub(await apiClient.getMaintenanceContract(params.id));
    } catch (err) {
      toast.error(errorMessage(err, "تعذر تحميل العقد"));
      router.push("/dashboard/maintenance");
    } finally {
      setLoading(false);
    }
  }, [params.id, router]);

  useEffect(() => {
    void load();
  }, [load]);

  /** Runs an action that returns the updated contract. */
  const run = async (fn: () => Promise<MaintenanceSubscription>, success: string, fallback: string) => {
    setBusy(true);
    try {
      setSub(await fn());
      toast.success(success);
      return true;
    } catch (err) {
      toast.error(errorMessage(err, fallback));
      return false;
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }
  if (!sub) return null;

  const meta = SUBSCRIPTION_STATUS_META[sub.status];
  const running = sub.status === "ACTIVE" || sub.status === "PAUSED";
  const invoices = sub.invoices ?? [];
  const visits = sub.visits ?? [];
  const pendingReceipts = invoices.filter((i) => i.status === "RECEIPT_SUBMITTED");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Button variant="ghost" size="sm" asChild>
            <Link href="/dashboard/maintenance">
              <ArrowRight className="h-4 w-4" /> عقود الصيانة
            </Link>
          </Button>
          <h1 className="mt-2 flex flex-wrap items-center gap-2 text-2xl font-bold">
            {sub.referenceCode}
            <Badge className={meta.className}>{meta.label}</Badge>
            {sub.autoRenew && <Badge variant="outline">العميل طلب التجديد</Badge>}
          </h1>
        </div>
        {running && (
          <div className="flex flex-wrap gap-2">
            {sub.status === "ACTIVE" ? (
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => run(() => apiClient.setMaintenanceContractState(sub.id, "pause"), "تم إيقاف العقد مؤقتاً", "تعذر الإيقاف")}
              >
                <Pause className="h-4 w-4" /> إيقاف مؤقت
              </Button>
            ) : (
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => run(() => apiClient.setMaintenanceContractState(sub.id, "resume"), "العقد رجع نشط", "تعذر الاستئناف")}
              >
                <Play className="h-4 w-4" /> استئناف
              </Button>
            )}
            <Button variant="destructive" disabled={busy} onClick={() => setCancelOpen(true)}>
              <XCircle className="h-4 w-4" /> إلغاء العقد
            </Button>
          </div>
        )}
      </div>

      <Card>
        <CardContent className="grid gap-4 pt-6 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <Info label="العميل" value={`${sub.contactName} — ${sub.contactPhone}`} />
          <Info label="العنوان" value={`${sub.governorate} — ${sub.city} — ${sub.street}${sub.landmark ? ` (${sub.landmark})` : ""}`} />
          <Info label="المدة" value={`${formatContractDate(sub.startDate)} → ${formatContractDate(sub.endDate)} (${sub.contractMonths} شهر)`} />
          <Info label="الزيارات" value={`${sub.visitsPerMonth} في الشهر`} />
          <Info label="القيمة الشهرية" value={formatCurrency(sub.monthlyPrice)} />
          <Info label="إجمالي العقد" value={formatCurrency(sub.contractTotal)} />
          <Info label="مدفوع مقدماً" value={formatCurrency(sub.upfrontPaid)} />
          {sub.serviceRequest && (
            <div>
              <p className="text-xs text-muted-foreground">طلب الخدمة</p>
              <Link href={`/dashboard/service-requests/${sub.serviceRequest.id}`} className="font-medium underline">
                {sub.serviceRequest.referenceCode}
              </Link>
            </div>
          )}
          {sub.cancelReason && <Info label="سبب الإلغاء" value={sub.cancelReason} />}
        </CardContent>
      </Card>

      {pendingReceipts.map((inv) => (
        <ReceiptReview
          key={inv.id}
          title={`إيصال فاتورة شهر ${inv.periodIndex}`}
          amount={inv.amountDue}
          receiptUrl={inv.receiptUrl}
          reference={inv.receiptReference}
          onConfirm={async () => {
            setSub(await apiClient.confirmMaintenanceInvoice(sub.id, inv.id));
            toast.success("تم تأكيد الدفع");
          }}
          onReject={async (reason) => {
            setSub(await apiClient.rejectMaintenanceInvoice(sub.id, inv.id, reason));
            toast.success("تم رفض الإيصال");
          }}
        />
      ))}

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <CardTitle className="text-base">الزيارات</CardTitle>
          {sub.status === "ACTIVE" && (
            <Button size="sm" variant="outline" onClick={() => setAddOpen(true)}>
              <CalendarPlus className="h-4 w-4" /> زيارة إضافية
            </Button>
          )}
        </CardHeader>
        <CardContent className="divide-y">
          {visits.length === 0 && <p className="text-sm text-muted-foreground">لا توجد زيارات</p>}
          {visits.map((v) => (
            <div key={v.id} className="space-y-2 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-sm">
                  <span className="font-medium">{formatCairoDate(v.scheduledFor)}</span>
                  {v.technicianName && <span className="text-muted-foreground"> · {v.technicianName}</span>}
                  <Badge variant="outline" className="ms-2">
                    {VISIT_STATUS_LABELS[v.status]}
                  </Badge>
                </div>
                {(v.status === "SCHEDULED" || v.status === "MISSED") && (
                  <div className="flex flex-wrap gap-2">
                    {v.status === "SCHEDULED" && (
                      <Button size="sm" variant="outline" disabled={busy} onClick={() => setEditVisit(v)}>
                        تعديل الميعاد
                      </Button>
                    )}
                    <Button size="sm" disabled={busy} onClick={() => setCompleteVisit(v)}>
                      <CheckCircle2 className="h-4 w-4" /> تمت + تقرير
                    </Button>
                    {v.status === "SCHEDULED" && (
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busy}
                        onClick={() => run(() => apiClient.missMaintenanceVisit(sub.id, v.id), "اتسجلت كزيارة لم تتم", "تعذر التحديث")}
                      >
                        لم تتم
                      </Button>
                    )}
                  </div>
                )}
              </div>
              {v.report && <p className="whitespace-pre-line text-sm text-muted-foreground">{v.report}</p>}
              {Array.isArray(v.photoUrls) && v.photoUrls.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {v.photoUrls.map((url) => (
                    <a key={url} href={url} target="_blank" rel="noopener noreferrer" className="block h-16 w-16 overflow-hidden rounded border">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={url} alt="" className="h-full w-full object-cover" />
                    </a>
                  ))}
                </div>
              )}
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">الفواتير</CardTitle>
        </CardHeader>
        <CardContent className="divide-y">
          {invoices.map((inv) => (
            <div key={inv.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
              <div>
                <p className="font-medium">
                  شهر {inv.periodIndex}{" "}
                  <span className="text-xs text-muted-foreground">
                    {formatContractDate(inv.periodStart)} – {formatContractDate(inv.periodEnd)}
                  </span>
                </p>
                {inv.creditApplied > 0 && (
                  <p className="text-xs text-muted-foreground">من المقدم: {formatCurrency(inv.creditApplied)}</p>
                )}
                {inv.receiptRejectedReason && inv.status === "UNPAID" && (
                  <p className="text-xs text-destructive">رُفض الإيصال: {inv.receiptRejectedReason}</p>
                )}
              </div>
              <div className="flex items-center gap-2">
                <span>{formatCurrency(inv.amountDue)}</span>
                <Badge variant="outline">{INVOICE_STATUS_LABELS[inv.status]}</Badge>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Cancel */}
      <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>إلغاء عقد الصيانة</DialogTitle>
            <DialogDescription>الفواتير غير المدفوعة هتتلغي والزيارات المجدولة هتتلغي. الاسترداد (لو فيه) بيتم خارج المنصة.</DialogDescription>
          </DialogHeader>
          <Label htmlFor="cancel-reason">السبب</Label>
          <Textarea id="cancel-reason" rows={3} value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} />
          <DialogFooter>
            <Button variant="outline" onClick={() => setCancelOpen(false)}>
              تراجع
            </Button>
            <Button
              variant="destructive"
              disabled={busy || cancelReason.trim().length < 3}
              onClick={async () => {
                if (await run(() => apiClient.setMaintenanceContractState(sub.id, "cancel", cancelReason.trim()), "تم إلغاء العقد", "تعذر الإلغاء")) {
                  setCancelOpen(false);
                }
              }}
            >
              تأكيد الإلغاء
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add / reschedule */}
      <ScheduleDialog
        key={editVisit?.id ?? (addOpen ? "new" : "closed")}
        open={addOpen || Boolean(editVisit)}
        visit={editVisit}
        busy={busy}
        onClose={() => {
          setAddOpen(false);
          setEditVisit(null);
        }}
        onSave={async (scheduledFor, technicianName) => {
          const ok = editVisit
            ? await run(
                () => apiClient.updateMaintenanceVisit(sub.id, editVisit.id, { scheduledFor, technicianName }),
                "تم تحديث الزيارة",
                "تعذر تحديث الزيارة",
              )
            : await run(
                () => apiClient.addMaintenanceVisit(sub.id, { scheduledFor, technicianName: technicianName || undefined }),
                "تمت إضافة الزيارة",
                "تعذر إضافة الزيارة",
              );
          if (ok) {
            setAddOpen(false);
            setEditVisit(null);
          }
        }}
      />

      {/* Complete with report */}
      <CompleteDialog
        key={completeVisit?.id ?? "none"}
        visit={completeVisit}
        busy={busy}
        onClose={() => setCompleteVisit(null)}
        onSave={async (dto) => {
          if (!completeVisit) return;
          if (await run(() => apiClient.completeMaintenanceVisit(sub.id, completeVisit.id, dto), "تم حفظ التقرير", "تعذر حفظ التقرير")) {
            setCompleteVisit(null);
          }
        }}
      />
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="font-medium">{value}</p>
    </div>
  );
}

function toLocalInput(iso?: string) {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function ScheduleDialog({
  open,
  visit,
  busy,
  onClose,
  onSave,
}: {
  open: boolean;
  visit: MaintenanceVisit | null;
  busy: boolean;
  onClose: () => void;
  onSave: (scheduledFor: string, technicianName: string) => Promise<void>;
}) {
  // Mounted fresh per open (see the `key` at the call site), so props seed state directly.
  const [when, setWhen] = useState(() => toLocalInput(visit?.scheduledFor));
  const [tech, setTech] = useState(() => visit?.technicianName ?? "");

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{visit ? "تعديل ميعاد الزيارة" : "زيارة إضافية"}</DialogTitle>
          <DialogDescription>اسم الفني بيظهر للعميل كفني من مونترا — متكتبش اسم مورد.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor="visit-when">الميعاد</Label>
            <Input id="visit-when" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="visit-tech">الفني (اختياري)</Label>
            <Input id="visit-tech" value={tech} onChange={(e) => setTech(e.target.value)} maxLength={120} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            تراجع
          </Button>
          <Button disabled={busy || !when} onClick={() => onSave(toIso(when), tech.trim())}>
            حفظ
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CompleteDialog({
  visit,
  busy,
  onClose,
  onSave,
}: {
  visit: MaintenanceVisit | null;
  busy: boolean;
  onClose: () => void;
  onSave: (dto: { report: string; photoUrls: string[]; technicianName?: string }) => Promise<void>;
}) {
  // Mounted fresh per visit (see the `key` at the call site).
  const [report, setReport] = useState("");
  const [tech, setTech] = useState(() => visit?.technicianName ?? "");
  const [photos, setPhotos] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const upload = async (file: File) => {
    setUploading(true);
    try {
      const result = await apiClient.uploadImage(file);
      setPhotos((prev) => [...prev, result.url]);
    } catch (err) {
      toast.error(errorMessage(err, "تعذر رفع الصورة"));
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  };

  return (
    <Dialog open={Boolean(visit)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>تقرير الزيارة</DialogTitle>
          <DialogDescription>التقرير والصور بيظهروا للعميل في صفحة عقود الصيانة.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor="visit-report">اللي اتعمل في الزيارة</Label>
            <Textarea id="visit-report" rows={5} value={report} onChange={(e) => setReport(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="visit-tech-done">الفني</Label>
            <Input id="visit-tech-done" value={tech} onChange={(e) => setTech(e.target.value)} maxLength={120} />
          </div>
          <div className="space-y-2">
            <input
              ref={fileInput}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void upload(f);
              }}
            />
            <Button type="button" variant="outline" size="sm" disabled={uploading || photos.length >= 10} onClick={() => fileInput.current?.click()}>
              {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />} إضافة صورة
            </Button>
            {photos.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {photos.map((url, i) => (
                  <div key={url} className="relative h-16 w-16 overflow-hidden rounded border">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={url} alt="" className="h-full w-full object-cover" />
                    <button
                      type="button"
                      aria-label="حذف"
                      className="absolute end-0 top-0 rounded-bl bg-background/80 p-0.5"
                      onClick={() => setPhotos((prev) => prev.filter((_, j) => j !== i))}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            تراجع
          </Button>
          <Button
            disabled={busy || uploading || report.trim().length < 5}
            onClick={() => onSave({ report: report.trim(), photoUrls: photos, technicianName: tech.trim() || undefined })}
          >
            حفظ التقرير
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
