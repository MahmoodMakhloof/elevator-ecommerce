"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ClipboardList, ChevronRight } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useI18n } from "@/lib/i18n";
import { apiClient } from "@/lib/api/client";
import { RoleGate } from "@/components/RoleGate";

const STATUSES = ["", "PENDING", "CONFIRMED", "SHIPPED", "DELIVERED", "CANCELLED"];

const statusBadge: Record<string, "default" | "secondary" | "outline" | "destructive"> = {
  PENDING: "secondary",
  CONFIRMED: "default",
  SHIPPED: "default",
  DELIVERED: "default",
  CANCELLED: "destructive",
};

export default function CabinOrdersPage() {
  return (
    <RoleGate allow={["CABIN_MANUFACTURER"]}>
      <Inner />
    </RoleGate>
  );
}

function Inner() {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const [orders, setOrders] = useState<any[] | null>(null);
  const [filter, setFilter] = useState("");

  useEffect(() => {
    apiClient.getCabinOrders(filter || undefined).then(setOrders).catch(() => setOrders([]));
  }, [filter]);

  const label = (s: string) =>
    ({
      PENDING: L("قيد الانتظار", "Pending"),
      CONFIRMED: L("مؤكد", "Confirmed"),
      SHIPPED: L("تم الشحن", "Shipped"),
      DELIVERED: L("تم التسليم", "Delivered"),
      CANCELLED: L("ملغي", "Cancelled"),
    }[s] ?? s);

  const depositBadge = (o: any) => {
    if (!o.depositStatus || o.depositStatus === "NOT_REQUIRED") return null;
    const amount = (o.depositAmount ?? 0).toLocaleString();
    const cls: Record<string, string> = {
      PENDING: "border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-400",
      RECEIPT_SUBMITTED: "border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-400",
      CONFIRMED: "border-green-300 bg-green-50 text-green-700 dark:border-green-800 dark:bg-green-950/30 dark:text-green-400",
      SETTLED: "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-400",
      REFUNDED: "border-blue-300 bg-blue-50 text-blue-700 dark:border-blue-800 dark:bg-blue-950/30 dark:text-blue-400",
      FORFEITED: "border-red-300 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/30 dark:text-red-400",
      WAIVED: "border-gray-300 bg-gray-50 text-gray-600 dark:border-gray-700 dark:bg-gray-900/30 dark:text-gray-400",
    };
    const txt: Record<string, string> = {
      PENDING: L("بانتظار العربون", "Deposit pending"),
      RECEIPT_SUBMITTED: L("بانتظار مراجعة المنصة", "Awaiting review"),
      CONFIRMED: L("محجوز لدى المنصة", "Deposit held"),
      SETTLED: L("تمت التسوية", "Settled"),
      REFUNDED: L("تم الاسترداد", "Refunded"),
      FORFEITED: L("مصادَر", "Forfeited"),
      WAIVED: L("عربون معفى", "Deposit waived"),
    };
    return (
      <Badge variant="outline" className={cls[o.depositStatus] ?? ""}>
        <span dir="ltr">{amount}</span>
        <span className="mx-1">·</span>
        {txt[o.depositStatus] ?? o.depositStatus}
      </Badge>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <ClipboardList className="h-6 w-6 text-primary" />
        <h1 className="text-2xl font-bold">{L("طلبات الكابينة", "Cabin Orders")}</h1>
      </div>

      <div className="flex flex-wrap gap-2">
        {STATUSES.map((s) => (
          <button
            key={s || "all"}
            onClick={() => setFilter(s)}
            className={`rounded-full border px-3 py-1 text-sm ${
              filter === s ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:bg-muted"
            }`}
          >
            {s ? label(s) : L("الكل", "All")}
          </button>
        ))}
      </div>

      {!orders && <p className="text-sm text-muted-foreground">{L("جارٍ التحميل…", "Loading…")}</p>}
      {orders && orders.length === 0 && (
        <Card className="p-10 text-center text-sm text-muted-foreground">
          {L("لا توجد طلبات.", "No orders.")}
        </Card>
      )}

      <div className="space-y-3">
        {orders?.map((o) => (
          <Link key={o.id} href={`/dashboard/cabin-orders/${o.id}`}>
            <Card className="flex items-center justify-between p-4 transition-shadow hover:shadow-md">
              <div>
                <p className="font-mono text-sm font-semibold" dir="ltr">{o.orderNumber}</p>
                <p className="text-xs text-muted-foreground">
                  {o.user?.name} ·{" "}
                  <span dir="ltr">
                    {o.configSnapshot?.dimensions?.widthMm}×{o.configSnapshot?.dimensions?.depthMm}×
                    {o.configSnapshot?.dimensions?.heightMm} mm
                  </span>
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-sm font-semibold" dir="ltr">
                  {o.total?.toLocaleString()} {o.currency}
                </span>
                {depositBadge(o)}
                <Badge variant={statusBadge[o.status] ?? "secondary"}>{label(o.status)}</Badge>
                <ChevronRight className="h-4 w-4 text-muted-foreground rtl:rotate-180" />
              </div>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
