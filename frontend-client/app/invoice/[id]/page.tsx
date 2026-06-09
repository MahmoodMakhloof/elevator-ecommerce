"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useI18n } from "@/lib/i18n";
import { Download, Printer, FileWarning, RotateCcw, FileText } from "lucide-react";
import { toast } from "react-hot-toast";

export default function PublicInvoicePage() {
  const params = useParams();
  const { t, locale } = useI18n();
  const invoiceId = params.id as string;
  const [invoiceHTML, setInvoiceHTML] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchInvoice = async () => {
    try {
      setError(null);
      setLoading(true);
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL || "http://localhost:4422"}/api/v1/invoices/public/${invoiceId}`
      );

      if (!response.ok) {
        throw new Error(
          locale === "ar" ? "فشل تحميل الفاتورة" : "Failed to load invoice"
        );
      }

      const data = await response.json();
      setInvoiceHTML(data.html || "");
    } catch (err: any) {
      console.error("Error fetching invoice:", err);
      setError(
        err.message ||
          (locale === "ar"
            ? "حدث خطأ أثناء تحميل الفاتورة"
            : "An error occurred while loading the invoice")
      );
      toast.error(
        locale === "ar" ? "فشل تحميل الفاتورة" : "Failed to load invoice"
      );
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
    const printWindow = window.open("", "_blank");
    if (printWindow) {
      printWindow.document.write(invoiceHTML);
      printWindow.document.close();
      printWindow.print();
    }
  };

  const handleDownload = () => {
    const blob = new Blob([invoiceHTML], { type: "text/html" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `invoice-${invoiceId}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success(
      locale === "ar" ? "تم تحميل الفاتورة" : "Invoice downloaded"
    );
  };

  // Loading skeleton
  if (loading) {
    return (
      <div className="container px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
        <div className="mx-auto max-w-4xl">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <Skeleton className="h-7 w-40" />
            <div className="flex gap-2">
              <Skeleton className="h-10 w-28 rounded-xl" />
              <Skeleton className="h-10 w-28 rounded-xl" />
            </div>
          </div>
          <Card>
            <CardContent className="space-y-4 p-8">
              <Skeleton className="h-10 w-48" />
              <div className="grid gap-4 sm:grid-cols-2">
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-24 w-full" />
              </div>
              <Skeleton className="h-px w-full" />
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
              <div className="flex justify-end">
                <Skeleton className="h-28 w-64" />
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
        <div className="mx-auto max-w-md text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-destructive-soft">
            <FileWarning className="h-8 w-8 text-destructive" />
          </div>
          <h1 className="mt-5 text-xl font-semibold tracking-tight">
            {locale === "ar" ? "تعذّر تحميل الفاتورة" : "Couldn't load invoice"}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            {error}
          </p>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
            <Button onClick={fetchInvoice}>
              <RotateCcw className="h-4 w-4" />
              {locale === "ar" ? "إعادة المحاولة" : "Try again"}
            </Button>
            <Button variant="outline" asChild>
              <Link href="/">{t.common.backToHome}</Link>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="container px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
      <div className="mx-auto max-w-4xl">
        {/* Toolbar — hidden when printing */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4 print:hidden">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <p className="text-lg font-semibold leading-tight tracking-tight">
                Montra
              </p>
              <div className="mt-0.5 flex items-center gap-2">
                <span className="text-xs text-muted-foreground">
                  {locale === "ar" ? "فاتورة" : "Invoice"}
                </span>
                <Badge variant="secondary" className="font-mono text-[11px]">
                  #{invoiceId.slice(0, 8)}
                </Badge>
              </div>
            </div>
          </div>

          <div className="flex gap-2">
            <Button onClick={handlePrint} variant="outline">
              <Printer className="h-4 w-4" />
              {t.common.print}
            </Button>
            <Button onClick={handleDownload}>
              <Download className="h-4 w-4" />
              {locale === "ar" ? "تحميل" : "Download"}
            </Button>
          </div>
        </div>

        {/* Invoice surface */}
        <Card className="overflow-hidden print:border-0 print:shadow-none">
          <div
            dangerouslySetInnerHTML={{ __html: invoiceHTML }}
            className="invoice-container"
          />
        </Card>
      </div>
    </div>
  );
}
