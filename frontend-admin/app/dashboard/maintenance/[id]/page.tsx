"use client";

import { useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { isAxiosError } from "axios";
import { toast } from "react-hot-toast";
import {
  CalendarClock,
  CalendarPlus,
  CheckCircle2,
  FileText,
  ImagePlus,
  Loader2,
  Pause,
  Play,
  ScrollText,
  X,
  XCircle,
} from "lucide-react";
import { apiClient } from "@/lib/api/client";
import { useAsync } from "@/lib/use-async";
import { formatNumber } from "@/lib/format/format";
import {
  INVOICE_STATUS_LABELS,
  MaintenanceSubscription,
  MaintenanceVisit,
  SUBSCRIPTION_STATUS_META,
  VISIT_STATUS_LABELS,
  formatContractDate,
} from "@/lib/maintenance";
import { formatCairoDate } from "@/lib/service-requests";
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
import {
  ConfirmDialog,
  EmptyState,
  ErrorState,
  InfoList,
  InfoRow,
  LoadingState,
  Money,
  PageHeader,
  Section,
  StatusBadge,
} from "@/components/admin";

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
  const [busy, setBusy] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [editVisit, setEditVisit] = useState<MaintenanceVisit | null>(null);
  const [completeVisit, setCompleteVisit] = useState<MaintenanceVisit | null>(null);

  const {
    data: sub,
    error,
    loading,
    reload,
    setData: setSub,
  } = useAsync<MaintenanceSubscription>(() => apiClient.getMaintenanceContract(params.id), [params.id]);

  useEffect(() => {
    if (error) toast.error(errorMessage(error, "تعذّر تحميل العقد"));
  }, [error]);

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

  if (loading && !sub) {
    return (
      <div>
        <PageHeader title="تفاصيل عقد الصيانة" backHref="/dashboard/maintenance" backLabel="عقود الصيانة القديمة" />
        <LoadingState variant="detail" />
      </div>
    );
  }
  if (!sub) {
    return (
      <div>
        <PageHeader title="تفاصيل عقد الصيانة" backHref="/dashboard/maintenance" backLabel="عقود الصيانة القديمة" />
        <ErrorState error={error} onRetry={reload} />
      </div>
    );
  }

  const meta = SUBSCRIPTION_STATUS_META[sub.status];
  const running = sub.status === "ACTIVE" || sub.status === "PAUSED";
  const invoices = sub.invoices ?? [];
  const visits = sub.visits ?? [];
  const pendingReceipts = invoices.filter((i) => i.status === "RECEIPT_SUBMITTED");

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        className="mb-0 md:mb-0"
        title={<bdi dir="ltr">{sub.referenceCode}</bdi>}
        backHref="/dashboard/maintenance"
        backLabel="عقود الصيانة القديمة"
        meta={
          <>
            <StatusBadge status={sub.status} label={meta?.label} tone={meta?.tone} />
            {sub.autoRenew && <Badge variant="outline">العميل طلب التجديد</Badge>}
          </>
        }
        actions={
          running ? (
            <>
              {sub.status === "ACTIVE" ? (
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() =>
                    run(() => apiClient.setMaintenanceContractState(sub.id, "pause"), "تم إيقاف العقد مؤقتًا", "تعذّر الإيقاف")
                  }
                >
                  <Pause aria-hidden="true" /> إيقاف مؤقت
                </Button>
              ) : (
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() =>
                    run(() => apiClient.setMaintenanceContractState(sub.id, "resume"), "عاد العقد ساريًا", "تعذّر الاستئناف")
                  }
                >
                  <Play aria-hidden="true" /> استئناف
                </Button>
              )}
              <Button variant="destructive" disabled={busy} onClick={() => setCancelOpen(true)}>
                <XCircle aria-hidden="true" /> إلغاء العقد
              </Button>
            </>
          ) : null
        }
      />

      <Section title="بيانات العقد" icon={<ScrollText />}>
        <InfoList className="grid gap-x-8 sm:grid-cols-2 sm:divide-y-0">
          <InfoRow
            label="العميل"
            value={
              <span>
                {sub.contactName} — <bdi dir="ltr">{sub.contactPhone}</bdi>
              </span>
            }
          />
          <InfoRow
            label="العنوان"
            value={`${sub.governorate} — ${sub.city} — ${sub.street}${sub.landmark ? ` (${sub.landmark})` : ""}`}
          />
          <InfoRow
            label="المدة"
            value={`${formatContractDate(sub.startDate)} ← ${formatContractDate(sub.endDate)} (${formatNumber(sub.contractMonths)} شهر)`}
          />
          <InfoRow label="الزيارات" value={`${formatNumber(sub.visitsPerMonth)} في الشهر`} />
          <InfoRow label="القيمة الشهرية" value={<Money amount={sub.monthlyPrice} />} />
          <InfoRow label="إجمالي العقد" value={<Money amount={sub.contractTotal} />} />
          <InfoRow label="مدفوع مقدمًا" value={<Money amount={sub.upfrontPaid} />} />
          {sub.serviceRequest && (
            <InfoRow
              label="طلب الخدمة"
              value={
                <Link
                  href={`/dashboard/service-requests/${sub.serviceRequest.id}`}
                  className="rounded-sm text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <bdi dir="ltr">{sub.serviceRequest.referenceCode}</bdi>
                </Link>
              }
            />
          )}
          {sub.cancelReason && <InfoRow label="سبب الإلغاء" value={sub.cancelReason} />}
        </InfoList>
      </Section>

      {pendingReceipts.map((inv) => (
        <ReceiptReview
          key={inv.id}
          title={`إيصال فاتورة شهر ${formatNumber(inv.periodIndex)}`}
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

      <Section
        title="الزيارات"
        icon={<CalendarClock />}
        actions={
          sub.status === "ACTIVE" ? (
            <Button size="sm" variant="outline" onClick={() => setAddOpen(true)}>
              <CalendarPlus aria-hidden="true" /> زيارة إضافية
            </Button>
          ) : null
        }
        contentClassName="divide-y divide-border py-1 sm:py-1"
      >
        {visits.length === 0 && <EmptyState compact icon={<CalendarClock />} title="لا توجد زيارات" />}
          {visits.map((v) => (
            <div key={v.id} className="space-y-2 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-sm">
                  <span className="font-medium">{formatCairoDate(v.scheduledFor)}</span>
                  {v.technicianName && <span className="text-muted-foreground"> · {v.technicianName}</span>}
                  <StatusBadge status={v.status} label={VISIT_STATUS_LABELS[v.status]} className="ms-2" />
                </div>
                {(v.status === "SCHEDULED" || v.status === "MISSED") && (
                  <div className="flex flex-wrap gap-2">
                    {v.status === "SCHEDULED" && (
                      <Button size="sm" variant="outline" disabled={busy} onClick={() => setEditVisit(v)}>
                        تعديل الميعاد
                      </Button>
                    )}
                    <Button size="sm" disabled={busy} onClick={() => setCompleteVisit(v)}>
                      <CheckCircle2 aria-hidden="true" /> تمت + تقرير
                    </Button>
                    {v.status === "SCHEDULED" && (
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busy}
                        onClick={() => run(() => apiClient.missMaintenanceVisit(sub.id, v.id), "سُجّلت كزيارة لم تتم", "تعذّر التحديث")}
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
                    <a key={url} href={url} target="_blank" rel="noopener noreferrer" className="block h-16 w-16 overflow-hidden rounded border border-border">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={url} alt="" className="h-full w-full object-cover" />
                    </a>
                  ))}
                </div>
              )}
            </div>
          ))}
      </Section>

      <Section title="الفواتير" icon={<FileText />} contentClassName="divide-y divide-border py-1 sm:py-1">
          {invoices.length === 0 && <EmptyState compact icon={<FileText />} title="لا توجد فواتير" />}
          {invoices.map((inv) => (
            <div key={inv.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
              <div>
                <p className="font-medium">
                  شهر {formatNumber(inv.periodIndex)}{" "}
                  <span className="text-xs text-muted-foreground">
                    {formatContractDate(inv.periodStart)} – {formatContractDate(inv.periodEnd)}
                  </span>
                </p>
                {inv.creditApplied > 0 && (
                  <p className="text-xs text-muted-foreground">
                    من المقدم: <Money amount={inv.creditApplied} />
                  </p>
                )}
                {inv.receiptRejectedReason && inv.status === "UNPAID" && (
                  <p className="text-xs text-destructive">رُفض الإيصال: {inv.receiptRejectedReason}</p>
                )}
              </div>
              <div className="flex items-center gap-2">
                <Money amount={inv.amountDue} />
                <StatusBadge status={inv.status} label={INVOICE_STATUS_LABELS[inv.status]} />
              </div>
            </div>
          ))}
      </Section>

      {/* Cancel */}
      <ConfirmDialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        title="إلغاء عقد الصيانة؟"
        description="ستُلغى الفواتير غير المدفوعة والزيارات المجدولة. يتم الاسترداد (إن وُجد) خارج المنصة."
        confirmLabel="تأكيد الإلغاء"
        cancelLabel="تراجع"
        tone="destructive"
        reasonRequired
        reasonMinLength={3}
        onConfirm={async (reason) => {
          const ok = await run(
            () => apiClient.setMaintenanceContractState(sub.id, "cancel", (reason ?? "").trim()),
            "تم إلغاء العقد",
            "تعذّر الإلغاء",
          );
          if (!ok) throw new Error("تعذّر الإلغاء");
        }}
      />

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
                "تعذّر تحديث الزيارة",
              )
            : await run(
                () => apiClient.addMaintenanceVisit(sub.id, { scheduledFor, technicianName: technicianName || undefined }),
                "تمت إضافة الزيارة",
                "تعذّر إضافة الزيارة",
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
          if (await run(() => apiClient.completeMaintenanceVisit(sub.id, completeVisit.id, dto), "تم حفظ التقرير", "تعذّر حفظ التقرير")) {
            setCompleteVisit(null);
          }
        }}
      />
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
          <DialogDescription>يظهر اسم الفني للعميل كفني من مونترا — لا تكتب اسم مورد.</DialogDescription>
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
      toast.error(errorMessage(err, "تعذّر رفع الصورة"));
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
          <DialogDescription>يظهر التقرير والصور للعميل في صفحة عقود الصيانة.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor="visit-report">ما تم في الزيارة</Label>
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
              {uploading ? <Loader2 className="animate-spin" aria-hidden="true" /> : <ImagePlus aria-hidden="true" />} إضافة صورة
            </Button>
            {photos.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {photos.map((url, i) => (
                  <div key={url} className="relative h-16 w-16 overflow-hidden rounded border border-border">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={url} alt="" className="h-full w-full object-cover" />
                    <Button
                      type="button"
                      variant="secondary"
                      size="icon-sm"
                      aria-label={`حذف الصورة ${i + 1}`}
                      className="absolute end-0.5 top-0.5 size-6 rounded-full shadow-sm"
                      onClick={() => setPhotos((prev) => prev.filter((_, j) => j !== i))}
                    >
                      <X className="size-3" aria-hidden="true" />
                    </Button>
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
