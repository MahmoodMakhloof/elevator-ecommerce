"use client";

import { arabicLabel } from "@/lib/i18n";
import { orderPlatformDues, subOrderPlatformDues } from "@/lib/orders/sub-order-dues";
import { orderPaymentLabelAr } from "@/lib/orders/payment-label";
import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { Order } from "@/lib/types";
import { apiClient } from "@/lib/api/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { 
  Loader2, 
  ArrowLeft, 
  Package, 
  DollarSign,
  CheckCircle2,
  XCircle,
  Clock,
  Truck,
  User,
  FileText,
  TrendingUp,
  ShoppingCart,
  Calendar,
  RefreshCw
} from "lucide-react";
import { toast } from "react-hot-toast";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SubOrderControls } from "@/components/orders/SubOrderControls";
import { OrderTimelineCard } from "@/components/orders/OrderTimelineCard";

const SHIPPING_CLASS_AR = {
  SMALL: "صغيرة",
  MEDIUM: "متوسطة",
  LARGE: "كبيرة",
  VERY_LARGE: "كبيرة جدًا",
} as Record<string, string>;

const formatEGP = (n: number) =>
  new Intl.NumberFormat("ar-EG-u-nu-latn", {
    style: "currency", minimumFractionDigits: 0, maximumFractionDigits: 2,
    currency: "EGP",
  }).format(n);

export default function OrderDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [subOrders, setSubOrders] = useState<any[]>([]);
  const [loadingSubOrders, setLoadingSubOrders] = useState(false);
  const [financialDetails, setFinancialDetails] = useState<any>(null);
  const [loadingFinancial, setLoadingFinancial] = useState(false);
  const [rescheduleDialogOpen, setRescheduleDialogOpen] = useState(false);
  const [selectedSubOrderId, setSelectedSubOrderId] = useState<string | null>(null);
  const [rescheduleNotes, setRescheduleNotes] = useState("");
  const [rescheduling, setRescheduling] = useState(false);
  const [feeDialogOpen, setFeeDialogOpen] = useState(false);
  const [feeSubOrderId, setFeeSubOrderId] = useState<string | null>(null);
  const [feeAmount, setFeeAmount] = useState("");
  const [feeReason, setFeeReason] = useState("");
  const [savingFee, setSavingFee] = useState(false);
  // Bumped after any change so the history and journey map reload too.
  const [historyKey, setHistoryKey] = useState(0);

  /** Reload without the full-page spinner, after an admin action. */
  const refreshAll = async () => {
    try {
      setOrder(await apiClient.getOrder(id));
    } catch {
      // keep what's on screen; the sub-order reload below reports its own errors
    }
    loadSubOrders();
    loadFinancialDetails();
    setHistoryKey((k) => k + 1);
  };

  useEffect(() => {
    if (id) {
      loadOrder();
    }
  }, [id]);

  const loadOrder = async () => {
    setLoading(true);
    try {
      const data = await apiClient.getOrder(id);
      setOrder(data);
      loadSubOrders();
      loadFinancialDetails();
    } catch (error) {
      console.error("Error loading order:", error);
      toast.error("تعذر تحميل تفاصيل الطلب");
      router.push("/dashboard/orders");
    } finally {
      setLoading(false);
    }
  };

  const loadFinancialDetails = async () => {
    setLoadingFinancial(true);
    try {
      const data = await apiClient.getOrderFinancialDetails(id);
      setFinancialDetails(data);
    } catch (error: any) {
      console.error("Error loading financial details:", error);
    } finally {
      setLoadingFinancial(false);
    }
  };

  const loadSubOrders = async () => {
    setLoadingSubOrders(true);
    try {
      const data = await apiClient.getSubOrdersByOrder(id);
      setSubOrders(data || []);
    } catch (error: any) {
      console.error("Error loading SubOrders:", error);
      if (error.response?.status === 500) {
        setSubOrders([]);
      } else {
        toast.error("تعذر تحميل الطلبات الفرعية");
      }
    } finally {
      setLoadingSubOrders(false);
    }
  };

  const handleStatusUpdate = async (newStatus: string) => {
    if (!order) return;
    try {
      await apiClient.updateOrderStatus(order.id, newStatus);
      toast.success("تم تحديث حالة الطلب");
      refreshAll();
    } catch (error: any) {
      const message = error.response?.data?.message || error.message || "تعذر تحديث الطلب";
      toast.error(message);
    }
  };

  const handleRescheduleClick = (subOrderId: string) => {
    setSelectedSubOrderId(subOrderId);
    setRescheduleNotes("");
    setRescheduleDialogOpen(true);
  };

  const handleReschedule = async () => {
    if (!selectedSubOrderId) return;
    setRescheduling(true);
    try {
      await apiClient.rescheduleFailedDelivery(
        selectedSubOrderId,
        rescheduleNotes.trim() || undefined
      );
      toast.success("تمت إعادة جدولة التسليم بنجاح");
      setRescheduleDialogOpen(false);
      setSelectedSubOrderId(null);
      setRescheduleNotes("");
      refreshAll();
    } catch (error: any) {
      const message = error.response?.data?.message || error.message || "تعذر إعادة جدولة التسليم";
      toast.error(message);
    } finally {
      setRescheduling(false);
    }
  };

  /** Fee + shipping invoices per sub-order; invoices only arrive on GET /orders/:id. */
  const shippingInfo = (subOrder: any) => {
    const fromOrder = ((order as any)?.subOrders || []).find((s: any) => s.id === subOrder.id);
    return {
      deliveryFee: fromOrder?.deliveryFee ?? subOrder.deliveryFee ?? null,
      shippingClass: fromOrder?.shippingClass ?? subOrder.shippingClass ?? null,
      invoice: (fromOrder?.invoices ?? subOrder.invoices ?? [])[0],
      // Checkout estimate vs final (docs/STORE.md "Shipping estimate").
      estimate: fromOrder?.deliveryFeeEstimate ?? subOrder.deliveryFeeEstimate ?? null,
      variancePct: fromOrder?.deliveryFeeVariancePct ?? subOrder.deliveryFeeVariancePct ?? null,
    };
  };

  const openFeeOverride = (subOrder: any) => {
    setFeeSubOrderId(subOrder.id);
    setFeeAmount(String(Number(shippingInfo(subOrder).deliveryFee ?? 0)));
    setFeeReason("");
    setFeeDialogOpen(true);
  };

  const feeAmountNum = Number(feeAmount);
  const feeAmountValid =
    feeAmount.trim() !== "" &&
    Number.isFinite(feeAmountNum) &&
    feeAmountNum >= 0 &&
    Math.abs(feeAmountNum * 100 - Math.round(feeAmountNum * 100)) < 1e-6;
  const feeReasonValid = feeReason.trim().length >= 2;

  const handleSaveFee = async () => {
    if (!feeSubOrderId || !feeAmountValid || !feeReasonValid) return;
    setSavingFee(true);
    try {
      await apiClient.overrideDeliveryFee(feeSubOrderId, feeAmountNum, feeReason.trim());
      toast.success("تم تعديل سعر الشحن");
      setFeeDialogOpen(false);
      setFeeSubOrderId(null);
      refreshAll();
    } catch (error: any) {
      const raw = error.response?.data?.message;
      const message = (Array.isArray(raw) ? raw.join("، ") : raw) || error.message || "تعذر تعديل سعر الشحن";
      toast.error(message);
    } finally {
      setSavingFee(false);
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "DELIVERED":
        return <CheckCircle2 className="h-4 w-4 text-green-600" />;
      case "SHIPPED":
        return <Truck className="h-4 w-4 text-orange-600" />;
      case "ASSIGNED":
      case "CONFIRMED":
        return <Clock className="h-4 w-4 text-blue-600" />;
      case "DELIVERY_FAILED":
        return <XCircle className="h-4 w-4 text-red-600" />;
      case "RE_SCHEDULED":
        return <Calendar className="h-4 w-4 text-yellow-600" />;
      case "CANCELLED":
        return <XCircle className="h-4 w-4 text-red-600" />;
      default:
        return <Package className="h-4 w-4 text-gray-600" />;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "DELIVERED":
        return "bg-green-100 text-green-800 border-green-300";
      case "SHIPPED":
        return "bg-orange-100 text-orange-800 border-orange-300";
      case "ASSIGNED":
      case "CONFIRMED":
        return "bg-blue-100 text-blue-800 border-blue-300";
      case "DELIVERY_FAILED":
        return "bg-red-100 text-red-800 border-red-300";
      case "RE_SCHEDULED":
        return "bg-yellow-100 text-yellow-800 border-yellow-300";
      case "CANCELLED":
        return "bg-red-100 text-red-800 border-red-300";
      default:
        return "bg-gray-100 text-gray-800 border-gray-300";
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!order) {
    return (
      <div className="text-center py-12">
        <p className="text-muted-foreground text-lg">الطلب غير موجود</p>
        <Button asChild className="mt-4">
          <Link href="/dashboard/orders">العودة إلى الطلبات</Link>
        </Button>
      </div>
    );
  }

  // Calculate statistics
  const deliveredSubOrders = subOrders.filter((so: any) => so.status === "DELIVERED");
  const shippedSubOrders = subOrders.filter((so: any) => so.status === "SHIPPED");
  const assignedSubOrders = subOrders.filter((so: any) => 
    ["CONFIRMED", "ASSIGNED"].includes(so.status)
  );
  const awaitingAssignment = subOrders.filter(
    (so: any) => !so.traderId && so.status === "CONFIRMED"
  );
  // Sum of exactly what each sub-order card shows, so the two can never disagree.
  const totalCommission = orderPlatformDues(subOrders);
  const totalSubOrderValue = subOrders.reduce((sum, so: any) => sum + Number(so.total ?? 0), 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Button variant="outline" size="icon" asChild>
            <Link href="/dashboard/orders">
              <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
            </Link>
          </Button>
          <div>
            <h1 className="text-2xl font-bold">الطلب رقم {order.orderNumber || order.id.slice(0, 8)}</h1>
            <p className="text-sm text-muted-foreground">
              تاريخ الإنشاء: {new Date(order.createdAt).toLocaleDateString("ar-EG-u-nu-latn", {
                year: "numeric",
                month: "long",
                day: "numeric",
                hour: "2-digit",
                minute: "2-digit"
              })}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Badge className={getStatusColor(order.status)}>
            {arabicLabel(order.status)}
          </Badge>
          <Select value={order.status} onValueChange={handleStatusUpdate}>
            <SelectTrigger className="w-[140px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="PENDING">قيد الانتظار</SelectItem>
              <SelectItem value="CONFIRMED">مؤكد</SelectItem>
              <SelectItem value="PROCESSING">قيد المعالجة</SelectItem>
              <SelectItem value="SHIPPED">تم الشحن</SelectItem>
              <SelectItem value="DELIVERED">تم التسليم</SelectItem>
              <SelectItem value="CANCELLED">ملغاة</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Quick Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">إجمالي المبلغ</p>
                <p className="text-2xl font-bold">
                  {new Intl.NumberFormat("ar-EG-u-nu-latn", {
                    style: "currency", minimumFractionDigits: 0, maximumFractionDigits: 0,
                    currency: "EGP",
                  }).format(order.total || 0)}
                </p>
              </div>
              <DollarSign className="h-8 w-8 text-muted-foreground" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">تم التسليم</p>
                <p className="text-2xl font-bold text-green-600">{deliveredSubOrders.length}</p>
                <p className="text-xs text-muted-foreground mt-1">
                  من {subOrders.length} الطلبات الفرعية
                </p>
              </div>
              <CheckCircle2 className="h-8 w-8 text-green-600" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">قيد التنفيذ</p>
                <p className="text-2xl font-bold text-blue-600">
                  {assignedSubOrders.length + shippedSubOrders.length}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  {shippedSubOrders.length} تم شحنها، {assignedSubOrders.length} تم إسنادها
                </p>
              </div>
              <Clock className="h-8 w-8 text-blue-600" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">العمولة</p>
                <p className="text-2xl font-bold text-purple-600">
                  {new Intl.NumberFormat("ar-EG-u-nu-latn", {
                    style: "currency", minimumFractionDigits: 0, maximumFractionDigits: 0,
                    currency: "EGP",
                  }).format(totalCommission)}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  إيرادات المنصة
                </p>
              </div>
              <TrendingUp className="h-8 w-8 text-purple-600" />
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        {/* Customer Info */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <User className="h-5 w-5" />
              بيانات العميل
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div>
              <p className="text-sm text-muted-foreground">الاسم</p>
              <p className="font-medium">{order.user?.name || "غير متاح"}</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">البريد الإلكتروني</p>
              <p className="font-medium text-sm break-all">{order.user?.email || "غير متاح"}</p>
            </div>
            {order.user?.phone && (
              <div>
                <p className="text-sm text-muted-foreground">الهاتف</p>
                <p className="font-medium">{order.user.phone}</p>
              </div>
            )}
            <div>
              <p className="text-sm text-muted-foreground">حالة الدفع</p>
              <Badge variant={order.paymentStatus === "PAID" ? "default" : "secondary"}>
                {arabicLabel(order.paymentStatus)}
              </Badge>
            </div>
            {order.paymentMethod && (
              <div>
                <p className="text-sm text-muted-foreground">طريقة الدفع</p>
                <p className="font-medium text-sm">{orderPaymentLabelAr(order)}</p>
              </div>
            )}
            {Number((order as any).walletPaidAmount ?? 0) > 0 && (
              <div>
                <p className="text-sm text-muted-foreground">مدفوع من المحفظة</p>
                <p className="font-medium text-sm">{formatEGP(Number((order as any).walletPaidAmount))}</p>
                {(order as any).depositStatus === "WAIVED" ? (
                  <p className="text-xs text-muted-foreground">
                    أُعفي الباقي: هذا المبلغ مدفوع مسبقًا ويُخصم مما يحصّله المندوب عند الاستلام.
                  </p>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    المتبقي بالتحويل:{" "}
                    {formatEGP(
                      ["PENDING", "RECEIPT_SUBMITTED"].includes((order as any).depositStatus)
                        ? Math.max(0, Number((order as any).depositAmount ?? 0) - Number((order as any).walletPaidAmount ?? 0))
                        : 0
                    )}
                  </p>
                )}
                {(order as any).walletRefundedAt ? (
                  <p className="text-xs text-muted-foreground">أُعيد المبلغ إلى محفظة العميل.</p>
                ) : (order as any).walletRefundPending ? (
                  <p className="text-xs text-warning">رد المبلغ إلى المحفظة قيد التنفيذ.</p>
                ) : null}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Order Items Summary */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShoppingCart className="h-5 w-5" />
              أصناف الطلب ({(order as any).orderItems?.length || 0})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {((order as any).orderItems || []).slice(0, 5).map((item: any) => {
                const subOrderWithItem = subOrders.find((so: any) =>
                  so.subOrderItems?.some((soi: any) => soi.orderItem?.itemId === item.itemId)
                );
                return (
                  <div key={item.id} className="flex items-start justify-between border-b pb-2 last:border-0">
                    <div className="flex-1">
                      <p className="text-sm font-medium line-clamp-1">
                        {item.item?.name || "صنف غير معروف"}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        الكمية: {item.quantity} × {new Intl.NumberFormat("ar-EG-u-nu-latn", {
                          style: "currency", minimumFractionDigits: 0, maximumFractionDigits: 0,
                          currency: "EGP",
                        }).format(item.price || 0)}
                      </p>
                      {subOrderWithItem && (
                        <div className="flex items-center gap-1 mt-1">
                          {getStatusIcon(subOrderWithItem.status)}
                          <span className="text-xs text-muted-foreground">
                            {subOrderWithItem.trader?.user?.name || subOrderWithItem.trader?.companyName || "لم يتم الإسناد"}
                          </span>
                        </div>
                      )}
                    </div>
                    <p className="text-sm font-bold">
                      {new Intl.NumberFormat("ar-EG-u-nu-latn", {
                        style: "currency", minimumFractionDigits: 0, maximumFractionDigits: 0,
                        currency: "EGP",
                      }).format(item.subtotal || item.price * item.quantity || 0)}
                    </p>
                  </div>
                );
              })}
              {((order as any).orderItems || []).length > 5 && (
                <p className="text-xs text-muted-foreground text-center pt-2">
                  +{((order as any).orderItems || []).length - 5} أصناف إضافية
                </p>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Order Summary */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5" />
              ملخص الطلب
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex justify-between">
              <span className="text-sm text-muted-foreground">الإجمالي الفرعي</span>
              <span className="font-medium">
                {new Intl.NumberFormat("ar-EG-u-nu-latn", {
                  style: "currency", minimumFractionDigits: 0, maximumFractionDigits: 0,
                  currency: "EGP",
                }).format((order.total || 0) - (order.tax || 0))}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-sm text-muted-foreground">الشحن (يُحصَّل عند الاستلام للمورد)</span>
              <span className="font-medium">
                {(() => {
                  // Sum from the order payload (it carries every sub-order),
                  // falling back to the separately loaded list. A cancelled
                  // shipment's fee is never collected, so it is left out.
                  const source: any[] = ((order as any)?.subOrders as any[])?.length
                    ? (order as any).subOrders
                    : subOrders;
                  const fees = source
                    .filter((so: any) => String(so.status || "").toUpperCase() !== "CANCELLED")
                    .map((so: any) => shippingInfo(so).deliveryFee)
                    .filter((f: any) => f != null);
                  const est = (order as any)?.shippingEstimate;
                  return fees.length > 0
                    ? formatEGP(fees.reduce((a: number, f: any) => a + Number(f), 0)) +
                        (est != null ? ` (التقدير ${formatEGP(Number(est))})` : "")
                    : est != null
                      ? `لم يُحدَّد بعد — التقدير ${formatEGP(Number(est))}`
                      : "لم يُحدَّد بعد";
                })()}
              </span>
            </div>
            {order.tax > 0 && (
              <div className="flex justify-between">
                <span className="text-sm text-muted-foreground">الضريبة</span>
                <span className="font-medium">
                  {new Intl.NumberFormat("ar-EG-u-nu-latn", {
                    style: "currency", minimumFractionDigits: 0, maximumFractionDigits: 0,
                    currency: "EGP",
                  }).format(order.tax || 0)}
                </span>
              </div>
            )}
            <div className="flex justify-between pt-2 border-t">
              <span className="font-semibold">الإجمالي</span>
              <span className="font-bold text-lg">
                {new Intl.NumberFormat("ar-EG-u-nu-latn", {
                  style: "currency", minimumFractionDigits: 0, maximumFractionDigits: 0,
                  currency: "EGP",
                }).format(order.total || 0)}
              </span>
            </div>
            {subOrders.length > 0 && (
              <div className="pt-3 border-t">
                <div className="flex justify-between text-xs text-muted-foreground mb-1">
                  <span>الطلبات الفرعية</span>
                  <span>{subOrders.length}</span>
                </div>
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>إجمالي العمولة</span>
                  <span className="font-medium text-purple-600">
                    {new Intl.NumberFormat("ar-EG-u-nu-latn", {
                      style: "currency", minimumFractionDigits: 0, maximumFractionDigits: 0,
                      currency: "EGP",
                    }).format(totalCommission)}
                  </span>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {awaitingAssignment.length > 0 && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-amber-900">
          <p className="font-semibold">
            {awaitingAssignment.length === 1
              ? "يوجد طلب فرعي بانتظار إسناد"
              : `يوجد ${awaitingAssignment.length} طلبات فرعية بانتظار إسناد`}
          </p>
          <p className="text-sm mt-1">
            لا يوجد تاجر لديه هذه الأصناف بالكمية المطلوبة وقت التأكيد. يحاول النظام إسنادها تلقائيًا كل نصف ساعة، أو أسندها بنفسك من زر «إسناد لتاجر» أدناه.
          </p>
        </div>
      )}

      {/* SubOrders */}
      <Card>
        <CardHeader>
          <CardTitle>الطلبات الفرعية ({subOrders.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {loadingSubOrders ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : subOrders.length === 0 ? (
            <div className="text-center py-8">
              <Package className="h-12 w-12 text-muted-foreground mx-auto mb-3" />
              <p className="text-muted-foreground">لم يتم إنشاء طلبات فرعية بعد</p>
              <p className="text-xs text-muted-foreground mt-1">
                تُنشأ الطلبات الفرعية تلقائيًا عند تأكيد الطلب
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {subOrders.map((subOrder: any) => (
                <div
                  key={subOrder.id}
                  className="border rounded-lg p-4 hover:bg-muted/50 transition-colors"
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1 space-y-3">
                      <div className="flex items-center gap-3 flex-wrap">
                        <span className="font-semibold text-sm">#{subOrder.id.slice(0, 8)}</span>
                        <Badge className={getStatusColor(subOrder.status)}>
                          <span className="flex items-center gap-1">
                            {getStatusIcon(subOrder.status)}
                            {arabicLabel(subOrder.status)}
                          </span>
                        </Badge>
                        {subOrderPlatformDues(subOrder) > 0 && (
                          <Badge variant="outline" className="text-xs">
                            العمولة: {new Intl.NumberFormat("ar-EG-u-nu-latn", {
                              style: "currency", minimumFractionDigits: 0, maximumFractionDigits: 0,
                              currency: "EGP",
                            }).format(subOrderPlatformDues(subOrder))}
                          </Badge>
                        )}
                        {subOrder.status === "DELIVERY_FAILED" && !subOrder.reScheduledAt && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleRescheduleClick(subOrder.id)}
                            className="ms-auto"
                          >
                            <RefreshCw className="h-4 w-4 me-2" />
                            إعادة الجدولة
                          </Button>
                        )}
                        {subOrder.status === "DELIVERY_FAILED" && subOrder.reScheduledAt && (
                          <Badge variant="outline" className="ms-auto bg-yellow-50 text-yellow-800 border-yellow-300">
                            تمت إعادة الجدولة سابقًا
                          </Badge>
                        )}
                      </div>
                      
                      {subOrder.status === "DELIVERY_FAILED" && subOrder.deliveryFailureReason && (
                        <div className="bg-red-50 border border-red-200 rounded-md p-3 text-sm">
                          <p className="font-medium text-red-800 mb-1">سبب تعذر التسليم:</p>
                          <p className="text-red-700">
                            {arabicLabel(typeof subOrder.deliveryFailureReason === 'object'
                              ? subOrder.deliveryFailureReason.reason
                              : subOrder.deliveryFailureReason)}
                          </p>
                          {typeof subOrder.deliveryFailureReason === 'object' && subOrder.deliveryFailureReason.notes && (
                            <p className="text-red-600 text-xs mt-1">
                              الملاحظات: {subOrder.deliveryFailureReason.notes}
                            </p>
                          )}
                          {subOrder.deliveryFailedAt && (
                            <p className="text-red-600 text-xs mt-1">
                              وقت تعذر التسليم: {new Date(subOrder.deliveryFailedAt).toLocaleString("ar-EG-u-nu-latn")}
                            </p>
                          )}
                        </div>
                      )}
                      
                      {!subOrder.traderId && subOrder.status === "CONFIRMED" && (
                        <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-300">
                          {subOrder.selection?.label?.ar ?? "بانتظار إسناد"}
                        </Badge>
                      )}

                      {subOrder.trader && (
                        <div className="flex items-center gap-2 text-sm">
                          <User className="h-4 w-4 text-muted-foreground" />
                          <span className="font-medium">{subOrder.trader.companyName || subOrder.trader.user?.name}</span>
                          {subOrder.trader.user?.email && (
                            <span className="text-muted-foreground text-xs">
                              ({subOrder.trader.user.email})
                            </span>
                          )}
                          {/* Why this supplier (supplier selection): priced / fallback / manual. */}
                          {subOrder.selection?.label && (
                            <Badge variant="outline" className="text-xs" title={subOrder.selection.note || undefined}>
                              {subOrder.selection.label.ar}
                            </Badge>
                          )}
                        </div>
                      )}

                      {(() => {
                        const ship = shippingInfo(subOrder);
                        const inv = ship.invoice;
                        return (
                          <div className="flex flex-wrap items-center gap-2 text-sm">
                            <span className="text-muted-foreground">الشحن:</span>
                            {ship.deliveryFee != null ? (
                              <>
                                <span className="font-medium tabular-nums">{formatEGP(Number(ship.deliveryFee))}</span>
                                {ship.estimate != null && (
                                  <span className="text-xs text-muted-foreground">
                                    (التقدير وقت الطلب {formatEGP(Number(ship.estimate))}
                                    {ship.variancePct != null ? ` · فرق ${Number(ship.variancePct)}%` : ""})
                                  </span>
                                )}
                                {ship.shippingClass && (
                                  <Badge variant="outline">{SHIPPING_CLASS_AR[ship.shippingClass] ?? ship.shippingClass}</Badge>
                                )}
                                {inv && (
                                  <Badge
                                    className={
                                      inv.status === "PAID"
                                        ? "bg-green-100 text-green-800"
                                        : inv.status === "CANCELLED"
                                          ? "bg-muted text-muted-foreground"
                                          : "bg-amber-100 text-amber-800"
                                    }
                                  >
                                    فاتورة الشحن:{" "}
                                    {inv.status === "PAID" ? "مدفوعة" : inv.status === "CANCELLED" ? "ملغاة" : "غير مدفوعة"}
                                  </Badge>
                                )}
                                {["SHIPPED", "DELIVERY_FAILED"].includes(subOrder.status) && (
                                  <Button size="sm" variant="outline" onClick={() => openFeeOverride(subOrder)}>
                                    تعديل سعر الشحن
                                  </Button>
                                )}
                              </>
                            ) : (
                              <span className="text-muted-foreground">يتحدد عند الشحن</span>
                            )}
                          </div>
                        );
                      })()}

                      {subOrder.subOrderItems && subOrder.subOrderItems.length > 0 && (
                        <div className="text-sm">
                          <p className="text-muted-foreground mb-1">
                            <span className="font-medium">{subOrder.subOrderItems.length} أصناف:</span>
                          </p>
                          <div className="space-y-1">
                            {subOrder.subOrderItems.map((soi: any, idx: number) => (
                              <div key={idx} className="text-xs text-muted-foreground ps-4">
                                • {soi.orderItem?.item?.name || "غير معروف"} (الكمية: {soi.orderItem?.quantity})
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                        <div>
                          <p className="text-muted-foreground">الإجمالي</p>
                          <p className="font-semibold">
                            {new Intl.NumberFormat("ar-EG-u-nu-latn", {
                              style: "currency", minimumFractionDigits: 0, maximumFractionDigits: 0,
                              currency: "EGP",
                            }).format(subOrder.total || 0)}
                          </p>
                        </div>
                        {subOrder.internalPrice && (
                          <div>
                            <p className="text-muted-foreground">سعر المورد</p>
                            <p className="font-semibold">
                              {new Intl.NumberFormat("ar-EG-u-nu-latn", {
                                style: "currency", minimumFractionDigits: 0, maximumFractionDigits: 0,
                                currency: "EGP",
                              }).format(subOrder.internalPrice)}
                            </p>
                          </div>
                        )}
                        {subOrder.adminMargin && (
                          <div>
                            <p className="text-muted-foreground">هامش ربح المنصة</p>
                            <p className="font-semibold text-purple-600">
                              {new Intl.NumberFormat("ar-EG-u-nu-latn", {
                                style: "currency", minimumFractionDigits: 0, maximumFractionDigits: 0,
                                currency: "EGP",
                              }).format(subOrder.adminMargin)}
                            </p>
                          </div>
                        )}
                        {subOrder.assignedAt && (
                          <div>
                            <p className="text-muted-foreground">تم الإسناد</p>
                            <p className="font-semibold">
                              {new Date(subOrder.assignedAt).toLocaleDateString("ar-EG-u-nu-latn")}
                            </p>
                          </div>
                        )}
                        {subOrder.deliveredAt && (
                          <div>
                            <p className="text-muted-foreground">تم التسليم</p>
                            <p className="font-semibold text-green-600">
                              {new Date(subOrder.deliveredAt).toLocaleDateString("ar-EG-u-nu-latn")}
                            </p>
                          </div>
                        )}
                      </div>

                      <SubOrderControls subOrder={subOrder} onChanged={refreshAll} />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <OrderTimelineCard orderId={order.id} refreshKey={historyKey} />

      {/* Financial Details */}
      {financialDetails && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <DollarSign className="h-5 w-5" />
              الملخص المالي
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
              <div className="p-4 bg-muted/50 rounded-lg">
                <p className="text-sm text-muted-foreground mb-1">إجمالي الطلب</p>
                <p className="text-xl font-bold">
                  {new Intl.NumberFormat("ar-EG-u-nu-latn", {
                    style: "currency", minimumFractionDigits: 0, maximumFractionDigits: 0,
                    currency: "EGP",
                  }).format(financialDetails.customerPayment || order.total || 0)}
                </p>
                <p className="text-xs text-muted-foreground mt-1">دفعة العميل</p>
              </div>
              <div className="p-4 bg-purple-50 rounded-lg">
                <p className="text-sm text-muted-foreground mb-1">عمولة المنصة</p>
                <p className="text-xl font-bold text-purple-600">
                  {new Intl.NumberFormat("ar-EG-u-nu-latn", {
                    style: "currency", minimumFractionDigits: 0, maximumFractionDigits: 0,
                    currency: "EGP",
                  }).format(financialDetails.platformCommission || totalCommission)}
                </p>
                <p className="text-xs text-muted-foreground mt-1">إجمالي العمولات من جميع الطلبات الفرعية</p>
              </div>
              <div className="p-4 bg-blue-50 rounded-lg">
                <p className="text-sm text-muted-foreground mb-1">قيمة الطلبات الفرعية</p>
                <p className="text-xl font-bold text-blue-600">
                  {new Intl.NumberFormat("ar-EG-u-nu-latn", {
                    style: "currency", minimumFractionDigits: 0, maximumFractionDigits: 0,
                    currency: "EGP",
                  }).format(totalSubOrderValue)}
                </p>
                <p className="text-xs text-muted-foreground mt-1">إجمالي مبالغ الطلبات الفرعية</p>
              </div>
            </div>

            {financialDetails.traders && financialDetails.traders.length > 0 && (
              <div className="border-t pt-4">
                <p className="font-semibold mb-3">التفاصيل حسب التاجر</p>
                <div className="space-y-3">
                  {financialDetails.traders.map((trader: any) => (
                    <div key={trader.traderId} className="border rounded-lg p-4">
                      <div className="flex items-center justify-between mb-3">
                        <div>
                          <p className="font-medium">{trader.traderName}</p>
                          <p className="text-xs text-muted-foreground">
                            {trader.subOrders?.length || 0} طلبات فرعية
                          </p>
                        </div>
                        <div className="text-end">
                          <p className="text-xs text-muted-foreground">إجمالي القيمة</p>
                          <p className="text-lg font-bold">
                            {new Intl.NumberFormat("ar-EG-u-nu-latn", {
                              style: "currency", minimumFractionDigits: 0, maximumFractionDigits: 0,
                              currency: "EGP",
                            }).format(
                              trader.subOrders?.reduce((sum: number, so: any) => 
                                sum + (so.subOrderTotal || 0), 0
                              ) || 0
                            )}
                          </p>
                        </div>
                      </div>
                      {trader.subOrders && trader.subOrders.length > 0 && (
                        <div className="space-y-2 mt-3 pt-3 border-t">
                          {trader.subOrders.map((so: any) => (
                            <div key={so.subOrderId} className="flex justify-between text-xs bg-muted/30 p-2 rounded">
                              <div className="flex-1">
                                <span className="font-medium">#{so.subOrderId.slice(0, 8)}</span>
                                <span className="text-muted-foreground ms-2">
                                  {so.subOrderTotal ? new Intl.NumberFormat("ar-EG-u-nu-latn", {
                                    style: "currency", minimumFractionDigits: 0, maximumFractionDigits: 0,
                                    currency: "EGP",
                                  }).format(so.subOrderTotal) : "غير متاح"}
                                </span>
                              </div>
                              {so.adminMargin && (
                                <span className="text-purple-600 font-medium">
                                  العمولة: {new Intl.NumberFormat("ar-EG-u-nu-latn", {
                                    style: "currency", minimumFractionDigits: 0, maximumFractionDigits: 0,
                                    currency: "EGP",
                                  }).format(so.adminMargin)}
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Shipping fee override Dialog */}
      <Dialog open={feeDialogOpen} onOpenChange={setFeeDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>تعديل سعر الشحن</DialogTitle>
            <DialogDescription>
              يُعدَّل سعر شحن هذه الشحنة فقط، وتُحدَّث فاتورة الشحن تبعًا لذلك.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="fee-amount">سعر الشحن (ج.م)</Label>
              <Input
                id="fee-amount"
                type="number"
                min={0}
                step="0.01"
                value={feeAmount}
                onChange={(e) => setFeeAmount(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="fee-reason">السبب (مطلوب)</Label>
              <Textarea
                id="fee-reason"
                placeholder="اكتب سبب تعديل سعر الشحن..."
                value={feeReason}
                onChange={(e) => setFeeReason(e.target.value)}
                rows={3}
                maxLength={500}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setFeeDialogOpen(false)} disabled={savingFee}>
              إلغاء
            </Button>
            <Button onClick={handleSaveFee} disabled={savingFee || !feeAmountValid || !feeReasonValid}>
              {savingFee ? (
                <>
                  <Loader2 className="h-4 w-4 me-2 animate-spin" />
                  جارٍ الحفظ...
                </>
              ) : (
                "حفظ"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reschedule Dialog */}
      <Dialog open={rescheduleDialogOpen} onOpenChange={setRescheduleDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>إعادة جدولة التسليم المتعذر</DialogTitle>
            <DialogDescription>
              أعد جدولة التسليم للمحاولة مرة أخرى. سيعود الطلب الفرعي إلى حالة «تم الإسناد».
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="reschedule-notes">ملاحظات (اختياري)</Label>
              <Textarea
                id="reschedule-notes"
                placeholder="أضف ملاحظات عن إعادة الجدولة..."
                value={rescheduleNotes}
                onChange={(e) => setRescheduleNotes(e.target.value)}
                rows={4}
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setRescheduleDialogOpen(false);
                setRescheduleNotes("");
                setSelectedSubOrderId(null);
              }}
              disabled={rescheduling}
            >
              إلغاء
            </Button>
            <Button
              onClick={handleReschedule}
              disabled={rescheduling}
            >
              {rescheduling ? (
                <>
                  <Loader2 className="h-4 w-4 me-2 animate-spin" />
                  جارٍ إعادة الجدولة...
                </>
              ) : (
                <>
                  <RefreshCw className="h-4 w-4 me-2" />
                  إعادة الجدولة
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
