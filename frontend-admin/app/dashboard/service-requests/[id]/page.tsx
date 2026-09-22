"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { isAxiosError } from "axios";
import { toast } from "react-hot-toast";
import { ArrowRight, CheckCircle2, Clock3, FileText, Loader2 } from "lucide-react";
import { apiClient } from "@/lib/api/client";
import {
  ADMIN_CANCELLABLE_STATUSES,
  SERVICE_STATUS_META,
  SERVICE_TYPE_LABELS,
  ServiceRequest,
  formatCairoDate,
  serviceStatusBadgeClass,
} from "@/lib/service-requests";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { RequestSummary } from "@/components/service-requests/RequestSummary";
import { ReceiptReview } from "@/components/service-requests/ReceiptReview";
import { ScheduleForm } from "@/components/service-requests/ScheduleForm";
import { ReportForm } from "@/components/service-requests/ReportForm";
import { QuoteBuilder } from "@/components/service-requests/QuoteBuilder";
import { CancelDialog } from "@/components/service-requests/CancelDialog";
import { formatCurrency } from "@/lib/utils";

function errorMessage(err: unknown, fallback: string): string {
  if (isAxiosError(err)) {
    const msg = (err.response?.data as { message?: string } | undefined)?.message;
    if (msg) return msg;
  }
  return fallback;
}

export default function ServiceRequestDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [request, setRequest] = useState<ServiceRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [completing, setCompleting] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await apiClient.getServiceRequest(params.id);
      setRequest(data);
    } catch (err) {
      toast.error(errorMessage(err, "تعذر تحميل الطلب"));
      router.push("/dashboard/service-requests");
    } finally {
      setLoading(false);
    }
  }, [params.id, router]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleComplete = async () => {
    if (!request) return;
    setCompleting(true);
    try {
      await apiClient.completeServiceRequest(request.id);
      toast.success("تم تنفيذ الطلب");
      await load();
    } catch (err) {
      toast.error(errorMessage(err, "تعذر إتمام الطلب"));
    } finally {
      setCompleting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }
  if (!request) return null;

  const status = request.status;
  const statusMeta = SERVICE_STATUS_META[status];
  const canCancel = ADMIN_CANCELLABLE_STATUSES.includes(status);

  // Every branch here mirrors ALLOWED_FROM in
  // backend/src/service-requests/service-request.state.ts — the panel only
  // ever offers an action the backend will actually accept for this status.
  const showReceiptReview = status === "RECEIPT_SUBMITTED";
  const showSchedule = status === "PAID" || status === "SCHEDULED";
  const showReport = status === "SCHEDULED" || status === "INSPECTED";
  const showQuoteBuilder = status === "INSPECTED" || status === "QUOTED";
  const showDepositReceipt = status === "ACCEPTED" && request.depositStatus === "RECEIPT_SUBMITTED";
  const showDepositWaiting = status === "ACCEPTED" && request.depositStatus !== "RECEIPT_SUBMITTED";
  const showComplete = status === "IN_PROGRESS";

  // Once a status moves past the point where the report/quote is editable,
  // show what was recorded instead of nothing.
  const showReportRecap = Boolean(request.reportFindings) && !showReport;
  const showQuoteRecap = Boolean(request.quote) && !showQuoteBuilder;

  const hasActivePanel =
    showReceiptReview ||
    showSchedule ||
    showReport ||
    showQuoteBuilder ||
    showDepositReceipt ||
    showDepositWaiting ||
    showComplete;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link
            href="/dashboard/service-requests"
            className="mb-2 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
          >
            <ArrowRight className="h-4 w-4 rotate-180" /> رجوع لطلبات الخدمة
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold">{request.referenceCode}</h1>
            <Badge className={serviceStatusBadgeClass(statusMeta.tone)}>{statusMeta.label}</Badge>
          </div>
          <p className="mt-1 text-muted-foreground">{SERVICE_TYPE_LABELS[request.type]}</p>
        </div>
        {canCancel && <CancelDialog requestId={request.id} onCancelled={load} />}
      </div>

      {/* App is RTL end-to-end (html dir="rtl"): the action panel is placed
          first in source order so it lands on the right, and the summary
          second so it lands on the left — matching the spec's "left column
          is the summary, right column is the action panel". */}
      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div className="space-y-4">
          {showReceiptReview && (
            <ReceiptReview
              title="مراجعة إيصال رسوم المعاينة"
              amount={request.inspectionFee}
              receiptUrl={request.receiptUrl}
              reference={request.receiptReference}
              onConfirm={async () => {
                await apiClient.confirmServicePayment(request.id);
                await load();
              }}
              onReject={async (reason) => {
                await apiClient.rejectServiceReceipt(request.id, reason);
                await load();
              }}
            />
          )}

          {showSchedule && <ScheduleForm request={request} onSaved={load} />}

          {showReport && <ReportForm request={request} onSaved={load} />}

          {showQuoteBuilder && <QuoteBuilder request={request} onSaved={load} />}

          {showDepositReceipt && (
            <ReceiptReview
              title="مراجعة إيصال المقدم"
              amount={request.depositAmount ?? 0}
              receiptUrl={request.depositReceiptUrl}
              reference={request.depositReference}
              confirmLabel="تأكيد استلام المقدم"
              onConfirm={async () => {
                await apiClient.confirmServiceDeposit(request.id);
                await load();
              }}
              onReject={async (reason) => {
                await apiClient.rejectServiceDeposit(request.id, reason);
                await load();
              }}
            />
          )}

          {showDepositWaiting && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">المقدم</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                <p className="text-2xl font-bold">{formatCurrency(request.depositAmount ?? 0)}</p>
                <p className="text-sm text-muted-foreground">في انتظار إيصال المقدم</p>
              </CardContent>
            </Card>
          )}

          {showComplete && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">تنفيذ الطلب</CardTitle>
              </CardHeader>
              <CardContent>
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button disabled={completing}>
                      {completing ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-4 w-4" />
                      )}
                      تم التنفيذ
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>تأكيد إتمام الطلب</AlertDialogTitle>
                      <AlertDialogDescription>
                        سيتم وضع علامة أن الطلب اتنفذ بالكامل. الإجراء ده مفيش رجوع فيه.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>تراجع</AlertDialogCancel>
                      <AlertDialogAction onClick={handleComplete}>تأكيد</AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </CardContent>
            </Card>
          )}

          {!hasActivePanel && (
            <Card>
              <CardContent className="flex flex-col items-center gap-2 py-10 text-center text-muted-foreground">
                <Clock3 className="h-8 w-8" />
                <p>لا يوجد إجراء متاح حاليًا لهذا الطلب</p>
              </CardContent>
            </Card>
          )}

          {showReportRecap && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">تقرير المعاينة</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="whitespace-pre-line text-sm">{request.reportFindings}</p>
                {request.inspectedAt && (
                  <p className="text-xs text-muted-foreground">{formatCairoDate(request.inspectedAt)}</p>
                )}
                {request.reportAttachmentUrls && request.reportAttachmentUrls.length > 0 && (
                  <div className="grid grid-cols-3 gap-2">
                    {request.reportAttachmentUrls.map((url, i) => (
                      <a key={i} href={url} target="_blank" rel="noopener noreferrer">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={url}
                          alt={`مرفق ${i + 1}`}
                          className="aspect-square w-full rounded-md border object-cover"
                        />
                      </a>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {showQuoteRecap && request.quote && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <FileText className="h-4 w-4" /> عرض السعر
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="overflow-x-auto rounded-md border">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/50 text-xs text-muted-foreground">
                      <tr>
                        <th className="px-3 py-2 text-start">البند</th>
                        <th className="px-3 py-2 text-end">الكمية</th>
                        <th className="px-3 py-2 text-end">السعر</th>
                        <th className="px-3 py-2 text-end">الإجمالي</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {request.quote.lines.map((line, i) => (
                        <tr key={i}>
                          <td className="px-3 py-2">{line.description}</td>
                          <td className="px-3 py-2 text-end tabular-nums">{line.quantity}</td>
                          <td className="px-3 py-2 text-end tabular-nums">{formatCurrency(line.unitPrice)}</td>
                          <td className="px-3 py-2 text-end tabular-nums">
                            {formatCurrency(Number(line.lineTotal))}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="space-y-1 text-sm">
                  <div className="flex justify-between text-muted-foreground">
                    <span>الإجمالي</span>
                    <span className="tabular-nums">{formatCurrency(request.quote.subtotal)}</span>
                  </div>
                  <div className="flex justify-between text-green-700">
                    <span>خصم المعاينة</span>
                    <span className="tabular-nums">−{formatCurrency(request.quote.inspectionCredit)}</span>
                  </div>
                  <div className="flex justify-between border-t pt-1 text-base font-semibold">
                    <span>الصافي</span>
                    <span className="tabular-nums">{formatCurrency(request.quote.total)}</span>
                  </div>
                  <div className="flex justify-between text-muted-foreground">
                    <span>المقدم ({Math.round(request.quote.depositPercent)}%)</span>
                    <span className="tabular-nums">{formatCurrency(request.quote.depositAmount)}</span>
                  </div>
                </div>
                {request.quote.notes && (
                  <p className="whitespace-pre-line rounded-md bg-muted/30 p-3 text-sm">{request.quote.notes}</p>
                )}
                {request.quote.acceptedAt && (
                  <Badge className="bg-green-600 text-white hover:bg-green-700">
                    تمت الموافقة {formatCairoDate(request.quote.acceptedAt)}
                  </Badge>
                )}
                {request.quote.declinedAt && (
                  <div className="space-y-1">
                    <Badge variant="destructive">مرفوض {formatCairoDate(request.quote.declinedAt)}</Badge>
                    {request.quote.declineReason && (
                      <p className="text-sm text-muted-foreground">السبب: {request.quote.declineReason}</p>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>

        <RequestSummary request={request} />
      </div>
    </div>
  );
}
