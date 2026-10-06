"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowRight, Boxes, Package } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { PageHeader } from "@/components/ui/page-header";
import { PageContainer } from "@/components/layout/PageContainer";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/ui/error-state";
import { useI18n } from "@/lib/i18n";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { apiClient } from "@/lib/api/client";
import {
  CabinDesignSummary,
  type CabinSummaryData,
  type CabinSummaryRow,
} from "@/components/cabin/CabinDesignSummary";
import { CabinDepositCard } from "@/components/cabin/CabinDepositCard";
import { cabinStatusLabel } from "@/lib/cabin/status";
import type { CabinOrder } from "@/lib/cabin/types";
import type { DoorPlacement } from "@/lib/cabin/geometry";
import { formatCurrency } from "@/lib/utils";

export default function CabinOrderPage() {
  const params = useParams();
  const id = params?.id as string;
  const { locale } = useI18n();
  const { ready } = useRequireAuth();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  const [order, setOrder] = useState<CabinOrder | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadOrder = () => {
    if (!id) return;
    setError(null);
    apiClient
      .getCabinOrder(id)
      .then(setOrder)
      .catch((e) => setError(e?.response?.data?.message || L("تعذّر تحميل الطلب", "Failed to load order")));
  };

  useEffect(() => {
    if (!ready) return;
    loadOrder();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, id]);

  if (!ready) return null;

  const snap = order?.configSnapshot ?? {};
  const summary: CabinSummaryData | null = order
    ? {
        elevatorType: snap.elevatorType ?? "PASSENGER",
        dimensions: snap.dimensions ?? { widthMm: 0, depthMm: 0, heightMm: 0 },
        doors: ((snap.doorPlacements ?? []) as any[]).map((d, i) => ({ id: `d-${i}`, ...d })) as DoorPlacement[],
        cop: snap.copPlacement ?? null,
        rows: summaryRows(snap),
        currency: order.currency,
      }
    : null;

  return (
    <PageContainer>
      <PageHeader
        size="detail"
        className="mb-6"
        breadcrumb={
          <Link
            href="/cabin-orders"
            className="-ms-1 inline-flex min-h-11 items-center gap-1.5 rounded px-1 text-small text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ArrowRight className="size-4 ltr:rotate-180" />
            {L("العودة لطلبات الكبائن", "Back to cabin orders")}
          </Link>
        }
        title={
          <span className="flex items-center gap-2">
            <Boxes className="size-6 shrink-0 text-primary" />
            {L("طلب كابينة", "Cabin order")}
          </span>
        }
      />

      {error && (
        <ErrorState description={error} onRetry={loadOrder} />
      )}

      {!order && !error && (
        <div className="space-y-6">
          <Skeleton className="h-24 w-full rounded-md" />
          <Skeleton className="h-80 w-full rounded-md" />
        </div>
      )}

      {order && summary && (
        <div className="space-y-6">
          <Card>
            <CardContent className="grid grid-cols-2 items-center gap-4 p-4 sm:flex sm:flex-wrap sm:justify-between sm:p-5">
              <div className="min-w-0">
                <p className="text-caption text-muted-foreground">{L("رقم الطلب", "Order number")}</p>
                <p className="truncate font-mono text-small font-semibold text-foreground" dir="ltr">{order.orderNumber}</p>
              </div>
              <div className="min-w-0">
                <p className="text-caption text-muted-foreground">{L("الإجمالي", "Total")}</p>
                <p className="text-body font-semibold tabular-nums text-foreground" dir="ltr">
                  {formatCurrency(order.total, locale, order.currency)}
                </p>
              </div>
              <StatusBadge
                status={order.status}
                label={cabinStatusLabel(order.status, locale)}
                className="col-span-2 justify-self-start"
              />
            </CardContent>
          </Card>

          <CabinDepositCard order={order} onUpdated={setOrder} />

          <Card>
            <CardContent className="p-4 sm:p-5">
              <h2 className="mb-4 flex items-center gap-2 text-body font-semibold text-foreground">
                <Package className="size-4 text-primary" />
                {L("تفاصيل التصميم", "Design details")}
              </h2>
              <CabinDesignSummary data={summary} />
            </CardContent>
          </Card>

          {order.notes && (
            <Card>
              <CardContent className="p-4 sm:p-5">
                <p className="text-caption text-muted-foreground">{L("ملاحظات", "Notes")}</p>
                <p className="mt-1 text-small text-foreground">{order.notes}</p>
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </PageContainer>
  );
}

/**
 * The snapshot is frozen at order time, so both shapes exist in the wild:
 * orders placed against the old per-manufacturer catalog carry four fixed
 * `selections` slots, and ones placed since carry a `lines` array covering
 * whatever groups the standard catalog had. Old orders must keep rendering.
 */
function summaryRows(snap: any): CabinSummaryRow[] {
  if (Array.isArray(snap?.lines)) {
    return snap.lines.map((line: any) => ({
      groupCode: line.groupCode,
      groupName: line.groupName,
      groupNameAr: line.groupNameAr,
      optionName: line.optionName,
      optionNameAr: line.optionNameAr,
      amount: line.amount,
    }));
  }

  const legacy: Array<[string, string, string, any]> = [
    ["WALL_MATERIAL", "Wall material", "خامة الجدران", snap?.selections?.wall],
    ["CEILING_DESIGN", "Ceiling", "السقف", snap?.selections?.ceiling],
    ["FLOOR_MARBLE", "Floor / Marble", "الأرضية / الرخامة", snap?.selections?.floor],
    ["DOOR_STYLE", "Door style", "نمط الباب", snap?.selections?.doorStyle],
  ];

  return legacy
    .filter(([, , , selection]) => !!selection)
    .map(([groupCode, groupName, groupNameAr, selection]) => ({
      groupCode,
      groupName,
      groupNameAr,
      optionName: selection.name,
      optionNameAr: selection.nameAr,
      amount: selection.price,
    }));
}
