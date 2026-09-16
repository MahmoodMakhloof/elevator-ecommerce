"use client";

import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { apiClient } from "@/lib/api/client";
import { arabicErrorMessage, arabicLabel } from "@/lib/i18n";
import { toast } from "react-hot-toast";
import { Loader2, ArrowLeft, User, CheckCircle, XCircle, Ban, ArrowUpRight } from "lucide-react";
import { formatCurrency, formatDate } from "@/lib/utils";

const statusColors: Record<string, string> = {
  REQUESTED: "bg-orange-500",
  UNDER_REVIEW: "bg-blue-500",
  APPROVED: "bg-green-500",
  REJECTED: "bg-red-500",
  PROCESSING: "bg-purple-500",
  COMPLETED: "bg-green-600",
  CANCELLED: "bg-gray-500",
};

const REFUND_METHODS = ["WALLET", "BANK_TRANSFER", "INSTAPAY", "CASH"];
const NEEDS_REFERENCE = ["BANK_TRANSFER", "INSTAPAY"];

/** Forward moves an admin can push for a stuck return (the supplier normally does these). */
const FORWARD_LABELS: Record<string, string> = {
  UNDER_REVIEW: "نقل إلى قيد المراجعة",
  APPROVED: "الموافقة بدلًا من المورد",
  PROCESSING: "تأكيد استلام المنتجات",
};

export default function ReturnDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;
  const [ret, setRet] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [notes, setNotes] = useState("");
  const [refundMethod, setRefundMethod] = useState("WALLET");
  const [refundReference, setRefundReference] = useState("");

  const fetchReturn = async () => {
    try {
      setLoading(true);
      const data = await apiClient.getAdminReturn(id);
      setRet(data);
    } catch (error: any) {
      toast.error(arabicErrorMessage(error?.response?.data?.message, error?.response?.status));
      router.push("/dashboard/returns");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (id) fetchReturn();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const changeStatus = async (status: string) => {
    if (!ret) return;
    const isRefund = status === "COMPLETED" && ret.returnType === "REFUND_ONLY";
    if (isRefund && NEEDS_REFERENCE.includes(refundMethod) && !refundReference.trim()) {
      toast.error("أدخل مرجع التحويل قبل إكمال المرتجع");
      return;
    }
    if ((status === "REJECTED" || status === "CANCELLED") && !notes.trim()) {
      toast.error("اكتب سبب الرفض أو الإلغاء في الملاحظات");
      return;
    }
    const confirmText =
      status === "COMPLETED"
        ? isRefund
          ? `سيتم رد ${formatCurrency(ret.refundableAmount || 0)} للعميل (${arabicLabel(refundMethod)}) وعكس عمولة المنصة. متابعة؟`
          : "تأكيد تسليم المنتج البديل للعميل وإكمال المرتجع؟"
        : `تأكيد تغيير الحالة إلى "${arabicLabel(status)}"؟`;
    if (!window.confirm(confirmText)) return;

    setSaving(status);
    try {
      await apiClient.adminUpdateReturnStatus(ret.id, {
        status,
        notes: notes.trim() || undefined,
        ...(isRefund
          ? { refundMethod, refundReference: refundReference.trim() || undefined }
          : {}),
      });
      toast.success("تم تحديث حالة المرتجع");
      setNotes("");
      setRefundReference("");
      await fetchReturn();
    } catch (error: any) {
      toast.error(arabicErrorMessage(error?.response?.data?.message, error?.response?.status));
    } finally {
      setSaving(null);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!ret) return null;

  const allowed: string[] = ret.allowedTransitions || [];
  const canComplete = allowed.includes("COMPLETED");
  const forwardMoves = allowed.filter((s) => FORWARD_LABELS[s]);
  const isTerminal = allowed.length === 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">تفاصيل المرتجع</h1>
          <p className="text-muted-foreground mt-2">{ret.returnNumber}</p>
        </div>
        <Button variant="outline" asChild>
          <Link href="/dashboard/returns">
            <ArrowLeft className="me-2 h-4 w-4 rtl:rotate-180" />
            العودة للمرتجعات
          </Link>
        </Button>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>حالة المرتجع</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <Badge className={`${statusColors[ret.status] || "bg-gray-500"} text-base px-3 py-1`}>
              {arabicLabel(ret.status)}
            </Badge>
            <p>
              <span className="text-muted-foreground">النوع:</span> {arabicLabel(ret.returnType)}
              {ret.isShippingError && <Badge variant="destructive" className="ms-2">شحن خاطئ</Badge>}
            </p>
            <p><span className="text-muted-foreground">تاريخ الطلب:</span> {formatDate(ret.requestedAt)}</p>
            {ret.reviewedAt && <p><span className="text-muted-foreground">تاريخ المراجعة:</span> {formatDate(ret.reviewedAt)}</p>}
            {ret.completedAt && <p><span className="text-muted-foreground">تاريخ الإكمال:</span> {formatDate(ret.completedAt)}</p>}
            {ret.escalatedAt && (
              <p className="text-orange-600">تم تصعيده للإدارة بتاريخ {formatDate(ret.escalatedAt)} لتأخر مراجعة المورد</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>العميل</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-sm">
            <div className="flex items-center gap-2">
              <User className="h-4 w-4 text-muted-foreground" />
              <p className="font-medium">{ret.user?.name || "عميل"}</p>
            </div>
            <p className="text-muted-foreground">{ret.user?.email}</p>
            <p className="text-muted-foreground">{ret.user?.phone}</p>
            <p className="pt-2">
              <span className="text-muted-foreground">الطلب:</span>{" "}
              <Link href={`/dashboard/orders/${ret.orderId}`} className="text-primary hover:underline">
                {ret.order?.orderNumber || ret.orderId?.slice(-6)}
              </Link>{" "}
              <span className="text-muted-foreground">({arabicLabel(ret.order?.paymentStatus)})</span>
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>المورد</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-sm">
            <p className="font-medium">{ret.trader?.companyName || ret.trader?.user?.name || "غير معروف"}</p>
            <p className="text-muted-foreground">{ret.trader?.phone || ret.trader?.user?.email}</p>
            {ret.traderId && (
              <Link href={`/dashboard/traders/${ret.traderId}`} className="text-primary hover:underline text-xs">
                عرض المورد
              </Link>
            )}
            {ret.siblingReturns?.length > 0 && (
              <div className="pt-3 border-t mt-3 space-y-1">
                <p className="text-xs font-semibold text-muted-foreground">مرتجعات أخرى من نفس الطلب:</p>
                {ret.siblingReturns.map((s: any) => (
                  <Link key={s.id} href={`/dashboard/returns/${s.id}`} className="flex items-center justify-between text-xs hover:underline">
                    <span>{s.returnNumber} — {s.traderName || "مورد"}</span>
                    <span>{arabicLabel(s.status)}</span>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>سبب المرتجع</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm">{ret.reason}</p>
          {ret.notes && (
            <div className="p-3 rounded-lg border bg-muted/40">
              <p className="text-xs font-semibold text-muted-foreground mb-1">الملاحظات:</p>
              <p className="text-sm whitespace-pre-wrap">{ret.notes}</p>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>المنتجات المرتجعة</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {ret.returnItems?.map((item: any) => (
              <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 border-b pb-4 last:border-0">
                <div className="flex-1">
                  <p className="font-medium">{item.orderItem?.item?.nameAr || item.orderItem?.item?.name || "منتج"}</p>
                  <p className="text-sm text-muted-foreground">الكمية: {item.quantity}</p>
                  {item.reason && <p className="text-xs text-muted-foreground">السبب: {item.reason}</p>}
                  {item.exchangeItem && (
                    <p className="text-xs mt-1">
                      البديل: {item.exchangeItem.nameAr || item.exchangeItem.name} × {item.exchangeQuantity || 1}
                    </p>
                  )}
                </div>
                <div className="text-end text-sm">
                  <p>سعر العميل: {formatCurrency(Number(item.orderItem?.price || 0))}</p>
                  {item.orderItem?.internalSupplierPrice != null && (
                    <p className="text-muted-foreground">سعر المورد: {formatCurrency(Number(item.orderItem.internalSupplierPrice))}</p>
                  )}
                  <p className="font-semibold">المجموع: {formatCurrency(Number(item.orderItem?.price || 0) * item.quantity)}</p>
                </div>
              </div>
            ))}
          </div>
          <div className="flex justify-end pt-4 text-base font-semibold">
            قيمة المرتجع: {formatCurrency(ret.refundableAmount || 0)}
          </div>
        </CardContent>
      </Card>

      {ret.refundedAt && (
        <Card className="border-green-500/50">
          <CardHeader>
            <CardTitle>رد المبلغ للعميل</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-2 text-sm md:grid-cols-4">
            <p><span className="text-muted-foreground">المبلغ:</span> {formatCurrency(Number(ret.refundAmount || 0))}</p>
            <p><span className="text-muted-foreground">الطريقة:</span> {arabicLabel(ret.refundMethod)}</p>
            <p className="break-all"><span className="text-muted-foreground">المرجع:</span> {ret.refundReference || "—"}</p>
            <p><span className="text-muted-foreground">التاريخ:</span> {formatDate(ret.refundedAt)}</p>
          </CardContent>
        </Card>
      )}

      {!isTerminal && (
        <Card className="border-2 border-primary/30">
          <CardHeader>
            <CardTitle>إجراءات الإدارة</CardTitle>
            <p className="text-sm text-muted-foreground">
              {ret.status === "PROCESSING"
                ? "استلم المورد المنتجات. راجع الحالة ثم أكمل المرتجع."
                : "المرتجع ما زال لدى المورد. يمكنك دفعه للأمام إذا تأخر، أو رفضه/إلغاؤه."}
            </p>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="notes">ملاحظات (مطلوبة عند الرفض أو الإلغاء)</Label>
              <Textarea id="notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="اكتب ملاحظات الإدارة..." />
            </div>

            {canComplete && ret.returnType === "REFUND_ONLY" && (
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label>طريقة رد المبلغ</Label>
                  <Select value={refundMethod} onValueChange={setRefundMethod}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {REFUND_METHODS.map((m) => (
                        <SelectItem key={m} value={m}>{arabicLabel(m)}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {refundMethod === "WALLET" && (
                    <p className="text-xs text-muted-foreground">سيُضاف المبلغ تلقائيًا إلى محفظة العميل.</p>
                  )}
                  {ret.order?.paymentStatus !== "PAID" && (
                    <p className="text-xs text-orange-600">الطلب غير مدفوع، لذلك لن يُسجل رد مبلغ.</p>
                  )}
                </div>
                {refundMethod !== "WALLET" && (
                  <div className="space-y-2">
                    <Label htmlFor="refundReference">
                      مرجع التحويل {NEEDS_REFERENCE.includes(refundMethod) ? "(مطلوب)" : "(اختياري)"}
                    </Label>
                    <Input
                      id="refundReference"
                      value={refundReference}
                      onChange={(e) => setRefundReference(e.target.value)}
                      placeholder="رقم العملية أو الإيصال"
                    />
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-wrap gap-3">
              {canComplete && (
                <Button onClick={() => changeStatus("COMPLETED")} disabled={!!saving}>
                  {saving === "COMPLETED" ? <Loader2 className="me-2 h-4 w-4 animate-spin" /> : <CheckCircle className="me-2 h-4 w-4" />}
                  {ret.returnType === "REFUND_ONLY" ? "إكمال المرتجع ورد المبلغ" : "إكمال المرتجع (تم تسليم البديل)"}
                </Button>
              )}
              {forwardMoves.map((s) => (
                <Button key={s} variant="outline" onClick={() => changeStatus(s)} disabled={!!saving}>
                  {saving === s ? <Loader2 className="me-2 h-4 w-4 animate-spin" /> : <ArrowUpRight className="me-2 h-4 w-4" />}
                  {FORWARD_LABELS[s]}
                </Button>
              ))}
              {allowed.includes("REJECTED") && (
                <Button variant="destructive" onClick={() => changeStatus("REJECTED")} disabled={!!saving}>
                  {saving === "REJECTED" ? <Loader2 className="me-2 h-4 w-4 animate-spin" /> : <XCircle className="me-2 h-4 w-4" />}
                  رفض المرتجع
                </Button>
              )}
              {allowed.includes("CANCELLED") && (
                <Button variant="outline" onClick={() => changeStatus("CANCELLED")} disabled={!!saving}>
                  {saving === "CANCELLED" ? <Loader2 className="me-2 h-4 w-4 animate-spin" /> : <Ban className="me-2 h-4 w-4" />}
                  إلغاء المرتجع
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
