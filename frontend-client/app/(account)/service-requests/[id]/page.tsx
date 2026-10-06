"use client";

import { Suspense, useEffect, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { apiClient } from "@/lib/api/client";
import type { ServiceRequest } from "@/lib/services/types";
import { STATUS_META, SERVICE_TYPE_META, formatCairoDate } from "@/lib/services/labels";
import { StatusBadge } from "@/components/ui/status-badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/ui/page-header";
import { ErrorState } from "@/components/ui/error-state";
import { PageContainer } from "@/components/layout/PageContainer";
import { RequestTimeline } from "@/components/services/request/RequestTimeline";
import { ReceiptUploadCard } from "@/components/services/request/ReceiptUploadCard";
import { VisitCard } from "@/components/services/request/VisitCard";
import { ReportCard } from "@/components/services/request/ReportCard";
import { QuoteCard } from "@/components/services/request/QuoteCard";
import { DepositCard } from "@/components/services/request/DepositCard";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { useI18n } from "@/lib/i18n";
import type { CabinPaymentDetails } from "@/lib/cabin/types";
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Clock3,
  Info,
  PhoneCall,
} from "lucide-react";

const BUILDING_TYPE_LABEL: Record<string, { ar: string; en: string }> = {
  RESIDENTIAL: { ar: "سكني", en: "Residential" },
  COMMERCIAL: { ar: "تجاري", en: "Commercial" },
  MEDICAL: { ar: "طبي", en: "Medical" },
  HOTEL: { ar: "فندقي", en: "Hotel" },
  OTHER: { ar: "أخرى", en: "Other" },
};

const SLOT_LABEL: Record<string, { ar: string; en: string }> = {
  MORNING: { ar: "صباحاً", en: "Morning" },
  AFTERNOON: { ar: "بعد الظهر", en: "Afternoon" },
  EVENING: { ar: "مساءً", en: "Evening" },
};

const CANCELLABLE_STATUSES = ["PENDING_PAYMENT", "RECEIPT_SUBMITTED"];

function InfoRow({ label, value, dir }: { label: string; value?: string | null; dir?: "ltr" | "rtl" }) {
  if (!value) return null;
  return (
    <div className="flex flex-col gap-0.5 py-1">
      <dt className="text-caption text-muted-foreground">{label}</dt>
      <dd className="text-small font-medium text-foreground">
        {/* Isolate LTR runs (phones) inline so they keep the row's alignment. */}
        <span dir={dir}>{value}</span>
      </dd>
    </div>
  );
}

function ServiceRequestDetailContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { locale } = useI18n();
  const ar = locale === "ar";
  const { ready: authReady } = useRequireAuth();

  const [request, setRequest] = useState<ServiceRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [paymentDetails, setPaymentDetails] = useState<CabinPaymentDetails | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const isNew = searchParams.get("new") === "1";

  const loadRequest = async () => {
    try {
      const data = await apiClient.getServiceRequest(params.id);
      setRequest(data);
    } catch {
      router.push("/service-requests");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!authReady) return;
    loadRequest();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, params.id]);

  useEffect(() => {
    if (!authReady) return;
    let active = true;
    apiClient
      .getServicePaymentDetails()
      .then((d) => active && setPaymentDetails(d))
      .catch(() => active && setPaymentDetails(null));
    return () => {
      active = false;
    };
  }, [authReady]);

  const extractMessage = (err: unknown) =>
    (err as { response?: { data?: { message?: string } } })?.response?.data?.message;

  const handleCancel = async () => {
    if (!request) return;
    const ok = window.confirm(
      ar ? "هتلغي طلب الخدمة ده؟ الخطوة دي مالهاش رجوع." : "Cancel this service request? This cannot be undone.",
    );
    if (!ok) return;
    setCancelling(true);
    try {
      await apiClient.cancelServiceRequest(request.id);
      toast.success(ar ? "تم إلغاء الطلب" : "Request cancelled");
      await loadRequest();
    } catch (err: unknown) {
      toast.error(extractMessage(err) || (ar ? "تعذّر إلغاء الطلب" : "Could not cancel the request"));
    } finally {
      setCancelling(false);
    }
  };

  if (!authReady || loading) {
    return (
      <PageContainer>
        <div className="space-y-6" aria-busy="true">
          <div className="space-y-4 border-b border-border pb-6">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-9 w-64" />
            <Skeleton className="h-4 w-40" />
          </div>
          <Skeleton className="h-28 rounded-md" />
          <Skeleton className="h-72 rounded-md" />
          <Skeleton className="h-40 rounded-md" />
        </div>
      </PageContainer>
    );
  }

  // loadRequest() redirects to the list on failure, so this is only a
  // fallback for the moment before that navigation lands.
  if (!request) {
    return (
      <PageContainer>
        <ErrorState
          title={ar ? "تعذّر تحميل طلب الخدمة" : "We couldn't load this service request"}
          description={ar ? "حدث خطأ غير متوقع. حاول مرة أخرى." : "Something went wrong. Please try again."}
          onRetry={loadRequest}
        />
      </PageContainer>
    );
  }

  const typeMeta = SERVICE_TYPE_META[request.type];
  const statusMeta = STATUS_META[request.status];
  const canCancel = CANCELLABLE_STATUSES.includes(request.status);
  const hasReport = Boolean(request.reportFindings || request.reportAttachmentUrls?.length);
  const buildingTypeLabel = BUILDING_TYPE_LABEL[request.buildingType];
  const slotLabel = request.preferredSlot ? SLOT_LABEL[request.preferredSlot] : null;

  return (
    <PageContainer>
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: "easeOut" }}
      >
        <PageHeader
          size="detail"
          breadcrumb={
            <Link
              href="/service-requests"
              className="-ms-1 inline-flex min-h-11 items-center gap-1.5 rounded px-1 text-small text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ArrowRight className="size-4 ltr:rotate-180" />
              {ar ? "العودة لطلبات الخدمة" : "Back to service requests"}
            </Link>
          }
          title={<span className="tabular-nums">#{request.referenceCode}</span>}
          description={ar ? typeMeta.ar : typeMeta.en}
          actions={
            <>
              <StatusBadge status={request.status} label={ar ? statusMeta.ar : statusMeta.en} />
              {canCancel && (
                <Button variant="outline" size="lg" disabled={cancelling} onClick={handleCancel}>
                  {ar ? "إلغاء الطلب" : "Cancel request"}
                </Button>
              )}
            </>
          }
        />

        <div className="space-y-6">
          {isNew && (
            <Alert variant="success">
              <CheckCircle2 className="size-4" />
              <AlertDescription>
                {ar
                  ? `تم استلام طلبك رقم ${request.referenceCode}`
                  : `Your request #${request.referenceCode} has been received`}
              </AlertDescription>
            </Alert>
          )}

          <RequestTimeline status={request.status} />

          {/* Status-dependent action card */}
          {request.status === "PENDING_PAYMENT" && (
            <ReceiptUploadCard
              title={ar ? "دفع رسوم المعاينة" : "Pay the inspection fee"}
              amount={request.inspectionFee}
              details={paymentDetails}
              rejectedReason={request.receiptRejectedReason}
              onSubmit={async (receiptUrl, reference) => {
                await apiClient.submitServiceReceipt(request.id, { receiptUrl, reference });
                toast.success(ar ? "تم إرسال الإيصال" : "Receipt submitted");
                await loadRequest();
              }}
            />
          )}

          {request.status === "RECEIPT_SUBMITTED" && (
            <Alert variant="info">
              <Clock3 className="size-4" />
              <AlertDescription>
                <p className="font-medium">{ar ? "بنراجع الإيصال" : "We're reviewing your receipt"}</p>
                <p className="mt-1">
                  {ar
                    ? "هنأكّدلك فور التحقق من وصول المبلغ."
                    : "We'll confirm once we've verified the transfer."}
                </p>
              </AlertDescription>
            </Alert>
          )}

          {request.status === "PAID" && (
            <Alert variant="info">
              <PhoneCall className="size-4" />
              <AlertDescription>{ar ? "هنتصل بيك لتحديد الميعاد" : "We'll call you to schedule the visit"}</AlertDescription>
            </Alert>
          )}

          {request.status === "SCHEDULED" && <VisitCard request={request} />}

          {hasReport && <ReportCard request={request} />}

          {request.status === "QUOTED" && request.quote && (
            <QuoteCard
              quote={request.quote}
              interactive
              onAccept={async () => {
                await apiClient.acceptServiceQuote(request.id);
                toast.success(ar ? "تمت الموافقة على العرض" : "Quote accepted");
                await loadRequest();
              }}
              onDecline={async (reason) => {
                await apiClient.declineServiceQuote(request.id, reason);
                toast.success(ar ? "تم رفض العرض" : "Quote declined");
                await loadRequest();
              }}
            />
          )}

          {request.status === "ACCEPTED" && (
            <DepositCard request={request} paymentDetails={paymentDetails} onDone={loadRequest} />
          )}

          {(request.status === "IN_PROGRESS" || request.status === "COMPLETED") && (
            <>
              <Alert variant={request.status === "COMPLETED" ? "success" : "info"}>
                <AlertDescription>
                  {request.status === "COMPLETED"
                    ? ar
                      ? "تم تنفيذ الطلب بنجاح"
                      : "The job has been completed"
                    : ar
                      ? "جاري تنفيذ الطلب"
                      : "Work is in progress"}
                </AlertDescription>
              </Alert>
              {request.quote && <QuoteCard quote={request.quote} />}
            </>
          )}

          {/* Request details — always visible, collapsed by default */}
          <Card className="overflow-hidden">
            <details className="group">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-2 px-5 py-4 text-body font-semibold text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring md:px-6">
                <span className="flex items-center gap-2">
                  <Info className="size-4 text-muted-foreground" />
                  {ar ? "بيانات الطلب" : "Request details"}
                </span>
                <ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180" />
              </summary>
              <div className="space-y-6 border-t border-border px-5 py-5 md:px-6">
                <div>
                  <h3 className="mb-1 text-caption font-semibold uppercase tracking-wide text-muted-foreground">
                    {ar ? "الأسانسير" : "Elevator"}
                  </h3>
                  <dl className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
                    <InfoRow
                      label={ar ? "نوع المبنى" : "Building type"}
                      value={buildingTypeLabel ? (ar ? buildingTypeLabel.ar : buildingTypeLabel.en) : request.buildingType}
                    />
                    <InfoRow label={ar ? "عدد الطوابق" : "Floors"} value={String(request.floors)} />
                    {request.stops != null && (
                      <InfoRow label={ar ? "عدد المحطات" : "Stops"} value={String(request.stops)} />
                    )}
                    {request.capacityKg != null && (
                      <InfoRow
                        label={ar ? "الحمولة" : "Capacity"}
                        value={ar ? `${request.capacityKg} كجم` : `${request.capacityKg} kg`}
                      />
                    )}
                    {request.doorType && <InfoRow label={ar ? "نوع الباب" : "Door type"} value={request.doorType} />}
                    {request.existingBrand && (
                      <InfoRow label={ar ? "الماركة الحالية" : "Existing brand"} value={request.existingBrand} />
                    )}
                  </dl>
                  {request.problemDescription && (
                    <p className="mt-3 whitespace-pre-line text-small text-muted-foreground">
                      {request.problemDescription}
                    </p>
                  )}
                </div>

                <div>
                  <h3 className="mb-1 text-caption font-semibold uppercase tracking-wide text-muted-foreground">
                    {ar ? "العنوان" : "Address"}
                  </h3>
                  <p className="text-small font-medium text-foreground">
                    {request.street}
                    {request.landmark ? `، ${request.landmark}` : ""}
                  </p>
                  <p className="text-small text-muted-foreground">
                    {request.city}، {request.governorate}
                  </p>
                  {request.mapUrl && (
                    <a
                      href={request.mapUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-11 items-center text-small text-primary underline underline-offset-2"
                    >
                      {ar ? "عرض على الخريطة" : "View on map"}
                    </a>
                  )}
                </div>

                <div>
                  <h3 className="mb-1 text-caption font-semibold uppercase tracking-wide text-muted-foreground">
                    {ar ? "بيانات التواصل" : "Contact"}
                  </h3>
                  <dl className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
                    <InfoRow label={ar ? "الاسم" : "Name"} value={request.contactName} />
                    <InfoRow label={ar ? "الهاتف" : "Phone"} value={request.contactPhone} dir="ltr" />
                    {request.altPhone && (
                      <InfoRow label={ar ? "هاتف بديل" : "Alt phone"} value={request.altPhone} dir="ltr" />
                    )}
                    {request.whatsapp && (
                      <InfoRow label={ar ? "واتساب" : "WhatsApp"} value={request.whatsapp} dir="ltr" />
                    )}
                    {request.preferredDate && (
                      <InfoRow
                        label={ar ? "الموعد المفضل" : "Preferred date"}
                        value={
                          formatCairoDate(request.preferredDate, ar ? "ar" : "en", { timeStyle: undefined }) +
                          (slotLabel ? ` — ${ar ? slotLabel.ar : slotLabel.en}` : "")
                        }
                      />
                    )}
                  </dl>
                </div>
              </div>
            </details>
          </Card>
        </div>
      </motion.div>
    </PageContainer>
  );
}

export default function ServiceRequestDetailPage() {
  return (
    <Suspense fallback={null}>
      <ServiceRequestDetailContent />
    </Suspense>
  );
}
