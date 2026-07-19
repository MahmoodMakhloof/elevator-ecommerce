"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/ui/error-state";
import { useI18n } from "@/lib/i18n";
import { apiClient } from "@/lib/api/client";
import {
  Download,
  Printer,
  FileText,
  ArrowLeft,
  ShieldCheck,
  CalendarDays,
} from "lucide-react";
import { toast } from "react-hot-toast";

export default function PublicInvoicePage() {
  const params = useParams();
  const { t, locale } = useI18n();
  const isAr = locale === "ar";
  const invoiceId = params.id as string;
  const [invoiceHTML, setInvoiceHTML] = useState<string>("");
  const [invoiceNumber, setInvoiceNumber] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);

  const fetchInvoice = async () => {
    try {
      setError(null);
      setLoading(true);
      const data = await apiClient.getPublicInvoice(invoiceId);
      setInvoiceHTML(data.html || "");
      setInvoiceNumber(data.invoice?.invoiceNumber || "");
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

  const handlePrint = () => {
    // Print the isolated invoice document inside the iframe.
    const frame = frameRef.current;
    if (frame?.contentWindow) {
      frame.contentWindow.focus();
      frame.contentWindow.print();
    }
  };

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

  // Loading skeleton
  if (loading) {
    return (
      <div className="container px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
        <div className="mx-auto max-w-4xl space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Skeleton className="h-9 w-44 rounded-md" />
            <div className="flex gap-2">
              <Skeleton className="h-10 w-28 rounded-md" />
              <Skeleton className="h-10 w-28 rounded-md" />
            </div>
          </div>
          <Card className="overflow-hidden">
            <Skeleton className="h-28 w-full rounded-none" />
            <CardContent className="space-y-5 p-8">
              <div className="grid gap-4 sm:grid-cols-2">
                <Skeleton className="h-24 w-full rounded-md" />
                <Skeleton className="h-24 w-full rounded-md" />
              </div>
              <Skeleton className="h-px w-full" />
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-10 w-full rounded-md" />
              ))}
              <div className="flex justify-end">
                <Skeleton className="h-28 w-64 rounded-md" />
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  // Error state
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
            <Button variant="ghost" asChild>
              <Link href="/">
                <ArrowLeft className="size-4 rtl:rotate-180" />
                {t.common.backToHome}
              </Link>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="container px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
      <div className="mx-auto max-w-4xl">
        {/* Toolbar — hidden when printing */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4 print:hidden">
          <Button variant="ghost" size="sm" asChild className="-ms-2 text-muted-foreground">
            <Link href="/">
              <ArrowLeft className="size-4 rtl:rotate-180" />
              {t.common.backToHome}
            </Link>
          </Button>

          <div className="flex gap-2">
            <Button onClick={handlePrint} variant="outline">
              <Printer className="size-4" />
              {t.common.print}
            </Button>
            <Button
              onClick={handleDownload}
              variant="electric"
              disabled={downloading}
            >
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

        {/* Invoice document */}
        <Card className="overflow-hidden rounded-lg print:rounded-none print:border-0 print:shadow-none">
          {/* Premium company header band — hidden when printing (HTML doc has its own) */}
          <div className="relative overflow-hidden bg-ink text-ink-foreground print:hidden">
            <div className="absolute inset-0 bg-engineered-grid opacity-30" />
            <div className="relative flex flex-wrap items-center justify-between gap-4 p-6 sm:p-8">
              <div className="flex items-center gap-3">
                <div className="flex size-12 items-center justify-center rounded-md bg-electric text-electric-foreground">
                  <FileText className="size-6" />
                </div>
                <div>
                  <p className="text-xl font-bold tracking-tight">Montra</p>
                  <p className="text-sm text-ink-foreground/70">
                    {isAr
                      ? "قطع غيار وتجهيزات المصاعد"
                      : "Elevator parts & equipment"}
                  </p>
                </div>
              </div>
              <div className="text-start sm:text-end">
                <p className="text-xs uppercase tracking-wide text-ink-foreground/60">
                  {isAr ? "فاتورة" : "Invoice"}
                </p>
                <p className="font-mono text-base font-semibold">
                  #{invoiceId.slice(0, 8)}
                </p>
              </div>
            </div>
            {/* Meta strip */}
            <div className="relative flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-ink-foreground/10 px-6 py-3 text-xs text-ink-foreground/80 sm:px-8">
              <span className="inline-flex items-center gap-1.5">
                <CalendarDays className="size-3.5" />
                {new Date().toLocaleDateString(isAr ? "ar-EG" : "en-US", {
                  dateStyle: "medium",
                })}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="size-3.5" />
                {isAr ? "مستند رسمي" : "Official document"}
              </span>
            </div>
          </div>

          {/* Server-rendered invoice document, isolated in an iframe so its
              own styles (@page, body, web font) don't leak into the app. */}
          <CardContent className="p-0">
            <iframe
              ref={frameRef}
              srcDoc={invoiceHTML}
              title={isAr ? "الفاتورة" : "Invoice"}
              className="h-[1180px] w-full border-0 bg-white"
              // No allow-scripts: the invoice document is static HTML, so any
              // script that slipped into it must not run. allow-same-origin +
              // allow-modals keep the parent's contentWindow.print() working.
              sandbox="allow-same-origin allow-modals"
            />
          </CardContent>
        </Card>

        {/* Footer note — hidden when printing */}
        <div className="mt-4 text-center text-xs text-muted-foreground print:hidden">
          {isAr ? (
            <>
              <Badge variant="electric" className="me-1.5 align-middle">
                Montra
              </Badge>
              شكراً لتعاملك معنا. للاستفسارات تواصل مع فريق الدعم.
            </>
          ) : (
            <>
              <Badge variant="electric" className="me-1.5 align-middle">
                Montra
              </Badge>
              Thank you for your business. For questions, contact our support team.
            </>
          )}
        </div>
      </div>
    </div>
  );
}
