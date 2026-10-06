"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/ui/error-state";
import { useI18n } from "@/lib/i18n";
import { apiClient } from "@/lib/api/client";
import { formatCurrency, formatDate } from "@/lib/utils";
import { Download, Printer, ArrowLeft, Headphones } from "lucide-react";
import { toast } from "react-hot-toast";

interface InvoiceMeta {
  invoiceNumber?: string;
  status?: string;
  total?: number | string;
  issuedAt?: string | null;
  createdAt?: string;
  paidAt?: string | null;
  orderId?: string | null;
  order?: { orderNumber?: string | null } | null;
  invoiceType?: string;
  subOrder?: { order?: { orderNumber?: string | null } | null } | null;
}

const STATUS: Record<
  string,
  { ar: string; en: string; variant: NonNullable<BadgeProps["variant"]> }
> = {
  PAID: { ar: "مدفوعة", en: "Paid", variant: "success" },
  ISSUED: { ar: "غير مدفوعة", en: "Unpaid", variant: "warning" },
  PENDING: { ar: "معلقة", en: "Pending", variant: "warning" },
  OVERDUE: { ar: "متأخرة", en: "Overdue", variant: "destructive" },
  CANCELLED: { ar: "ملغاة", en: "Cancelled", variant: "destructive" },
  DRAFT: { ar: "مسودة", en: "Draft", variant: "info" },
};

export default function PublicInvoicePage() {
  const params = useParams();
  const { t, locale } = useI18n();
  const isAr = locale === "ar";
  const invoiceId = params.id as string;
  const [invoiceHTML, setInvoiceHTML] = useState<string>("");
  const [invoice, setInvoice] = useState<InvoiceMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [frameHeight, setFrameHeight] = useState(1100);
  const frameRef = useRef<HTMLIFrameElement>(null);

  const fetchInvoice = async () => {
    try {
      setError(null);
      setLoading(true);
      const data = await apiClient.getPublicInvoice(invoiceId);
      setInvoiceHTML(data.html || "");
      setInvoice(data.invoice ?? null);
    } catch (err: any) {
      console.error("Error fetching invoice:", err);
      setError(
        err.message ||
          (isAr
            ? "حدث خطأ أثناء تحميل الفاتورة"
            : "An error occurred while loading the invoice")
      );
      toast.error(isAr ? "فشل تحميل الفاتورة" : "Failed to load invoice");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (invoiceId) {
      fetchInvoice();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invoiceId]);

  // Size the iframe to the document so the page scrolls as one sheet instead
  // of a fixed-height box with its own scrollbar (or blank space under it).
  // allow-same-origin on the sandbox is what lets us read its height.
  const fitFrame = useCallback(() => {
    const doc = frameRef.current?.contentDocument;
    // The body's own box, not documentElement.scrollHeight — the latter never
    // reports less than the iframe's current height, so it could only grow.
    if (!doc?.body) return;
    setFrameHeight(Math.ceil(doc.body.getBoundingClientRect().height));
  }, []);

  useEffect(() => {
    window.addEventListener("resize", fitFrame);
    return () => window.removeEventListener("resize", fitFrame);
  }, [fitFrame]);

  const handlePrint = () => {
    // Print the isolated invoice document inside the iframe.
    const frame = frameRef.current;
    if (frame?.contentWindow) {
      frame.contentWindow.focus();
      frame.contentWindow.print();
    }
  };

  const invoiceNumber = invoice?.invoiceNumber || "";

  const handleDownload = async () => {
    try {
      setDownloading(true);
      const blob = await apiClient.downloadInvoicePdf(invoiceId);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${invoiceNumber || `invoice-${invoiceId}`}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success(isAr ? "تم تحميل الفاتورة" : "Invoice downloaded");
    } catch {
      toast.error(isAr ? "تعذّر تحميل الـ PDF" : "Couldn't download the PDF");
    } finally {
      setDownloading(false);
    }
  };

  if (loading) {
    return (
      <div className="container px-4 py-6 sm:px-6 md:py-10 lg:px-8">
        <div className="mx-auto max-w-4xl space-y-6">
          <Skeleton className="h-4 w-32" />
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-6">
            <div className="space-y-3">
              <Skeleton className="h-8 w-64" />
              <Skeleton className="h-4 w-48" />
            </div>
            <div className="flex gap-2">
              <Skeleton className="h-10 w-28 rounded-md" />
              <Skeleton className="h-10 w-32 rounded-md" />
            </div>
          </div>
          <Skeleton className="h-[900px] w-full rounded-lg" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="container px-4 py-16 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-md">
          <ErrorState
            title={isAr ? "تعذّر تحميل الفاتورة" : "Couldn't load invoice"}
            description={error}
            onRetry={fetchInvoice}
          />
          <div className="mt-4 flex justify-center">
            <Button variant="ghost" size="lg" asChild>
              <Link href="/orders">
                <ArrowLeft className="size-4 rtl:rotate-180" />
                {isAr ? "العودة للطلبات" : "Back to orders"}
              </Link>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const status = STATUS[(invoice?.status || "").toUpperCase()];
  const issuedAt = invoice?.issuedAt || invoice?.createdAt;
  const isShipping = invoice?.invoiceType === "SHIPPING";
  const orderNumber =
    invoice?.order?.orderNumber ?? invoice?.subOrder?.order?.orderNumber;
  const backHref = invoice?.orderId ? `/orders/${invoice.orderId}` : "/orders";

  return (
    <div className="container px-4 py-6 sm:px-6 md:py-10 lg:px-8">
      <div className="mx-auto max-w-4xl">
        {/* Header — hidden when printing; the document carries its own letterhead */}
        <div className="print:hidden">
          <Link
            href={backHref}
            className="inline-flex min-h-11 items-center gap-1.5 text-small text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="size-4 rtl:rotate-180" />
            {invoice?.orderId
              ? isAr
                ? "العودة للطلب"
                : "Back to order"
              : isAr
              ? "العودة للطلبات"
              : "Back to orders"}
          </Link>

          <div className="mt-2 flex flex-col gap-5 border-b border-border pb-5 sm:flex-row sm:items-end sm:justify-between md:pb-6">
            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="text-h2 text-foreground">
                  {isShipping
                    ? isAr
                      ? "فاتورة شحن"
                      : "Shipping invoice"
                    : isAr
                    ? "فاتورة"
                    : "Invoice"}{" "}
                  <span dir="ltr" className="tabular-nums">
                    {invoiceNumber}
                  </span>
                </h1>
                {status && (
                  <Badge variant={status.variant}>
                    {isAr ? status.ar : status.en}
                  </Badge>
                )}
              </div>
              {isShipping && (invoice?.status || "").toUpperCase() === "ISSUED" && (
                <p className="text-small text-muted-foreground">
                  {isAr
                    ? "تُدفع للمندوب عند الاستلام"
                    : "Paid to the courier on delivery"}
                </p>
              )}
              <dl className="flex flex-wrap gap-x-6 gap-y-1 text-small text-muted-foreground">
                {issuedAt && (
                  <div className="flex gap-1.5">
                    <dt>{isAr ? "تاريخ الإصدار" : "Issued"}</dt>
                    <dd className="text-foreground">{formatDate(issuedAt, locale)}</dd>
                  </div>
                )}
                {orderNumber && (
                  <div className="flex gap-1.5">
                    <dt>{isAr ? "الطلب" : "Order"}</dt>
                    <dd dir="ltr" className="tabular-nums text-foreground">
                      {orderNumber}
                    </dd>
                  </div>
                )}
                {invoice?.total != null && (
                  <div className="flex gap-1.5">
                    <dt>{isAr ? "الإجمالي" : "Total"}</dt>
                    <dd className="font-semibold tabular-nums text-foreground">
                      {formatCurrency(Number(invoice.total))}
                    </dd>
                  </div>
                )}
              </dl>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:flex sm:shrink-0">
              <Button onClick={handlePrint} variant="outline" size="lg">
                <Printer className="size-4" />
                {t.common.print}
              </Button>
              <Button onClick={handleDownload} variant="electric" size="lg" disabled={downloading}>
                <Download className="size-4" />
                {downloading
                  ? isAr
                    ? "جاري التحميل…"
                    : "Downloading…"
                  : isAr
                  ? "تحميل PDF"
                  : "Download PDF"}
              </Button>
            </div>
          </div>
        </div>

        {/* Server-rendered invoice document, isolated in an iframe so its
            own styles (@page, body, web font) don't leak into the app. The
            document paints its own desk background around the A4 sheet. */}
        <div className="mt-6 overflow-hidden rounded-lg border border-border print:mt-0 print:rounded-none print:border-0">
          <iframe
            ref={frameRef}
            srcDoc={invoiceHTML}
            onLoad={() => {
              fitFrame();
              // The web font can land after load and reflow the Arabic text.
              frameRef.current?.contentDocument?.fonts?.ready.then(fitFrame);
            }}
            title={isAr ? "الفاتورة" : "Invoice"}
            style={{ height: frameHeight }}
            className="block w-full border-0 bg-surface"
            // No allow-scripts: the invoice document is static HTML, so any
            // script that slipped into it must not run. allow-same-origin +
            // allow-modals keep the parent's contentWindow.print() working.
            sandbox="allow-same-origin allow-modals"
          />
        </div>

        <div className="mt-5 flex flex-col items-center justify-between gap-3 text-center text-small text-muted-foreground sm:flex-row sm:text-start print:hidden">
          <p>
            {isAr
              ? "عندك استفسار عن الفاتورة؟ فريق الدعم هيساعدك."
              : "Questions about this invoice? Our support team can help."}
          </p>
          <Button variant="ghost" size="lg" asChild>
            <Link href="/support">
              <Headphones className="size-4" />
              {isAr ? "تواصل مع الدعم" : "Contact support"}
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
