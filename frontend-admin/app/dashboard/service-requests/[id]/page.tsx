"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { isAxiosError } from "axios";
import { toast } from "react-hot-toast";
import { CheckCircle2, ClipboardList, Clock3, FileText, Loader2, Wallet } from "lucide-react";
import { apiClient } from "@/lib/api/client";
import { useAsync } from "@/lib/use-async";
import { formatNumber } from "@/lib/format/format";
import {
  ADMIN_CANCELLABLE_STATUSES,
  SERVICE_STATUS_META,
  SERVICE_TYPE_LABELS,
  ServiceRequest,
  formatCairoDate,
} from "@/lib/service-requests";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  Money,
  PageHeader,
  ResponsiveTable,
  Section,
  StatusBadge,
  useConfirm,
} from "@/components/admin";
import { RequestSummary } from "@/components/service-requests/RequestSummary";
import { ReceiptReview } from "@/components/service-requests/ReceiptReview";
import { ScheduleForm } from "@/components/service-requests/ScheduleForm";
import { ReportForm } from "@/components/service-requests/ReportForm";
import { QuoteBuilder } from "@/components/service-requests/QuoteBuilder";
import { CancelDialog } from "@/components/service-requests/CancelDialog";

function errorMessage(err: unknown, fallback: string): string {
  if (isAxiosError(err)) {
    const msg = (err.response?.data as { message?: string } | undefined)?.message;
    if (msg) return msg;
  }
  return fallback;
}

export default function ServiceRequestDetailPage() {
  const params = useParams<{ id: string }>();
  const [completing, setCompleting] = useState(false);
  const { confirm, confirmDialog } = useConfirm();

  const {
    data: request,
    error,
    loading,
    reload,
  } = useAsync<ServiceRequest>(() => apiClient.getServiceRequest(params.id), [params.id]);
  const load = async () => {
    await reload();
  };

  useEffect(() => {
    if (error) toast.error(errorMessage(error, "تعذّر تحميل الطلب"));
  }, [error]);

  const handleComplete = async () => {
    if (!request) return;
    const { confirmed } = await confirm({
      title: "تأكيد إتمام الطلب",
      description: "سيتم تسجيل أن الطلب نُفّذ بالكامل. لا يمكن التراجع عن هذا الإجراء.",
      confirmLabel: "تأكيد",
      cancelLabel: "تراجع",
    });
    if (!confirmed) return;
    setCompleting(true);
    try {
      await apiClient.completeServiceRequest(request.id);
      toast.success("تم تنفيذ الطلب");
      await load();
    } catch (err) {
      toast.error(errorMessage(err, "تعذّر إتمام الطلب"));
    } finally {
      setCompleting(false);
    }
  };

  if (loading && !request) {
    return (
      <div>
        <PageHeader title="تفاصيل طلب الخدمة" backHref="/dashboard/service-requests" backLabel="حجوزات المعاينة السابقة" />
        <LoadingState variant="detail" />
      </div>
    );
  }
  if (!request) {
    return (
      <div>
        <PageHeader title="تفاصيل طلب الخدمة" backHref="/dashboard/service-requests" backLabel="حجوزات المعاينة السابقة" />
        <ErrorState error={error} onRetry={reload} />
      </div>
    );
  }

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
    <div className="flex flex-col gap-6">
      <PageHeader
        className="mb-0 md:mb-0"
        title={<bdi dir="ltr">{request.referenceCode}</bdi>}
        description={SERVICE_TYPE_LABELS[request.type]}
        backHref="/dashboard/service-requests"
        backLabel="حجوزات المعاينة السابقة"
        meta={<StatusBadge status={status} label={statusMeta?.label} tone={statusMeta?.tone} />}
        actions={canCancel ? <CancelDialog requestId={request.id} onCancelled={load} /> : null}
      />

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
            <Section title="المقدم" icon={<Wallet />}>
              <div className="flex flex-col gap-2">
                <p className="text-2xl font-bold">
                  <Money amount={request.depositAmount ?? 0} />
                </p>
                <p className="text-sm text-muted-foreground">في انتظار إيصال المقدم</p>
              </div>
            </Section>
          )}

          {showComplete && (
            <Section title="تنفيذ الطلب" icon={<CheckCircle2 />}>
              <Button variant="electric" disabled={completing} onClick={() => void handleComplete()}>
                {completing ? (
                  <Loader2 className="animate-spin" aria-hidden="true" />
                ) : (
                  <CheckCircle2 aria-hidden="true" />
                )}
                تم التنفيذ
              </Button>
            </Section>
          )}

          {!hasActivePanel && (
            <EmptyState compact icon={<Clock3 />} title="لا يوجد إجراء متاح حاليًا لهذا الطلب" />
          )}

          {showReportRecap && (
            <Section title="تقرير المعاينة" icon={<ClipboardList />}>
              <div className="flex flex-col gap-3">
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
                          className="aspect-square w-full rounded-md border border-border object-cover"
                        />
                      </a>
                    ))}
                  </div>
                )}
              </div>
            </Section>
          )}

          {showQuoteRecap && request.quote && (
            <Section title="عرض السعر" icon={<FileText />}>
              <div className="flex flex-col gap-3">
                <ResponsiveTable
                  data={request.quote.lines.map((line, i) => ({ ...line, key: String(i) }))}
                  getRowKey={(line) => line.key}
                  columns={[
                    { key: "description", header: "البند", cell: (line) => line.description, mobile: "title" },
                    {
                      key: "quantity",
                      header: "الكمية",
                      cell: (line) => <span className="numeric">{formatNumber(line.quantity)}</span>,
                      className: "text-end",
                    },
                    {
                      key: "unitPrice",
                      header: "السعر",
                      cell: (line) => <Money amount={line.unitPrice} />,
                      className: "text-end",
                    },
                    {
                      key: "lineTotal",
                      header: "الإجمالي",
                      cell: (line) => <Money amount={Number(line.lineTotal)} />,
                      className: "text-end",
                    },
                  ]}
                />
                <div className="flex flex-col gap-1 text-sm">
                  <div className="flex justify-between text-muted-foreground">
                    <span>الإجمالي</span>
                    <Money amount={request.quote.subtotal} />
                  </div>
                  <div className="flex justify-between text-success">
                    <span>خصم المعاينة</span>
                    <span>
                      −<Money amount={request.quote.inspectionCredit} />
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-border pt-1 text-base font-semibold">
                    <span>الصافي</span>
                    <Money amount={request.quote.total} />
                  </div>
                  <div className="flex justify-between text-muted-foreground">
                    <span>المقدم ({formatNumber(Math.round(request.quote.depositPercent))}%)</span>
                    <Money amount={request.quote.depositAmount} />
                  </div>
                </div>
                {request.quote.notes && (
                  <p className="whitespace-pre-line rounded-md bg-muted p-3 text-sm">{request.quote.notes}</p>
                )}
                {request.quote.acceptedAt && (
                  <Badge variant="success" className="w-fit">
                    تمت الموافقة {formatCairoDate(request.quote.acceptedAt)}
                  </Badge>
                )}
                {request.quote.declinedAt && (
                  <div className="flex flex-col gap-1">
                    <Badge variant="danger" className="w-fit">
                      مرفوض {formatCairoDate(request.quote.declinedAt)}
                    </Badge>
                    {request.quote.declineReason && (
                      <p className="text-sm text-muted-foreground">السبب: {request.quote.declineReason}</p>
                    )}
                  </div>
                )}
              </div>
            </Section>
          )}
        </div>

        <RequestSummary request={request} />
      </div>

      {confirmDialog}
    </div>
  );
}
