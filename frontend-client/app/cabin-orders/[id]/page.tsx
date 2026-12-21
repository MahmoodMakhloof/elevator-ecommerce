"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Boxes, Package, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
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
import { CabinDeliveryCard } from "@/components/cabin/CabinDeliveryCard";
import { WalletPayCard } from "@/components/orders/WalletPayCard";
import { cabinStatusLabel, cabinStatusVariant } from "@/lib/cabin/status";
import { CABIN_FLOORS, cabinFloor, cabinNeedsInstaller } from "@/lib/cabin/floors";
import { offerRequestHref } from "@/lib/services/offer-request";
import { FloorIndicator } from "@/components/v2/FloorIndicator";
import type { CabinOrder } from "@/lib/cabin/types";
import type { DoorPlacement } from "@/lib/cabin/geometry";
import { formatCurrency } from "@/lib/utils";
import { PayDeadline } from "@/components/v10/PayDeadline";
import { CabinCancel, CabinRemainingCard, CabinShippingCard } from "@/components/v10/CabinOrderExtras";
import { supportHref } from "@/lib/support-ref";
import { useV10 } from "@/lib/i18n/v10";
import { Headphones } from "lucide-react";

export default function CabinOrderPage() {
  const params = useParams();
  const id = params?.id as string;
  const { locale } = useI18n();
  const { ready } = useRequireAuth();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const v10 = useV10();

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

  const st = order
    ? {
        label: cabinStatusLabel(order.status, locale),
        variant: cabinStatusVariant(order.status),
      }
    : null;

  return (
    <div className="container mx-auto max-w-4xl px-3 sm:px-5 lg:px-8 py-7 lg:py-14">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-foreground">
          <Boxes className="size-6 text-primary" />
          {L("طلب كابينة", "Cabin order")}
        </h1>
        <Button asChild variant="ghost" size="sm">
          <Link href="/orders">
            <ArrowLeft className="size-4 rtl:rotate-180" />
            {L("طلباتي", "My orders")}
          </Link>
        </Button>
      </div>

      {error && (
        <ErrorState description={error} onRetry={loadOrder} />
      )}

      {!order && !error && <Skeleton className="h-80 w-full rounded-xl" />}

      {order && summary && (
        <div className="space-y-4">
          <Card>
            <CardContent className="flex flex-wrap items-center justify-between gap-3 p-5">
              <div>
                <p className="text-xs text-muted-foreground">{L("رقم الطلب", "Order number")}</p>
                <p className="font-mono text-sm font-semibold text-foreground" dir="ltr">{order.orderNumber}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">{L("الإجمالي", "Total")}</p>
                <p className="text-sm font-semibold text-foreground" dir="ltr">
                  {formatCurrency(order.total, locale, order.currency)}
                </p>
              </div>
              {st && <Badge variant={st.variant}>{st.label}</Badge>}
              {cabinFloor(order) != null && (
                <FloorIndicator
                  current={cabinFloor(order) as number}
                  floors={CABIN_FLOORS as unknown as { ar: string; en: string }[]}
                  label={L("مراحل الطلب", "Order progress")}
                  className="mt-2 basis-full"
                />
              )}
            </CardContent>
          </Card>

          {order.status === "CANCELLED" && (
            <p role="status" className="m-0 rounded-md bg-destructive-soft px-4 py-3 text-sm text-destructive">
              {v10.cabin.cancelledNote}
              {order.cancellationReason ? ` ${order.cancellationReason}` : ""}
            </p>
          )}
          {order.status !== "CANCELLED" && order.depositStatus === "PENDING" && <PayDeadline dueAt={order.paymentDueAt} />}
          <CabinShippingCard order={order} />
          <CabinRemainingCard order={order} />

          {order.status !== "CANCELLED" && (order.depositStatus === "PENDING" || order.depositStatus === "RECEIPT_SUBMITTED") && (
            <WalletPayCard
              due={Math.max(0, Number(order.depositAmount) - Number(order.walletPaidAmount ?? 0))}
              walletPaid={Number(order.walletPaidAmount ?? 0)}
              underReview={order.depositStatus === "RECEIPT_SUBMITTED"}
              pay={(key) => apiClient.payCabinDepositFromWallet(order.id, key)}
              onDone={loadOrder}
            />
          )}
          <CabinDepositCard order={order} onUpdated={setOrder} />
          <CabinDeliveryCard orderId={order.id} status={order.status} onChanged={loadOrder} />

          {/* The factory's job ends at delivery; the customer's own
              technician or company installs the cabin (owner, 2026-12-06). */}
          {cabinNeedsInstaller(order.status) && (
            <Card>
              <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-md bg-action-soft text-action-text">
                    <Wrench className="size-5" strokeWidth={1.75} aria-hidden />
                  </span>
                  <div>
                    <h2 className="text-[15px] font-semibold text-foreground">{L("تركيب الكابينة", "Installing the cabin")}</h2>
                    <p className="mt-1 text-[13px] leading-relaxed text-text-muted">
                      {L(
                        "يصنّع المصنع الكابينة ويشحنها، ويركّبها فنيّك أو شركتك بعد الاستلام. ليس لديك فني؟ اطلب عروضًا من فنيين وشركات تركيب موثّقين.",
                        "The factory builds and ships the cabin; your technician or company installs it on delivery. No technician? Get offers from verified installers.",
                      )}
                    </p>
                  </div>
                </div>
                <Button asChild variant="outline" size="lg" className="w-full shrink-0 sm:w-auto">
                  <Link href={offerRequestHref("installation", { title: L("تركيب كابينة مصعد", "Installing an elevator cabin") })}>
                    {L("اطلب فنيًّا أو شركة للتركيب", "Request an installer")}
                    <ArrowRight className="size-4 rtl:rotate-180" aria-hidden />
                  </Link>
                </Button>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardContent className="p-5">
              <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-foreground">
                <Package className="size-4 text-primary" />
                {L("تفاصيل التصميم", "Design details")}
              </div>
              <CabinDesignSummary data={summary} />
            </CardContent>
          </Card>

          <div className="flex flex-col gap-1">
            <Link
              href={supportHref("CABIN_ORDER", order.id, order.orderNumber)}
              className="focus-ring flex min-h-11 items-center justify-center gap-2 rounded-md text-sm font-semibold text-action-text"
            >
              <Headphones aria-hidden className="size-4" strokeWidth={1.75} />
              {v10.support.contact}
            </Link>
            <CabinCancel order={order} onCancelled={setOrder} />
          </div>

          {order.notes && (
            <Card>
              <CardContent className="p-5">
                <p className="text-xs text-muted-foreground">{L("ملاحظات", "Notes")}</p>
                <p className="mt-1 text-sm text-foreground">{order.notes}</p>
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </div>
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
