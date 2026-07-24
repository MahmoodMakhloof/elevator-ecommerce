"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { apiClient } from "@/lib/api/client";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useI18n } from "@/lib/i18n";
import { ArrowLeft } from "lucide-react";

interface InvoiceRow {
  id: string;
  orderId?: string | null;
  invoiceType?: string;
}

/**
 * The order payload doesn't include the invoice id, so this route looks the
 * invoice up by orderId and redirects to the existing invoice viewer.
 */
export default function OrderInvoiceRedirectPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { t } = useI18n();
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const findInvoice = async () => {
      try {
        const invoices = await apiClient.getInvoices();
        const rows: InvoiceRow[] = Array.isArray(invoices) ? invoices : [];
        // Prefer the customer-facing invoice when an order has several
        // (e.g. CLIENT vs SUPPLIER_INTERNAL/COMMISSION).
        const invoice =
          rows.find(
            (inv) => inv.orderId === params.id && inv.invoiceType === "CLIENT"
          ) ?? rows.find((inv) => inv.orderId === params.id);
        if (cancelled) return;
        if (invoice) {
          router.replace(`/invoice/${invoice.id}`);
        } else {
          setNotFound(true);
        }
      } catch (error) {
        console.error("Error locating invoice for order:", error);
        if (!cancelled) setNotFound(true);
      }
    };
    findInvoice();
    return () => {
      cancelled = true;
    };
  }, [params.id, router]);

  if (notFound) {
    return (
      <div className="container px-4 py-16 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-md">
          <ErrorState
            title={t.orders.invoiceNotFound}
            description={t.orders.invoiceNotFoundDescription}
          />
          <div className="mt-4 flex justify-center">
            <Button variant="ghost" asChild>
              <Link href={`/orders/${params.id}`}>
                <ArrowLeft className="size-4 rtl:rotate-180" />
                {t.orders.backToOrder}
              </Link>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="container px-4 py-16 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="space-y-3">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-4 w-64 max-w-full" />
        </div>
        <Skeleton className="h-64 rounded-md" />
        <p className="text-center text-sm text-muted-foreground">
          {t.orders.invoiceLookup}
        </p>
      </div>
    </div>
  );
}
