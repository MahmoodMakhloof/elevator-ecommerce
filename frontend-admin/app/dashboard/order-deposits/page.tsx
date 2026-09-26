"use client";

import { isAxiosError } from "axios";import { useEffect, useState } from "react";
import { apiClient } from "@/lib/api/client";
import { toast } from "react-hot-toast";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { depositTag, waiveWarning } from "@/lib/orders/payment-label";

type DepositAction = "CONFIRM" | "WAIVE" | "REJECT";

interface DepositOrder {
  id: string;
  orderNumber?: string;
  depositAmount?: number | string | null;
  depositPercent?: number | string | null;
  depositStatus?: string;
  paymentReceiptUrl?: string | null;
  paymentReceiptRef?: string | null;
  user?: { name?: string | null } | null;
}

const ACTION_COPY: Record<
  DepositAction,
  { title: string; description: string; confirm: string; needsReason?: boolean }
> = {
  CONFIRM: {
    title: "تأكيد استلام العربون",
    description:
      "أكّد فقط بعد ما تتحقق إن المبلغ وصل فعلاً لحساب المنصة. الطلب هيتحول للتنفيذ بعد التأكيد.",
    confirm: "تأكيد الاستلام",
  },
  WAIVE: {
    title: "إعفاء الطلب من العربون",
    description:
      "الطلب هيبدأ التنفيذ من غير ما يدفع العميل عربون. الإجراء ده مالوش رجعة.",
    confirm: "إعفاء وبدء التنفيذ",
  },
  REJECT: {
    title: "رفض إيصال التحويل",
    description:
      "العميل هيتبلغ بسبب الرفض عشان يبعت إيصال صحيح. اكتب السبب بوضوح.",
    confirm: "رفض الإيصال",
    needsReason: true,
  },
};

const money = (value: unknown) =>
  Number(value ?? 0).toLocaleString("ar-EG", { maximumFractionDigits: 0 });

export default function OrderDepositsPage() {
  const [orders, setOrders] = useState<DepositOrder[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  // The styled confirmation the rest of the app uses, instead of window.confirm
  // / window.prompt: money is moving, so the admin sees exactly which order and
  // how much before committing.
  const [pending, setPending] = useState<{ order: DepositOrder; action: DepositAction } | null>(null);
  const [reason, setReason] = useState("");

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

  const ask = (order: DepositOrder, action: DepositAction) => {
    setReason("");
    setPending({ order, action });
  };

  const settle = async () => {
    if (!pending) return;
    const { order, action } = pending;
    const copy = ACTION_COPY[action];
    const trimmed = reason.trim();
    if (copy.needsReason && !trimmed) {
      toast.error("اكتب سبب رفض الإيصال");
      return;
    }
    setBusy(order.id);
    try {
      const result = await apiClient.settleOrderDeposit(order.id, action, copy.needsReason ? trimmed : undefined);
      setPending(null);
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

  const copy = pending ? ACTION_COPY[pending.action] : null;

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
              {depositTag(order)}: {money(order.depositAmount)} ج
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
              <Button disabled={busy === order.id} onClick={() => ask(order, "CONFIRM")}>
                تأكيد استلام العربون
              </Button>
              <Button
                variant="outline"
                disabled={busy === order.id}
                onClick={() => ask(order, "WAIVE")}
              >
                إعفاء من العربون
              </Button>
              {order.depositStatus === "RECEIPT_SUBMITTED" && (
                <Button
                  variant="destructive"
                  disabled={busy === order.id}
                  onClick={() => ask(order, "REJECT")}
                >
                  رفض الإيصال
                </Button>
              )}
            </div>
          </div>
        ))
      )}

      <Dialog open={!!pending} onOpenChange={(open) => !open && setPending(null)}>
        <DialogContent>
          {pending && copy && (
            <>
              <DialogHeader>
                <DialogTitle>{copy.title}</DialogTitle>
                <DialogDescription>{copy.description}</DialogDescription>
              </DialogHeader>
              {pending.action === "WAIVE" && waiveWarning(pending.order) && (
                <p className="rounded-md border border-amber-300 bg-amber-50 p-2 text-sm font-medium text-amber-900">
                  {waiveWarning(pending.order)}
                </p>
              )}
              <div className="grid gap-2 rounded-lg border bg-muted/30 p-3 text-sm sm:grid-cols-3">
                <div>
                  <p className="text-xs text-muted-foreground">رقم الطلب</p>
                  <p className="font-semibold">{pending.order.orderNumber}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">العميل</p>
                  <p className="font-semibold">{pending.order.user?.name ?? "غير متاح"}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">{depositTag(pending.order)}</p>
                  <p className="font-semibold">{money(pending.order.depositAmount)} ج</p>
                </div>
              </div>
              {copy.needsReason && (
                <div className="space-y-2">
                  <Label htmlFor="deposit-reason">سبب رفض الإيصال *</Label>
                  <Textarea
                    id="deposit-reason"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="مثلاً: الإيصال غير واضح أو المبلغ أقل من المطلوب"
                  />
                </div>
              )}
              <DialogFooter>
                <Button
                  variant="outline"
                  onClick={() => setPending(null)}
                  disabled={busy === pending.order.id}
                >
                  إلغاء
                </Button>
                <Button
                  variant={pending.action === "REJECT" ? "destructive" : "default"}
                  onClick={settle}
                  disabled={busy === pending.order.id}
                >
                  {busy === pending.order.id ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    copy.confirm
                  )}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
