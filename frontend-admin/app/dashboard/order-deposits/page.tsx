"use client";

import { isAxiosError } from "axios";import { useEffect, useState } from "react";
import { apiClient } from "@/lib/api/client";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
export default function OrderDepositsPage() {
  const [orders, setOrders] = useState<any[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const load = async () => {
    try {
      setOrders(await apiClient.getOrderDeposits());
    } catch {
      toast.error("تعذر تحميل العربون");
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    void load();
  }, []);
  const settle = async (id: string, action: "CONFIRM" | "WAIVE" | "REJECT") => {
    const reason =
      action === "REJECT" ? prompt("سبب رفض الإيصال")?.trim() : undefined;
    if (action === "REJECT" && !reason) return;
    if (
      action !== "REJECT" &&
      !confirm(
        action === "CONFIRM"
          ? "تم التحقق من وصول المبلغ إلى حساب المنصة؟"
          : "إعفاء الطلب من العربون وبدء التنفيذ؟",
      )
    )
      return;
    setBusy(id);
    try {
      const result = await apiClient.settleOrderDeposit(id, action, reason);
      // Say whether a trader actually has the order — confirming the money
      // doesn't guarantee someone could take it.
      const f = result?.fulfillment;
      if (!f || action === "REJECT" || (f.status !== "FAILED" && !f.awaitingAssignment)) {
        toast.success(action === "REJECT" ? "تم رفض الإيصال" : f?.status === "ASSIGNED" ? "تم التأكيد والطلب اتسند لتاجر" : "تم تحديث الطلب");
      } else if (f.status === "FAILED") {
        toast.error(`العربون اتأكد بس الإسناد فشل: ${f.error ?? ""} — افتح الطلب واسنده يدويًا`, { duration: 8000 });
      } else {
        toast(`العربون اتأكد، بس ${f.awaitingAssignment} طلب فرعي بانتظار إسناد (مفيش تاجر متاح). افتح الطلب واسنده يدويًا.`, { icon: "⚠️", duration: 8000 });
      }
      await load();
    } catch (error) {
      toast.error((isAxiosError(error) && error.response?.data?.message) || "تعذر تحديث الطلب");
    } finally {
      setBusy(null);
    }
  };
  return (
    <div dir="rtl" className="space-y-4">
      <h1 className="text-2xl font-bold">عربون طلبات الأصناف</h1>
      {loading ? (
        <p>جاري التحميل...</p>
      ) : orders.length === 0 ? (
        <p>لا توجد طلبات بانتظار تأكيد العربون</p>
      ) : (
        orders.map((order) => (
          <div key={order.id} className="rounded-lg border p-5 space-y-3">
            <h2 className="font-bold">
              {order.orderNumber} — {order.user?.name}
            </h2>
            <p>
              العربون المطلوب:{" "}
              {Number(order.depositAmount).toLocaleString("ar-EG", {
                maximumFractionDigits: 0,
              })}{" "}
              ج
            </p>
            <p>
              {order.depositStatus === "RECEIPT_SUBMITTED"
                ? "إيصال مرسل — يحتاج مراجعة"
                : "بانتظار إرسال الإيصال"}
            </p>
            {order.paymentReceiptUrl && (
              <a
                href={order.paymentReceiptUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-600 underline"
              >
                عرض إيصال التحويل
              </a>
            )}
            {order.paymentReceiptRef && (
              <p>مرجع التحويل: {order.paymentReceiptRef}</p>
            )}
            <div className="flex flex-wrap gap-2">
              <Button
                disabled={busy === order.id}
                onClick={() => settle(order.id, "CONFIRM")}
              >
                تأكيد استلام العربون
              </Button>
              <Button
                variant="outline"
                disabled={busy === order.id}
                onClick={() => settle(order.id, "WAIVE")}
              >
                إعفاء من العربون
              </Button>
              {order.depositStatus === "RECEIPT_SUBMITTED" && (
                <Button
                  variant="destructive"
                  disabled={busy === order.id}
                  onClick={() => settle(order.id, "REJECT")}
                >
                  رفض الإيصال
                </Button>
              )}
            </div>
          </div>
        ))
      )}
    </div>
  );
}
