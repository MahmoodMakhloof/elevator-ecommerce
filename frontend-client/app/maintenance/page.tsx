"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  FileText,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Wrench,
} from "lucide-react";
import { apiClient } from "@/lib/api/client";
import type {
  MaintenanceInvoice,
  MaintenanceInvoiceStatus,
  MaintenanceSubscription,
  MaintenanceSubscriptionStatus,
  MaintenanceVisit,
  MaintenanceVisitStatus,
} from "@/lib/maintenance/types";
import type { CabinPaymentDetails } from "@/lib/cabin/types";
import { Card, CardContent } from "@/components/ui/card";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { PageContainer } from "@/components/layout/PageContainer";
import { ReceiptUploadCard } from "@/components/services/request/ReceiptUploadCard";
import { formatCurrency, formatDate } from "@/lib/utils";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { useI18n } from "@/lib/i18n";
import { offerRequestHref } from "@/lib/services/offer-request";

type BadgeVariant = NonNullable<BadgeProps["variant"]>;
type Meta = { ar: string; en: string; variant: BadgeVariant };

const SUB_STATUS: Record<MaintenanceSubscriptionStatus, Meta> = {
  ACTIVE: { ar: "ساري", en: "Active", variant: "success" },
  PAUSED: { ar: "متوقف مؤقتاً", en: "Paused", variant: "warning" },
  EXPIRED: { ar: "منتهي", en: "Expired", variant: "secondary" },
  CANCELLED: { ar: "ملغي", en: "Cancelled", variant: "destructive" },
};

const INVOICE_STATUS: Record<MaintenanceInvoiceStatus, Meta> = {
  UNPAID: { ar: "مستحقة", en: "Due", variant: "warning" },
  RECEIPT_SUBMITTED: { ar: "الإيصال قيد المراجعة", en: "Receipt under review", variant: "info" },
  PAID: { ar: "مدفوعة", en: "Paid", variant: "success" },
  VOID: { ar: "ملغاة", en: "Void", variant: "secondary" },
};

const VISIT_STATUS: Record<MaintenanceVisitStatus, Meta> = {
  SCHEDULED: { ar: "مجدولة", en: "Scheduled", variant: "info" },
  DONE: { ar: "تمت", en: "Done", variant: "success" },
  MISSED: { ar: "لم تتم", en: "Missed", variant: "destructive" },
  CANCELLED: { ar: "ملغاة", en: "Cancelled", variant: "secondary" },
};

export default function MaintenancePage() {
  const { locale } = useI18n();
  const ar = locale === "ar";
  const { ready: authReady } = useRequireAuth();
  const [subs, setSubs] = useState<MaintenanceSubscription[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [paymentDetails, setPaymentDetails] = useState<CabinPaymentDetails | null>(null);

  const load = async () => {
    setLoading(true);
    setError(false);
    try {
      const data = await apiClient.getMyMaintenanceContracts();
      setSubs(Array.isArray(data) ? data : []);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!authReady) return;
    load();
    apiClient
      .getServicePaymentDetails()
      .then(setPaymentDetails)
      .catch(() => setPaymentDetails(null));
  }, [authReady]);

  const replace = (next: MaintenanceSubscription) =>
    setSubs((prev) => prev.map((s) => (s.id === next.id ? next : s)));

  return (
    <PageContainer>
      <PageHeader
        breadcrumb={
          <Badge variant="outline" className="uppercase tracking-wide">
            {ar ? "حسابي" : "My account"}
          </Badge>
        }
        title={ar ? "عقود الصيانة" : "Maintenance contracts"}
        description={
          ar
            ? "مواعيد زيارات الصيانة، تقارير الفنيين، والفواتير الشهرية لعقودك مع مونترا."
            : "Your maintenance visits, technician reports and monthly invoices with Montra."
        }
      />

      {!authReady || loading ? (
        <div className="grid grid-cols-1 gap-4">
          {Array.from({ length: 2 }).map((_, i) => (
            <Skeleton key={i} className="h-48 rounded-md" />
          ))}
        </div>
      ) : error ? (
        <ErrorState
          title={ar ? "تعذّر تحميل عقود الصيانة" : "We couldn't load your maintenance contracts"}
          description={ar ? "حدث خطأ غير متوقع. حاول مرة أخرى." : "Something went wrong. Please try again."}
          onRetry={load}
        />
      ) : subs.length === 0 ? (
        <EmptyState
          icon={<Wrench />}
          title={ar ? "لا توجد عقود صيانة بعد" : "No maintenance contracts yet"}
          description={
            ar
              ? "هنا تظهر عقود الصيانة التي أبرمتها سابقًا عبر مونترا. لعقد جديد، اطلب عروضًا من شركات صيانة موثّقة وتعاقد مع الشركة التي تختارها مباشرة."
              : "Maintenance contracts you made earlier through Montra show here. For a new contract, get offers from verified maintenance companies and sign with the one you choose directly."
          }
          action={
            <Button variant="electric" asChild>
              <Link href={offerRequestHref("maintenance")}>
                {ar ? "اطلب عروض شركات الصيانة" : "Get offers from maintenance companies"}
              </Link>
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {subs.map((sub) => (
            <SubscriptionCard key={sub.id} sub={sub} paymentDetails={paymentDetails} onChange={replace} />
          ))}
        </div>
      )}
    </PageContainer>
  );
}

function SubscriptionCard({
  sub,
  paymentDetails,
  onChange,
}: {
  sub: MaintenanceSubscription;
  paymentDetails: CabinPaymentDetails | null;
  onChange: (s: MaintenanceSubscription) => void;
}) {
  const { locale } = useI18n();
  const ar = locale === "ar";
  const status = SUB_STATUS[sub.status];
  const [renewing, setRenewing] = useState(false);

  const nextVisit = useMemo(
    () => sub.visits.find((v) => v.status === "SCHEDULED"),
    [sub.visits],
  );
  const reports = sub.visits.filter((v) => v.status === "DONE").reverse();
  const dueInvoices = sub.invoices.filter((i) => i.status === "UNPAID" || i.status === "RECEIPT_SUBMITTED");
  const endsSoon =
    (sub.status === "ACTIVE" || sub.status === "PAUSED") &&
    new Date(sub.endDate).getTime() - Date.now() < 30 * 86_400_000;

  const renew = async () => {
    setRenewing(true);
    try {
      onChange(await apiClient.requestMaintenanceRenewal(sub.id));
    } finally {
      setRenewing(false);
    }
  };

  return (
    <Card className="overflow-hidden">
      <CardContent className="space-y-4 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-semibold tracking-tight">#{sub.referenceCode}</p>
              <Badge variant={status.variant}>{ar ? status.ar : status.en}</Badge>
            </div>
            <p className="flex items-center gap-1 text-sm text-muted-foreground">
              <MapPin className="size-3.5 shrink-0" />
              {sub.governorate} — {sub.city}
            </p>
          </div>
          <div className="text-end">
            <p className="text-xs text-muted-foreground">{ar ? "القيمة الشهرية" : "Monthly"}</p>
            <p className="text-lg font-semibold tabular-nums">{formatCurrency(sub.monthlyPrice)}</p>
          </div>
        </div>

        <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          <Fact label={ar ? "من" : "From"} value={formatDate(sub.startDate, locale)} />
          <Fact label={ar ? "إلى" : "Until"} value={formatDate(sub.endDate, locale)} />
          <Fact label={ar ? "المدة" : "Duration"} value={ar ? `${sub.contractMonths} شهر` : `${sub.contractMonths} months`} />
          <Fact
            label={ar ? "الزيارات" : "Visits"}
            value={ar ? `${sub.visitsPerMonth} في الشهر` : `${sub.visitsPerMonth} / month`}
          />
        </dl>

        {sub.status === "CANCELLED" && sub.cancelReason && (
          <Alert variant="destructive">
            <AlertDescription>
              {ar ? "سبب الإلغاء: " : "Cancellation reason: "}
              {sub.cancelReason}
            </AlertDescription>
          </Alert>
        )}

        {nextVisit && sub.status === "ACTIVE" && (
          <div className="flex items-start gap-3 rounded-md border border-border bg-surface p-4">
            <CalendarClock className="mt-0.5 size-5 shrink-0 text-electric" />
            <div>
              <p className="text-sm font-semibold">{ar ? "الزيارة القادمة" : "Next visit"}</p>
              <p className="text-sm text-muted-foreground">
                {formatDate(nextVisit.scheduledFor, locale)}
                {nextVisit.technicianName && ` · ${nextVisit.technicianName}`}
              </p>
            </div>
          </div>
        )}

        {dueInvoices.map((inv) => (
          <InvoicePay key={inv.id} sub={sub} invoice={inv} paymentDetails={paymentDetails} onChange={onChange} />
        ))}

        <Section title={ar ? "تقارير الزيارات" : "Visit reports"} count={reports.length}>
          {reports.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {ar ? "لا توجد زيارات مكتملة حتى الآن." : "No completed visits yet."}
            </p>
          ) : (
            <div className="space-y-3">
              {reports.map((v) => (
                <VisitReport key={v.id} visit={v} />
              ))}
            </div>
          )}
        </Section>

        <Section title={ar ? "جدول الزيارات" : "Visit schedule"} count={sub.visits.length}>
          <ul className="divide-y divide-border">
            {sub.visits.map((v) => (
              <li key={v.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span>{formatDate(v.scheduledFor, locale)}</span>
                <Badge variant={VISIT_STATUS[v.status].variant}>
                  {ar ? VISIT_STATUS[v.status].ar : VISIT_STATUS[v.status].en}
                </Badge>
              </li>
            ))}
          </ul>
        </Section>

        <Section title={ar ? "الفواتير" : "Invoices"} count={sub.invoices.length}>
          <ul className="divide-y divide-border">
            {sub.invoices.map((inv) => (
              <li key={inv.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <div>
                  <p className="font-medium">
                    {ar ? `شهر ${inv.periodIndex}` : `Month ${inv.periodIndex}`}
                    <span className="ms-2 text-xs text-muted-foreground">
                      {formatDate(inv.periodStart, locale)} – {formatDate(inv.periodEnd, locale)}
                    </span>
                  </p>
                  {inv.creditApplied > 0 && (
                    <p className="text-xs text-muted-foreground">
                      {ar ? "مخصوم من المقدم: " : "Covered by deposit: "}
                      {formatCurrency(inv.creditApplied)}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <span className="tabular-nums">{formatCurrency(inv.amountDue)}</span>
                  <Badge variant={INVOICE_STATUS[inv.status].variant}>
                    {ar ? INVOICE_STATUS[inv.status].ar : INVOICE_STATUS[inv.status].en}
                  </Badge>
                </div>
              </li>
            ))}
          </ul>
        </Section>

        {(endsSoon || sub.status === "EXPIRED") && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border p-4">
            <p className="text-sm text-muted-foreground">
              {sub.autoRenew
                ? ar
                  ? "استلمنا طلب التجديد، وفريقنا سيتواصل معك لترتيب العقد الجديد."
                  : "We got your renewal request; our team will contact you."
                : ar
                  ? "عقدك على وشك الانتهاء. جدّده ليبقى المصعد تحت الصيانة دون انقطاع."
                  : "Your contract is ending soon. Renew it to keep your elevator maintained."}
            </p>
            {sub.autoRenew ? (
              <span className="inline-flex items-center gap-1.5 text-sm font-medium text-success">
                <CheckCircle2 className="size-4" />
                {ar ? "تم طلب التجديد" : "Renewal requested"}
              </span>
            ) : (
              <Button variant="electric" size="sm" disabled={renewing} onClick={renew}>
                <RefreshCw className="size-4" />
                {ar ? "اطلب التجديد" : "Request renewal"}
              </Button>
            )}
          </div>
        )}

        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <ShieldCheck className="size-3.5" />
          {ar ? "من طلب الخدمة " : "From service request "}
          <Link href={`/service-requests/${sub.serviceRequestId}`} className="underline underline-offset-2">
            #{sub.serviceRequest.referenceCode}
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}

function InvoicePay({
  sub,
  invoice,
  paymentDetails,
  onChange,
}: {
  sub: MaintenanceSubscription;
  invoice: MaintenanceInvoice;
  paymentDetails: CabinPaymentDetails | null;
  onChange: (s: MaintenanceSubscription) => void;
}) {
  const { locale } = useI18n();
  const ar = locale === "ar";
  return (
    <ReceiptUploadCard
      title={
        ar
          ? `دفع فاتورة شهر ${invoice.periodIndex} — مستحقة ${formatDate(invoice.dueDate, locale)}`
          : `Pay month ${invoice.periodIndex} — due ${formatDate(invoice.dueDate, locale)}`
      }
      amount={invoice.amountDue}
      amountLabel={{ ar: "المبلغ المستحق", en: "Amount due" }}
      details={paymentDetails}
      rejectedReason={invoice.receiptRejectedReason}
      awaitingReview={invoice.status === "RECEIPT_SUBMITTED"}
      onSubmit={async (receiptUrl, reference) => {
        onChange(await apiClient.submitMaintenanceInvoiceReceipt(sub.id, invoice.id, { receiptUrl, reference }));
      }}
    />
  );
}

function VisitReport({ visit }: { visit: MaintenanceVisit }) {
  const { locale } = useI18n();
  const ar = locale === "ar";
  const photos = Array.isArray(visit.photoUrls) ? visit.photoUrls : [];
  return (
    <div className="space-y-2 rounded-md border border-border p-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <FileText className="size-4 text-electric" />
        <span className="font-medium">{formatDate(visit.completedAt ?? visit.scheduledFor, locale)}</span>
        {visit.technicianName && (
          <span className="text-muted-foreground">
            · {ar ? "الفني: " : "Technician: "}
            {visit.technicianName}
          </span>
        )}
      </div>
      {visit.report && <p className="whitespace-pre-line text-sm leading-relaxed">{visit.report}</p>}
      {photos.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {photos.map((url, idx) => (
            <a
              key={`${url}-${idx}`}
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="block size-20 overflow-hidden rounded-md border border-border bg-surface"
            >
              <img src={url} alt="" className="size-full object-cover" />
            </a>
          ))}
        </div>
      )}
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md bg-surface px-3 py-2">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}

function Section({ title, count, children }: { title: string; count: number; children: React.ReactNode }) {
  return (
    <details className="group rounded-md border border-border">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 p-4 text-sm font-semibold">
        <span>
          {title} <span className="font-normal text-muted-foreground">({count})</span>
        </span>
        <ChevronDown className="size-4 transition-transform group-open:rotate-180" />
      </summary>
      <div className="border-t border-border p-4">{children}</div>
    </details>
  );
}
