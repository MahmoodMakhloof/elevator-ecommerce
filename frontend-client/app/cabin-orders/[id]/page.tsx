"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Boxes, Package } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useI18n } from "@/lib/i18n";
import { useAuthStore } from "@/lib/store/auth.store";
import { apiClient } from "@/lib/api/client";
import { CabinDesignSummary, type CabinSummaryData } from "@/components/cabin/CabinDesignSummary";
import type { CabinOrder } from "@/lib/cabin/types";
import type { DoorPlacement } from "@/lib/cabin/geometry";

const STATUS: Record<string, { ar: string; en: string; variant: "default" | "success" | "warning" | "destructive" }> = {
  PENDING: { ar: "قيد الانتظار", en: "Pending", variant: "warning" },
  CONFIRMED: { ar: "مؤكد", en: "Confirmed", variant: "default" },
  SHIPPED: { ar: "تم الشحن", en: "Shipped", variant: "default" },
  DELIVERED: { ar: "تم التسليم", en: "Delivered", variant: "success" },
  CANCELLED: { ar: "ملغي", en: "Cancelled", variant: "destructive" },
};

export default function CabinOrderPage() {
  const params = useParams();
  const router = useRouter();
  const id = params?.id as string;
  const { locale } = useI18n();
  const { user } = useAuthStore();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  const [order, setOrder] = useState<CabinOrder | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) {
      router.push(`/login?redirect=${encodeURIComponent(`/cabin-orders/${id ?? ""}`)}`);
      return;
    }
    if (!id) return;
    apiClient
      .getCabinOrder(id)
      .then(setOrder)
      .catch((e) => setError(e?.response?.data?.message || L("تعذّر تحميل الطلب", "Failed to load order")));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, user, router]);

  if (!user) return null;

  const snap = order?.configSnapshot ?? {};
  const summary: CabinSummaryData | null = order
    ? {
        dimensions: snap.dimensions ?? { widthMm: 0, depthMm: 0, heightMm: 0 },
        doors: ((snap.doorPlacements ?? []) as any[]).map((d, i) => ({ id: `d-${i}`, ...d })) as DoorPlacement[],
        selections: snap.selections,
        currency: order.currency,
      }
    : null;

  const st = order ? STATUS[order.status] ?? { ar: order.status, en: order.status, variant: "default" as const } : null;

  return (
    <div className="container mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 py-10 lg:py-14">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="flex items-center gap-2 text-2xl font-bold text-foreground">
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
        <Card className="border-destructive/30 bg-destructive-soft">
          <CardContent className="p-5 text-sm text-destructive">{error}</CardContent>
        </Card>
      )}

      {!order && !error && <Skeleton className="h-80 w-full rounded-xl" />}

      {order && summary && (
        <div className="space-y-6">
          <Card>
            <CardContent className="flex flex-wrap items-center justify-between gap-3 p-5">
              <div>
                <p className="text-xs text-muted-foreground">{L("رقم الطلب", "Order number")}</p>
                <p className="font-mono text-sm font-semibold text-foreground" dir="ltr">{order.orderNumber}</p>
              </div>
              {order.manufacturer && (
                <div>
                  <p className="text-xs text-muted-foreground">{L("المُصنّع", "Manufacturer")}</p>
                  <p className="text-sm font-medium text-foreground">{order.manufacturer.companyName}</p>
                </div>
              )}
              <div>
                <p className="text-xs text-muted-foreground">{L("الإجمالي", "Total")}</p>
                <p className="text-sm font-semibold text-foreground" dir="ltr">
                  {order.total.toLocaleString()} {order.currency}
                </p>
              </div>
              {st && <Badge variant={st.variant}>{L(st.ar, st.en)}</Badge>}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-5">
              <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-foreground">
                <Package className="size-4 text-primary" />
                {L("تفاصيل التصميم", "Design details")}
              </div>
              <CabinDesignSummary data={summary} />
            </CardContent>
          </Card>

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
