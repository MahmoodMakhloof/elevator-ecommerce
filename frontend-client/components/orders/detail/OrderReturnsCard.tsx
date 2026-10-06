"use client";

import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/ui/status-badge";
import { formatDate } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";
import { ArrowRight, PackageX } from "lucide-react";

/** The fields this card reads from GET /returns/order/:orderId. */
export type OrderReturnSummary = {
  id: string;
  returnNumber: string;
  status: string;
  aggregateStatus?: string | null;
  splitCount?: number | null;
  splitReturns?: { id: string; returnNumber: string; status: string }[] | null;
  requestedAt: string;
  reason?: string | null;
};

interface OrderReturnsCardProps {
  orderId: string;
  returns: OrderReturnSummary[];
  loadingReturns: boolean;
}

/** Returns & exchanges for a delivered order. Markup + labels moved verbatim from the order detail page. */
export function OrderReturnsCard({ orderId, returns, loadingReturns }: OrderReturnsCardProps) {
  const { locale } = useI18n();
  const isAr = locale === "ar";

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 space-y-0 border-b border-border sm:flex-row sm:items-center sm:justify-between">
        <CardTitle className="flex items-center gap-2 text-h3">
          <PackageX className="size-5 text-muted-foreground" />
          {isAr ? "المرتجعات والاستبدال" : "Returns & exchanges"}
        </CardTitle>
        <Button asChild variant="outline" size="lg">
          <Link href={`/returns/new/${orderId}`}>
            {isAr ? "طلب إرجاع أو استبدال" : "Request a return or exchange"}
          </Link>
        </Button>
      </CardHeader>
      <CardContent className="pt-4">
        {loadingReturns ? (
          <Skeleton className="h-24 rounded-md" />
        ) : returns.length === 0 ? (
          <p className="py-4 text-center text-small text-muted-foreground">
            {isAr
              ? "يمكنك طلب الإرجاع أو الاستبدال خلال 14 يوم من التسليم."
              : "You can request a return within 14 days of delivery."}
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {returns.map((returnRequest) => {
              const displayStatus = returnRequest.aggregateStatus || returnRequest.status;
              const isSplit = returnRequest.splitCount && returnRequest.splitCount > 1;

              const getStatusLabel = (status: string) => {
                const labels: Record<string, string> = {
                  REQUESTED: isAr ? "مطلوب" : "Requested",
                  UNDER_REVIEW: isAr ? "قيد المراجعة" : "Under review",
                  APPROVED: isAr ? "موافق عليه" : "Approved",
                  REJECTED: isAr ? "مرفوض" : "Rejected",
                  PROCESSING: isAr ? "قيد المعالجة" : "Processing",
                  COMPLETED: isAr ? "مكتمل" : "Completed",
                  CANCELLED: isAr ? "ملغي" : "Cancelled",
                  PARTIALLY_APPROVED: isAr ? "موافق عليه جزئياً" : "Partially approved",
                  PARTIALLY_REJECTED: isAr ? "مرفوض جزئياً" : "Partially rejected",
                  PARTIALLY_COMPLETED: isAr ? "مكتمل جزئياً" : "Partially completed",
                };
                return labels[status] || status;
              };

              return (
                <li
                  key={returnRequest.id}
                  className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1">
                    <div className="mb-1 flex flex-wrap items-center gap-2">
                      <span dir="ltr" className="text-small font-medium tabular-nums">
                        {returnRequest.returnNumber}
                      </span>
                      <StatusBadge status={displayStatus} label={getStatusLabel(displayStatus)} />
                      {isSplit && (
                        <Badge variant="outline" className="text-caption">
                          {returnRequest.splitCount} {isAr ? "طلب فرعي" : "sub-requests"}
                        </Badge>
                      )}
                    </div>
                    <p className="text-small text-muted-foreground">
                      {isAr ? "تاريخ الطلب: " : "Requested: "}
                      {formatDate(returnRequest.requestedAt, locale)}
                    </p>
                    {returnRequest.reason && (
                      <p className="mt-1 line-clamp-1 text-small text-muted-foreground">
                        {returnRequest.reason}
                      </p>
                    )}
                    {isSplit && returnRequest.splitReturns && (
                      <div className="mt-2 space-y-1">
                        {returnRequest.splitReturns.map((split, index) => (
                          <p key={split.id} className="text-caption text-muted-foreground">
                            {isAr ? "طلب فرعي" : "Sub-request"} {index + 1} ({split.returnNumber}):{" "}
                            {getStatusLabel(split.status)}
                          </p>
                        ))}
                      </div>
                    )}
                  </div>
                  <Button variant="ghost" size="lg" asChild className="self-start sm:self-auto">
                    <Link href={`/returns/${returnRequest.id}`}>
                      {isAr ? "عرض التفاصيل" : "View details"}
                      <ArrowRight className="size-4 rtl:rotate-180" />
                    </Link>
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
