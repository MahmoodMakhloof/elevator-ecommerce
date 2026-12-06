"use client";

import { Fragment, useEffect, useState } from "react";
import { ChevronLeft, History, Map as MapIcon } from "lucide-react";
import { apiClient, OrderTimeline, OrderTimelineEvent } from "@/lib/api/client";
import { arabicLabel } from "@/lib/i18n";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { LoadingState } from "@/components/admin/loading-state";

const ACTOR_LABEL: Record<OrderTimelineEvent["actor"]["kind"], string> = {
  ADMIN: "الأدمن",
  CUSTOMER: "العميل",
  TRADER: "التاجر",
  SYSTEM: "النظام",
};

const ACTOR_COLOR: Record<OrderTimelineEvent["actor"]["kind"], string> = {
  ADMIN: "bg-purple-100 text-purple-800 border-purple-300",
  CUSTOMER: "bg-sky-100 text-sky-800 border-sky-300",
  TRADER: "bg-amber-100 text-amber-800 border-amber-300",
  SYSTEM: "bg-gray-100 text-gray-700 border-gray-300",
};

/** Colour of a status step on the journey map. */
const stepColor = (status: string) => {
  switch (status) {
    case "DELIVERED":
    case "CASH_RECEIVED":
      return "bg-green-100 text-green-800 border-green-400";
    case "SHIPPED":
      return "bg-orange-100 text-orange-800 border-orange-400";
    case "DELIVERY_FAILED":
    case "CANCELLED":
    case "REJECTED":
      return "bg-red-100 text-red-800 border-red-400";
    case "ASSIGNED":
    case "ACCEPTED":
    case "PROCESSING":
      return "bg-blue-100 text-blue-800 border-blue-400";
    default:
      return "bg-gray-100 text-gray-800 border-gray-300";
  }
};

const shortId = (id?: string) => (id ? `#${id.slice(0, 8)}` : "");
const money = (v: unknown) => (typeof v === "number" || typeof v === "string" ? `${Math.round(Number(v))} ج` : "");

/** One sentence per event, in the admin's words. */
function describe(e: OrderTimelineEvent): string {
  const sub = shortId(e.subOrderId);
  switch (e.kind) {
    case "ORDER_PLACED":
      return "العميل عمل الطلب";
    case "DEPOSIT_REQUIRED":
      return `الطلب محتاج عربون ${money(e.details?.depositAmount)} قبل ما يتبعت لتاجر`;
    case "PAYMENT_RECEIPT_SUBMITTED":
      return "العميل رفع إيصال الدفع";
    case "PAYMENT_RECEIPT_REJECTED":
      return "الإيصال اترفض";
    case "DEPOSIT_CONFIRMED":
      return `تأكيد استلام العربون ${money(e.details?.depositAmount)}`;
    case "DEPOSIT_WAIVED":
      return "الإعفاء من العربون";
    case "ORDER_STATUS":
      return `حالة الطلب: ${arabicLabel(e.fromStatus ?? "")} ← ${arabicLabel(e.toStatus ?? "")}`;
    case "SUB_ORDER_CREATED":
      return `تم إنشاء الطلب الفرعي ${sub}`;
    case "SUB_ORDER_ASSIGNED":
      return `${sub} اتسند لـ ${e.traderName ?? "تاجر"}${e.details?.mode === "manual" ? " (يدوي)" : ""}`;
    case "SUB_ORDER_REASSIGNED":
      return `${sub} اتنقل من ${e.fromTraderName ?? "تاجر"} لـ ${e.toTraderName ?? "تاجر"}`;
    case "SUB_ORDER_UNASSIGNED":
      return `${sub} اتشال من ${e.traderName ?? "التاجر"} ورجع بانتظار إسناد`;
    case "SUB_ORDER_REJECTED":
      return `${e.traderName ?? "التاجر"} رفض ${sub}`;
    case "SUB_ORDER_STATUS":
      return `${sub}: ${arabicLabel(e.fromStatus ?? "")} ← ${arabicLabel(e.toStatus ?? "")}`;
    default:
      return e.kind;
  }
}

function JourneyPath({ steps }: { steps: Array<{ status: string; at?: string; traderName?: string }> }) {
  return (
    <div className="overflow-x-auto pb-2">
      <div className="flex items-center gap-1 w-max">
        {steps.map((step, i) => (
          <Fragment key={i}>
            {i > 0 && <ChevronLeft className="h-4 w-4 shrink-0 text-muted-foreground" />}
            <div className={`rounded-md border px-2.5 py-1.5 text-xs text-center min-w-[88px] ${stepColor(step.status)}`}>
              <div className="font-semibold">{arabicLabel(step.status)}</div>
              {step.traderName && <div className="opacity-80 truncate max-w-[120px]">{step.traderName}</div>}
              {step.at && (
                <div className="opacity-60">
                  {new Date(step.at).toLocaleString("ar-EG-u-nu-latn", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                </div>
              )}
            </div>
          </Fragment>
        ))}
      </div>
    </div>
  );
}

/** Order history (who did what and why) and the path each part took. */
export function OrderTimelineCard({ orderId, refreshKey }: { orderId: string; refreshKey: number }) {
  const [timeline, setTimeline] = useState<OrderTimeline | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    apiClient
      .getOrderTimeline(orderId)
      .then((t) => {
        if (!active) return;
        setTimeline(t);
        setFailed(false);
      })
      .catch(() => active && setFailed(true));
    return () => {
      active = false;
    };
  }, [orderId, refreshKey]);

  if (failed) {
    return (
      <Card>
        <CardContent className="py-6 text-sm text-muted-foreground">تعذر تحميل تاريخ الطلب.</CardContent>
      </Card>
    );
  }
  if (!timeline) {
    return (
      <Card>
        <CardContent className="py-6">
          <LoadingState variant="list" count={3} />
        </CardContent>
      </Card>
    );
  }

  const events = [...timeline.events].reverse(); // newest first

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <MapIcon className="h-5 w-5" />
            خريطة الطلب
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="space-y-2">
            <p className="text-sm font-medium">الطلب</p>
            <JourneyPath steps={timeline.journeys.order.map((status) => ({ status }))} />
          </div>
          {timeline.journeys.subOrders.map((sub) => (
            <div key={sub.subOrderId} className="space-y-2">
              <p className="text-sm font-medium">
                الطلب الفرعي {shortId(sub.subOrderId)}
                {sub.traderName && <span className="text-muted-foreground font-normal"> — {sub.traderName}</span>}
              </p>
              <JourneyPath steps={sub.path} />
            </div>
          ))}
          {timeline.journeys.subOrders.length === 0 && (
            <p className="text-sm text-muted-foreground">لا توجد طلبات فرعية بعد.</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <History className="h-5 w-5" />
            تاريخ الطلب ({events.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ol className="relative border-s ms-2 space-y-4 max-h-[520px] overflow-y-auto pe-2">
            {events.map((e, i) => (
              <li key={i} className="ms-4">
                <span className="absolute -start-1.5 mt-1.5 h-3 w-3 rounded-full border border-white bg-gray-300" />
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline" className={ACTOR_COLOR[e.actor.kind]}>
                    {ACTOR_LABEL[e.actor.kind]}
                    {e.actor.name ? `: ${e.actor.name}` : ""}
                  </Badge>
                  <time className="text-xs text-muted-foreground">
                    {new Date(e.at).toLocaleString("ar-EG-u-nu-latn", { dateStyle: "medium", timeStyle: "short" })}
                  </time>
                </div>
                <p className="text-sm mt-1">{describe(e)}</p>
                {e.reason && (
                  <p className="text-xs text-muted-foreground mt-0.5">السبب: {arabicLabel(e.reason)}</p>
                )}
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>
    </div>
  );
}
