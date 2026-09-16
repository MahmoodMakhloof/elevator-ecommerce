"use client";

import { arabicLabel } from "@/lib/i18n";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Boxes, ChevronRight, Loader2, Wallet, AlertTriangle, Clock } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { apiClient } from "@/lib/api/client";
import { toast } from "react-hot-toast";

const STATUSES = ["", "PENDING", "CONFIRMED", "SHIPPED", "DELIVERED", "CANCELLED"];

const badgeVariant: Record<string, "default" | "secondary" | "outline" | "destructive"> = {
  PENDING: "secondary",
  CONFIRMED: "default",
  SHIPPED: "default",
  DELIVERED: "default",
  CANCELLED: "destructive",
};

const depositBadgeClass: Record<string, string> = {
  PENDING: "bg-amber-100 text-amber-800 border-amber-300",
  RECEIPT_SUBMITTED: "bg-blue-100 text-blue-800 border-blue-300",
  CONFIRMED: "bg-green-100 text-green-800 border-green-300",
  SETTLED: "bg-emerald-100 text-emerald-800 border-emerald-300",
  REFUNDED: "bg-sky-100 text-sky-800 border-sky-300",
  FORFEITED: "bg-rose-100 text-rose-800 border-rose-300",
  WAIVED: "bg-gray-100 text-gray-600 border-gray-300",
  NOT_REQUIRED: "text-muted-foreground",
};

const depositLabel: Record<string, string> = {
  PENDING: "بانتظار التحويل",
  RECEIPT_SUBMITTED: "إيصال بانتظار المراجعة",
  CONFIRMED: "محفوظ (Escrow)",
  SETTLED: "تمت التسوية",
  REFUNDED: "تم الرد",
  FORFEITED: "تحويل للمصنع",
  WAIVED: "معفى",
  NOT_REQUIRED: "لا يوجد عربون",
};

const assignmentLabel: Record<string, string> = {
  NOT_STARTED: "لسه ماتعرضش على مصانع",
  OFFERING: "معروض على مصنع",
  ASSIGNED: "مسند لمصنع",
  ESCALATED: "كل المصانع رفضت",
};

const assignmentClass: Record<string, string> = {
  NOT_STARTED: "text-muted-foreground",
  OFFERING: "bg-blue-100 text-blue-800 border-blue-300",
  ASSIGNED: "bg-green-100 text-green-800 border-green-300",
  ESCALATED: "bg-rose-100 text-rose-800 border-rose-300",
};

/**
 * Orders nobody took. The chain has run out, so these sit still until a human
 * assigns one by hand — the one state in this flow that cannot resolve itself.
 */
function EscalationQueue({ orders }: { orders: any[] | null }) {
  const escalated = (orders ?? []).filter((o) => o.assignmentState === "ESCALATED");
  if (escalated.length === 0) return null;

  return (
    <Card className="border-rose-300 bg-rose-50/60 p-4 dark:bg-rose-950/20">
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-rose-900 dark:text-rose-200">
            {escalated.length} طلب محتاج إسناد يدوي
          </p>
          <p className="mt-0.5 text-sm text-rose-800/80 dark:text-rose-300/80">
            كل المصانع المرشحة رفضت أو مردّتش. العميل دفع وبيستنى — الطلب مش هيتحرك من غير تدخل.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {escalated.map((o) => (
              <Link
                key={o.id}
                href={`/dashboard/cabin-orders/${o.id}`}
                className="rounded-md border border-rose-300 bg-background px-3 py-1.5 font-mono text-xs font-semibold hover:bg-muted"
                dir="ltr"
              >
                {o.orderNumber}
              </Link>
            ))}
          </div>
        </div>
      </div>
    </Card>
  );
}

export default function AdminCabinOrdersPage() {
  const [orders, setOrders] = useState<any[] | null>(null);
  const [status, setStatus] = useState("");
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [waiveTarget, setWaiveTarget] = useState<any | null>(null);

  const loadOrders = useCallback(() => {
    apiClient
      .get("/admin/cabin/orders", { params: status ? { status } : {} })
      .then((d: any) => setOrders(d))
      .catch(() => setOrders([]));
  }, [status]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const handleConfirmDeposit = async (orderId: string) => {
    setProcessingId(orderId);
    try {
      await apiClient.confirmCabinOrderDeposit(orderId);
      toast.success("تم تأكيد العربون بنجاح");
      loadOrders();
    } catch (error: any) {
      const message =
        error.response?.data?.message || error.message || "فشل تأكيد العربون";
      toast.error(message);
    } finally {
      setProcessingId(null);
    }
  };

  const handleWaiveDeposit = async () => {
    if (!waiveTarget) return;
    const orderId = waiveTarget.id;
    setWaiveTarget(null);
    setProcessingId(orderId);
    try {
      await apiClient.waiveCabinOrderDeposit(orderId);
      toast.success("تم إعفاء العربون");
      loadOrders();
    } catch (error: any) {
      const message =
        error.response?.data?.message || error.message || "فشل إعفاء العربون";
      toast.error(message);
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Boxes className="h-6 w-6 text-primary" />
          <h1 className="text-2xl font-bold">طلبات الكبائن</h1>
        </div>
        <Link
          href="/dashboard/cabin-orders/deposits"
          className="inline-flex items-center gap-2 rounded-md border px-3 py-1.5 text-sm font-medium hover:bg-muted"
        >
          <Wallet className="h-4 w-4" /> طلبات العربون
        </Link>
      </div>

      <EscalationQueue orders={orders} />

      <div className="flex flex-wrap gap-2">
        {STATUSES.map((s) => (
          <button
            key={s || "all"}
            onClick={() => setStatus(s)}
            className={`rounded-full border px-3 py-1 text-sm ${
              status === s ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:bg-muted"
            }`}
          >
            {s || "الكل"}
          </button>
        ))}
      </div>

      {!orders && <p className="text-sm text-muted-foreground">جارٍ التحميل…</p>}
      {orders && orders.length === 0 && (
        <Card className="p-10 text-center text-sm text-muted-foreground">لا توجد طلبات كبائن.</Card>
      )}

      <div className="space-y-3">
        {orders?.map((o) => (
          <Link key={o.id} href={`/dashboard/cabin-orders/${o.id}`}>
            <Card className="flex flex-wrap items-center justify-between gap-3 p-4 transition-shadow hover:shadow-md">
              <div>
                <p className="font-mono text-sm font-semibold">{o.orderNumber}</p>
                <p className="text-xs text-muted-foreground">
                  {o.manufacturer?.companyName} → {o.user?.name} ·{" "}
                  {o.configSnapshot?.dimensions?.widthMm}×{o.configSnapshot?.dimensions?.depthMm}×
                  {o.configSnapshot?.dimensions?.heightMm} مم
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                {o.depositStatus && (
                  <div className="flex items-center gap-2">
                    {o.depositStatus !== "NOT_REQUIRED" && (
                      <span className="text-xs text-muted-foreground">
                        عربون {o.depositAmount?.toLocaleString("ar-EG")} {arabicLabel(o.currency)}
                      </span>
                    )}
                    <Badge
                      variant="outline"
                      className={depositBadgeClass[o.depositStatus] ?? ""}
                    >
                      {depositLabel[o.depositStatus] ?? o.depositStatus}
                    </Badge>
                  </div>
                )}
                {(o.depositStatus === "PENDING" ||
                  o.depositStatus === "RECEIPT_SUBMITTED") && (
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      disabled={processingId === o.id}
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        handleConfirmDeposit(o.id);
                      }}
                    >
                      {processingId === o.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        "تأكيد العربون"
                      )}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={processingId === o.id}
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setWaiveTarget(o);
                      }}
                    >
                      إعفاء
                    </Button>
                  </div>
                )}
                <span className="text-sm font-semibold">
                  {o.total?.toLocaleString("ar-EG")} {arabicLabel(o.currency)}
                </span>
                {o.assignmentState && o.assignmentState !== "ASSIGNED" && (
                  <Badge variant="outline" className={assignmentClass[o.assignmentState] ?? ""}>
                    {o.assignmentState === "OFFERING" && <Clock className="h-3 w-3" />}
                    {assignmentLabel[o.assignmentState] ?? o.assignmentState}
                  </Badge>
                )}
                <Badge variant={badgeVariant[o.status] ?? "secondary"}>{arabicLabel(o.status)}</Badge>
                <ChevronRight className="h-4 w-4 text-muted-foreground rtl:rotate-180" />
              </div>
            </Card>
          </Link>
        ))}
      </div>

      <AlertDialog
        open={!!waiveTarget}
        onOpenChange={(open) => {
          if (!open) setWaiveTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>إعفاء من العربون؟</AlertDialogTitle>
            <AlertDialogDescription>
              سيتم إعفاء الطلب {waiveTarget?.orderNumber} من عربون{" "}
              {waiveTarget?.depositAmount?.toLocaleString("ar-EG")}{" "}
              {arabicLabel(waiveTarget?.currency)}. لا يمكن التراجع عن هذا الإجراء.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>إلغاء</AlertDialogCancel>
            <AlertDialogAction onClick={handleWaiveDeposit}>
              تأكيد الإعفاء
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
