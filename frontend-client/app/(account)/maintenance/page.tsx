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
import { StatusBadge } from "@/components/ui/status-badge";
import { Table, THead, TBody, TR, TH, TD } from "@/components/ui/table";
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

// Status wording only — the colour always comes from lib/status via StatusBadge.
type Label = { ar: string; en: string };

const SUB_STATUS: Record<MaintenanceSubscriptionStatus, Label> = {
  ACTIVE: { ar: "ساري", en: "Active" },
  PAUSED: { ar: "متوقف مؤقتاً", en: "Paused" },
  EXPIRED: { ar: "منتهي", en: "Expired" },
  CANCELLED: { ar: "ملغي", en: "Cancelled" },
};

const INVOICE_STATUS: Record<MaintenanceInvoiceStatus, Label> = {
  UNPAID: { ar: "مستحقة", en: "Due" },
  RECEIPT_SUBMITTED: { ar: "الإيصال قيد المراجعة", en: "Receipt under review" },
  PAID: { ar: "مدفوعة", en: "Paid" },
  VOID: { ar: "ملغاة", en: "Void" },
};

const VISIT_STATUS: Record<MaintenanceVisitStatus, Label> = {
  SCHEDULED: { ar: "مجدولة", en: "Scheduled" },
  DONE: { ar: "تمت", en: "Done" },
  MISSED: { ar: "لم تتم", en: "Missed" },
  CANCELLED: { ar: "ملغاة", en: "Cancelled" },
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
        title={ar ? "عقود الصيانة" : "Maintenance contracts"}
        description={
          ar
            ? "مواعيد زيارات الصيانة، تقارير الفنيين، والفواتير الشهرية لعقودك مع مونترا."
            : "Your maintenance visits, technician reports and monthly invoices with Montra."
        }
      />

      {!authReady || loading ? (
        <div className="grid gap-6" aria-busy="true">
          {Array.from({ length: 2 }).map((_, i) => (
            <Skeleton key={i} className="h-96 rounded-md" />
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
              ? "عقد الصيانة الشهري بيبدأ بمعاينة، وبعد موافقتك على العرض وتأكيد المقدم بيظهر هنا بزياراته وفواتيره."
              : "A monthly maintenance contract starts with an inspection. Once you accept the quote and the deposit is confirmed, it shows up here."
          }
          action={
            <Button variant="electric" size="lg" asChild>
              <Link href="/services/book?type=MAINTENANCE_CONTRACT">
                {ar ? "احجز معاينة عقد صيانة" : "Book a contract inspection"}
              </Link>
            </Button>
          }
        />
      ) : (
        <div className="grid gap-6">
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
      <CardContent className="space-y-6 p-5 md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-h3 tabular-nums text-foreground">#{sub.referenceCode}</h2>
              <StatusBadge status={sub.status} domain="maintenance-subscription" label={ar ? status.ar : status.en} />
            </div>
            <p className="flex items-center gap-1 text-small text-muted-foreground">
              <MapPin className="size-3.5 shrink-0" />
              {sub.governorate} — {sub.city}
            </p>
          </div>
          <div className="text-end">
            <p className="text-caption text-muted-foreground">{ar ? "القيمة الشهرية" : "Monthly"}</p>
            <p className="text-h3 tabular-nums text-foreground">{formatCurrency(sub.monthlyPrice)}</p>
          </div>
        </div>

        <dl className="grid grid-cols-2 gap-3 text-small sm:grid-cols-4">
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
            <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-accent text-accent-foreground">
              <CalendarClock className="size-5" />
            </span>
            <div>
              <p className="text-small font-semibold text-foreground">{ar ? "الزيارة الجاية" : "Next visit"}</p>
              <p className="text-body text-foreground">
                {formatDate(nextVisit.scheduledFor, locale)}
                {nextVisit.technicianName && ` · ${nextVisit.technicianName}`}
              </p>
            </div>
          </div>
        )}

        {dueInvoices.map((inv) => (
          <InvoicePay key={inv.id} sub={sub} invoice={inv} paymentDetails={paymentDetails} onChange={onChange} />
        ))}

        <Disclosure title={ar ? "تقارير الزيارات" : "Visit reports"} count={reports.length}>
          {reports.length === 0 ? (
            <p className="text-small text-muted-foreground">
              {ar ? "لسه مفيش زيارات اتمت." : "No completed visits yet."}
            </p>
          ) : (
            <div className="space-y-3">
              {reports.map((v) => (
                <VisitReport key={v.id} visit={v} />
              ))}
            </div>
          )}
        </Disclosure>

        <Disclosure title={ar ? "جدول الزيارات" : "Visit schedule"} count={sub.visits.length}>
          <ul className="divide-y divide-border">
            {sub.visits.map((v) => (
              <li key={v.id} className="flex min-h-11 items-center justify-between gap-3 py-2 text-small">
                <span>{formatDate(v.scheduledFor, locale)}</span>
                <StatusBadge
                  status={v.status}
                  domain="maintenance-visit"
                  label={ar ? VISIT_STATUS[v.status].ar : VISIT_STATUS[v.status].en}
                />
              </li>
            ))}
          </ul>
        </Disclosure>

        <Disclosure title={ar ? "الفواتير" : "Invoices"} count={sub.invoices.length} flush>
          <Table wrapperClassName="rounded-none border-0">
            <THead>
              <tr>
                <TH className="px-3 sm:px-4">{ar ? "الفترة" : "Period"}</TH>
                <TH className="px-3 text-end sm:px-4">{ar ? "المستحق" : "Amount due"}</TH>
                <TH className="hidden px-3 text-end sm:table-cell sm:px-4">{ar ? "الحالة" : "Status"}</TH>
              </tr>
            </THead>
            <TBody>
              {sub.invoices.map((inv) => (
                <TR key={inv.id}>
                  <TD className="px-3 sm:px-4">
                    <p className="font-medium text-foreground">
                      {ar ? `شهر ${inv.periodIndex}` : `Month ${inv.periodIndex}`}
                    </p>
                    <p className="text-caption text-muted-foreground">
                      <span className="whitespace-nowrap">{formatDate(inv.periodStart, locale)}</span> –{" "}
                      <span className="whitespace-nowrap">{formatDate(inv.periodEnd, locale)}</span>
                    </p>
                    {inv.creditApplied > 0 && (
                      <p className="text-caption text-muted-foreground">
                        {ar ? "مخصوم من المقدم: " : "Covered by deposit: "}
                        {formatCurrency(inv.creditApplied)}
                      </p>
                    )}
                  </TD>
                  <TD className="px-3 text-end sm:px-4">
                    <p className="whitespace-nowrap font-medium tabular-nums text-foreground">
                      {formatCurrency(inv.amountDue)}
                    </p>
                    {/* Phones: status folds under the amount instead of a third column. */}
                    <StatusBadge
                      status={inv.status}
                      domain="maintenance-invoice"
                      label={ar ? INVOICE_STATUS[inv.status].ar : INVOICE_STATUS[inv.status].en}
                      className="mt-1.5 whitespace-nowrap sm:hidden"
                    />
                  </TD>
                  <TD className="hidden px-3 text-end sm:table-cell sm:px-4">
                    <StatusBadge
                      status={inv.status}
                      domain="maintenance-invoice"
                      label={ar ? INVOICE_STATUS[inv.status].ar : INVOICE_STATUS[inv.status].en}
                      className="whitespace-nowrap"
                    />
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </Disclosure>

        {(endsSoon || sub.status === "EXPIRED") && (
          <div className="flex flex-col gap-3 rounded-md border border-border bg-surface p-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-small text-muted-foreground">
              {sub.autoRenew
                ? ar
                  ? "استلمنا طلب التجديد، وفريقنا هيتواصل معاك لترتيب العقد الجديد."
                  : "We got your renewal request; our team will contact you."
                : ar
                  ? "عقدك قرب ينتهي. جدّده عشان الأسانسير يفضل تحت الصيانة من غير انقطاع."
                  : "Your contract is ending soon. Renew it to keep your elevator maintained."}
            </p>
            {sub.autoRenew ? (
              <span className="inline-flex min-h-11 shrink-0 items-center gap-1.5 text-small font-medium text-success">
                <CheckCircle2 className="size-4" />
                {ar ? "تم طلب التجديد" : "Renewal requested"}
              </span>
            ) : (
              <Button variant="default" size="touch" className="shrink-0" disabled={renewing} onClick={renew}>
                <RefreshCw className="size-4" />
                {ar ? "اطلب التجديد" : "Request renewal"}
              </Button>
            )}
          </div>
        )}

        <p className="flex flex-wrap items-center gap-1.5 text-caption text-muted-foreground">
          <ShieldCheck className="size-3.5" />
          {ar ? "من طلب الخدمة " : "From service request "}
          <Link
            href={`/service-requests/${sub.serviceRequestId}`}
            className="inline-flex min-h-11 items-center rounded px-1 underline underline-offset-2 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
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
    <div className="space-y-2 rounded-md border border-border bg-surface p-4">
      <div className="flex flex-wrap items-center gap-2 text-small">
        <FileText className="size-4 text-primary" />
        <span className="font-medium">{formatDate(visit.completedAt ?? visit.scheduledFor, locale)}</span>
        {visit.technicianName && (
          <span className="text-muted-foreground">
            · {ar ? "الفني: " : "Technician: "}
            {visit.technicianName}
          </span>
        )}
      </div>
      {visit.report && <p className="whitespace-pre-line text-small leading-relaxed">{visit.report}</p>}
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
      <dt className="text-caption text-muted-foreground">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}

/** Collapsible block inside a contract card. `flush` drops the body padding so a Table can run edge to edge. */
function Disclosure({
  title,
  count,
  flush,
  children,
}: {
  title: string;
  count: number;
  flush?: boolean;
  children: React.ReactNode;
}) {
  return (
    <details className="group overflow-hidden rounded-md border border-border">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 text-small font-semibold text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
        <span>
          {title} <span className="font-normal text-muted-foreground">({count})</span>
        </span>
        <ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180" />
      </summary>
      <div className={flush ? "border-t border-border" : "border-t border-border p-4"}>{children}</div>
    </details>
  );
}
