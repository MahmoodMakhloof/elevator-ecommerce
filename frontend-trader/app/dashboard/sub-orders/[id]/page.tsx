"use client";

import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { apiClient } from "@/lib/api/client";
import { toast } from "react-hot-toast";
import {
  Loader2,
  Package,
  User,
  DollarSign,
  ArrowLeft,
  Truck,
  CheckCircle,
  Receipt,
  FileText,
  Printer,
  Phone,
  Mail,
  MapPin,
  Home,
  StickyNote,
} from "lucide-react";
import Link from "next/link";

const statusColors: Record<string, string> = {
  PENDING_PAYMENT: "bg-yellow-500",
  CONFIRMED: "bg-blue-500",
  ASSIGNED: "bg-orange-500",
  ACCEPTED: "bg-green-500", // DEPRECATED: kept for backward compatibility
  SHIPPED: "bg-purple-500",
  DELIVERED: "bg-indigo-500",
  DELIVERY_FAILED: "bg-red-600",
  RE_SCHEDULED: "bg-yellow-600",
  CASH_RECEIVED: "bg-green-600", // DEPRECATED: kept for backward compatibility
  REJECTED: "bg-red-500",
  CANCELLED: "bg-gray-500",
};

const statusLabels: Record<string, string> = {
  PENDING_PAYMENT: "في انتظار الدفع",
  CONFIRMED: "مؤكد",
  ASSIGNED: "مُسند",
  ACCEPTED: "مقبول", // DEPRECATED: kept for backward compatibility
  SHIPPED: "تم الشحن",
  DELIVERED: "تم التوصيل",
  DELIVERY_FAILED: "فشل التسليم",
  RE_SCHEDULED: "إعادة جدولة",
  CASH_RECEIVED: "تم استلام النقدية", // DEPRECATED: kept for backward compatibility
  REJECTED: "مرفوض",
  CANCELLED: "ملغي",
};

const nextStatusOptions: Record<string, string[]> = {
  ASSIGNED: ["SHIPPED"], // Forced assignment - can directly ship
  ACCEPTED: ["SHIPPED"], // DEPRECATED: kept for backward compatibility
  SHIPPED: ["DELIVERED"], // Can also report delivery failure via separate button
};

export default function SubOrderDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const [subOrder, setSubOrder] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [selectedStatus, setSelectedStatus] = useState<string>("");
  const [showStatusDialog, setShowStatusDialog] = useState(false);
  const [showDeliveryFailureDialog, setShowDeliveryFailureDialog] = useState(false);
  const [deliveryFailureReason, setDeliveryFailureReason] = useState<string>("");
  const [deliveryFailureNotes, setDeliveryFailureNotes] = useState<string>("");
  const [generatingInvoice, setGeneratingInvoice] = useState(false);
  const [generatingDeliveryNote, setGeneratingDeliveryNote] = useState(false);

  const fetchSubOrder = async () => {
    try {
      setLoading(true);
      const data = await apiClient.getSubOrder(params.id as string);
      setSubOrder(data);
      setSelectedStatus(data.status);
    } catch (error: any) {
      console.error("Error fetching SubOrder:", error);
      toast.error("فشل تحميل SubOrder");
      router.push("/dashboard/supplier-orders/accepted");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (params.id) {
      fetchSubOrder();
    }
  }, [params.id]);

  const handleStatusUpdate = async (newStatus: string) => {
    if (!subOrder) return;

    setUpdating(true);
    try {
      await apiClient.updateSubOrderStatus(subOrder.id, newStatus as any);
      toast.success(`تم تحديث حالة SubOrder إلى ${statusLabels[newStatus]}`);
      setShowStatusDialog(false);
      await fetchSubOrder();
    } catch (error: any) {
      console.error("Error updating SubOrder status:", error);
      toast.error(
        error?.response?.data?.message || "فشل تحديث حالة SubOrder"
      );
    } finally {
      setUpdating(false);
    }
  };

  const handleReportDeliveryFailure = async () => {
    if (!subOrder || !deliveryFailureReason) return;

    setUpdating(true);
    try {
      await apiClient.reportDeliveryFailure(
        subOrder.id,
        deliveryFailureReason,
        deliveryFailureNotes || undefined
      );
      toast.success("تم الإبلاغ عن فشل التسليم بنجاح");
      setShowDeliveryFailureDialog(false);
      setDeliveryFailureReason("");
      setDeliveryFailureNotes("");
      await fetchSubOrder();
    } catch (error: any) {
      console.error("Error reporting delivery failure:", error);
      toast.error(
        error?.response?.data?.message || "فشل الإبلاغ عن فشل التسليم"
      );
    } finally {
      setUpdating(false);
    }
  };

  const handlePrintOrderDetails = async () => {
    if (!subOrder) return;

    setGeneratingInvoice(true);
    try {
      // Get order details HTML
      const orderDetailsHTML = await apiClient.getSubOrderDetailsHTML(subOrder.id);

      // Open in new window for printing
      const printWindow = window.open("", "_blank");
      if (printWindow) {
        printWindow.document.write(orderDetailsHTML);
        printWindow.document.close();
        printWindow.onload = () => {
          printWindow.print();
        };
      }
    } catch (error: any) {
      console.error("Error printing order details:", error);
      toast.error("فشل طباعة تفاصيل الطلب");
    } finally {
      setGeneratingInvoice(false);
    }
  };

  const handlePrintDeliveryNote = async () => {
    if (!subOrder) return;

    setGeneratingDeliveryNote(true);
    try {
      // Try to get delivery note HTML (endpoint will auto-create if needed)
      // If that fails, try generating first
      let deliveryNoteHTML: string;
      try {
        deliveryNoteHTML = await apiClient.getSubOrderDeliveryNoteHTML(subOrder.id);
      } catch (error: any) {
        // If HTML endpoint fails, try generating first, then get HTML
        try {
          const generateResponse = await apiClient.generateSubOrderDeliveryNote(subOrder.id);
          // If generate returns HTML, use it; otherwise fetch it
          if (generateResponse.html) {
            deliveryNoteHTML = generateResponse.html;
          } else {
            deliveryNoteHTML = await apiClient.getSubOrderDeliveryNoteHTML(subOrder.id);
          }
        } catch (generateError) {
          console.error("Error generating delivery note:", generateError);
          throw error; // Throw original error
        }
      }

      // Open in new window for printing
      const printWindow = window.open("", "_blank");
      if (printWindow) {
        printWindow.document.write(deliveryNoteHTML);
        printWindow.document.close();
        printWindow.onload = () => {
          printWindow.print();
        };
      }
    } catch (error: any) {
      console.error("Error printing delivery note:", error);
      const errorMessage = error?.response?.data?.message || error?.message || "فشل طباعة إذن التسليم";
      if (errorMessage.includes("SHIPPED") || errorMessage.includes("DELIVERED")) {
        toast.error("لا يمكن طباعة إذن التسليم إلا عندما تكون حالة الطلب: تم الشحن أو تم التوصيل");
      } else {
        toast.error(errorMessage);
      }
    } finally {
      setGeneratingDeliveryNote(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!subOrder) return null;

  // Check if delivery note can be printed (only for SHIPPED or DELIVERED statuses)
  const canPrintDeliveryNote = ["SHIPPED", "DELIVERED"].includes(subOrder.status);

  // Helper function to format address (handle both string and object formats)
  const formatAddress = (address: any): string => {
    if (!address) return "";
    if (typeof address === "string") return address;
    if (typeof address === "object") {
      const parts = [
        address.street,
        address.city,
        address.governorate,
        address.postalCode,
      ].filter(Boolean);
      return parts.join(", ");
    }
    return "";
  };

  const canUpdateStatus = nextStatusOptions[subOrder.status]?.length > 0;
  const nextStatus = nextStatusOptions[subOrder.status]?.[0];
  // Show print actions only after suborder is assigned (forced assignment)
  const canPrintDocuments = ["ASSIGNED", "SHIPPED", "DELIVERED"].includes(subOrder.status);

  return (
    <div className="space-y-6">
      <div className="bg-gradient-to-r from-primary/5 to-primary/10 p-6 rounded-lg border border-primary/20">
        <Button variant="outline" size="sm" asChild className="mb-4">
          <Link href="/dashboard/supplier-orders/accepted">
            <ArrowLeft className="mr-2 h-4 w-4" />
            رجوع إلى SubOrders المقبولة
          </Link>
        </Button>
        <div className="flex items-center gap-3">
          <div className="flex-1">
            <p className="text-sm uppercase tracking-[0.3em] text-primary font-semibold">
              SubOrder #{subOrder.id.slice(0, 8)}
            </p>
            <h1 className="text-3xl font-bold text-gray-900">
              طلب رقم: {subOrder.order?.orderNumber || subOrder.orderId}
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              تم الإنشاء في {new Date(subOrder.createdAt).toLocaleDateString("ar-EG", {
                year: "numeric",
                month: "long",
                day: "numeric",
              })}
            </p>
          </div>
          <Badge className={`${statusColors[subOrder.status]} text-white px-4 py-2 text-base`}>
            {statusLabels[subOrder.status] || subOrder.status}
          </Badge>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="border-t-4 border-t-green-500">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <DollarSign className="h-5 w-5" />
              التفاصيل المالية
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <DollarSign className="h-4 w-4 text-muted-foreground" />
                <div className="flex-1">
                  <p className="text-sm font-medium">الإجمالي (Total)</p>
                  <p className="text-xl font-bold">
                    {new Intl.NumberFormat("ar-EG", {
                      style: "currency",
                      currency: "EGP",
                    }).format(subOrder.total)}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 pl-6 pt-2 border-t">
                <div className="flex-1">
                  <p className="text-sm font-medium text-green-600">المبلغ الإجمالي</p>
                  <p className="text-2xl font-bold text-green-600">
                    {new Intl.NumberFormat("ar-EG", {
                      style: "currency",
                      currency: "EGP",
                    }).format(subOrder.total)}
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    المبلغ الإجمالي للطلب
                  </p>
                </div>
              </div>
            </div>

            <div className="border-t pt-4 mt-4">
              <p className="text-sm font-medium mb-3 text-muted-foreground">التواريخ المهمة</p>
              <div className="space-y-3">
                {subOrder.acceptedAt && (
                  <div className="flex items-center gap-2 text-sm">
                    <CheckCircle className="h-4 w-4 text-green-600" />
                    <div className="flex-1">
                      <span className="font-medium">تاريخ القبول:</span>
                      <span className="text-muted-foreground mr-2">
                        {new Date(subOrder.acceptedAt).toLocaleDateString("ar-EG", {
                          year: "numeric",
                          month: "short",
                          day: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                  </div>
                )}

                {subOrder.shippedAt && (
                  <div className="flex items-center gap-2 text-sm">
                    <Truck className="h-4 w-4 text-blue-600" />
                    <div className="flex-1">
                      <span className="font-medium">تاريخ الشحن:</span>
                      <span className="text-muted-foreground mr-2">
                        {new Date(subOrder.shippedAt).toLocaleDateString("ar-EG", {
                          year: "numeric",
                          month: "short",
                          day: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                  </div>
                )}

                {subOrder.deliveredAt && (
                  <div className="flex items-center gap-2 text-sm">
                    <Package className="h-4 w-4 text-purple-600" />
                    <div className="flex-1">
                      <span className="font-medium">تاريخ التوصيل:</span>
                      <span className="text-muted-foreground mr-2">
                        {new Date(subOrder.deliveredAt).toLocaleDateString("ar-EG", {
                          year: "numeric",
                          month: "short",
                          day: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                  </div>
                )}

                {subOrder.cashReceivedAt && (
                  <div className="flex items-center gap-2 text-sm">
                    <DollarSign className="h-4 w-4 text-green-600" />
                    <div className="flex-1">
                      <span className="font-medium">تاريخ استلام النقدية:</span>
                      <span className="text-muted-foreground mr-2">
                        {new Date(subOrder.cashReceivedAt).toLocaleDateString("ar-EG", {
                          year: "numeric",
                          month: "short",
                          day: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <User className="h-5 w-5" />
              معلومات العميل
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Customer Name */}
            <div className="flex items-start gap-3 p-3 bg-muted/50 rounded-lg">
              <User className="h-5 w-5 text-primary mt-0.5" />
              <div className="flex-1">
                <p className="text-xs text-muted-foreground mb-1">اسم العميل</p>
                <p className="font-medium text-base">
                  {subOrder.order?.user?.name || "غير متوفر"}
                </p>
              </div>
            </div>

            {/* Phone Number */}
            <div className="flex items-start gap-3 p-3 bg-muted/50 rounded-lg">
              <Phone className="h-5 w-5 text-green-600 mt-0.5" />
              <div className="flex-1">
                <p className="text-xs text-muted-foreground mb-1">رقم الهاتف</p>
                <p className="font-medium text-base direction-ltr text-right">
                  {subOrder.order?.user?.phone || "غير متوفر"}
                </p>
                {subOrder.order?.user?.phone && (
                  <a 
                    href={`tel:${subOrder.order?.user?.phone}`}
                    className="text-xs text-green-600 hover:underline mt-1 inline-block"
                  >
                    اتصال مباشر
                  </a>
                )}
              </div>
            </div>

            {/* Email */}
            <div className="flex items-start gap-3 p-3 bg-muted/50 rounded-lg">
              <Mail className="h-5 w-5 text-blue-600 mt-0.5" />
              <div className="flex-1">
                <p className="text-xs text-muted-foreground mb-1">البريد الإلكتروني</p>
                <p className="font-medium text-sm break-all">
                  {subOrder.order?.user?.email || "غير متوفر"}
                </p>
                {subOrder.order?.user?.email && (
                  <a 
                    href={`mailto:${subOrder.order?.user?.email}`}
                    className="text-xs text-blue-600 hover:underline mt-1 inline-block"
                  >
                    إرسال بريد إلكتروني
                  </a>
                )}
              </div>
            </div>

            {/* Shipping Address */}
            {subOrder.order?.shippingAddress && formatAddress(subOrder.order?.shippingAddress) && (
              <div className="flex items-start gap-3 p-3 bg-muted/50 rounded-lg border-r-4 border-orange-500">
                <MapPin className="h-5 w-5 text-orange-600 mt-0.5" />
                <div className="flex-1">
                  <p className="text-xs text-muted-foreground mb-1">عنوان التوصيل</p>
                  <p className="font-medium text-sm leading-relaxed">
                    {formatAddress(subOrder.order?.shippingAddress)}
                  </p>
                  <a 
                    href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(formatAddress(subOrder.order?.shippingAddress))}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-orange-600 hover:underline mt-2 inline-flex items-center gap-1"
                  >
                    <MapPin className="h-3 w-3" />
                    فتح في الخرائط
                  </a>
                </div>
              </div>
            )}

            {/* Billing Address (if different) */}
            {subOrder.order?.billingAddress && formatAddress(subOrder.order?.billingAddress) && 
             formatAddress(subOrder.order?.billingAddress) !== formatAddress(subOrder.order?.shippingAddress) && (
              <div className="flex items-start gap-3 p-3 bg-muted/50 rounded-lg">
                <Home className="h-5 w-5 text-purple-600 mt-0.5" />
                <div className="flex-1">
                  <p className="text-xs text-muted-foreground mb-1">عنوان الفوترة</p>
                  <p className="font-medium text-sm leading-relaxed">
                    {formatAddress(subOrder.order?.billingAddress)}
                  </p>
                </div>
              </div>
            )}

            {/* Order Notes */}
            {subOrder.order?.notes && (
              <div className="flex items-start gap-3 p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
                <StickyNote className="h-5 w-5 text-yellow-600 mt-0.5" />
                <div className="flex-1">
                  <p className="text-xs text-muted-foreground mb-1">ملاحظات العميل</p>
                  <p className="text-sm leading-relaxed text-yellow-900">
                    {subOrder.order?.notes}
                  </p>
                </div>
              </div>
            )}

            {/* Payment Method */}
            <div className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
              <div className="flex items-center gap-2">
                <DollarSign className="h-5 w-5 text-muted-foreground" />
                <span className="text-sm text-muted-foreground">طريقة الدفع</span>
              </div>
              <span className="font-medium">
                {subOrder.order?.paymentMethod === "CASH_ON_DELIVERY" ? "الدفع عند الاستلام" : "دفع إلكتروني"}
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="border-t-4 border-t-blue-500">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Package className="h-5 w-5" />
            المنتجات المطلوبة
          </CardTitle>
        </CardHeader>
        <CardContent>
          {subOrder.subOrderItems && subOrder.subOrderItems.length > 0 ? (
            <div className="space-y-3">
              {subOrder.subOrderItems.map((soi: any, index: number) => (
                <div
                  key={soi.id || index}
                  className="flex items-start gap-4 p-4 bg-muted/30 rounded-lg border border-muted hover:border-primary/30 transition-colors"
                >
                  <div className="flex-shrink-0 w-12 h-12 bg-primary/10 rounded-lg flex items-center justify-center">
                    <Package className="h-6 w-6 text-primary" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-base mb-1">
                      {soi.orderItem?.item?.name ||
                        soi.orderItem?.item?.nameAr ||
                        "منتج غير معروف"}
                    </p>
                    {soi.orderItem?.item?.sku && (
                      <p className="text-xs text-muted-foreground mb-2">
                        رمز المنتج: {soi.orderItem?.item?.sku}
                      </p>
                    )}
                    <div className="flex items-center gap-4 text-sm">
                      <div className="flex items-center gap-1">
                        <span className="text-muted-foreground">الكمية:</span>
                        <span className="font-semibold text-primary">
                          {soi.orderItem?.quantity || 0}
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        <span className="text-muted-foreground">سعر الوحدة:</span>
                        <span className="font-medium">
                          {new Intl.NumberFormat("ar-EG", {
                            style: "currency",
                            currency: "EGP",
                          }).format(soi.orderItem?.price || 0)}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <p className="text-xs text-muted-foreground mb-1">الإجمالي</p>
                    <p className="text-lg font-bold text-primary">
                      {new Intl.NumberFormat("ar-EG", {
                        style: "currency",
                        currency: "EGP",
                      }).format(
                        (soi.orderItem?.price || 0) *
                          (soi.orderItem?.quantity || 0)
                      )}
                    </p>
                  </div>
                </div>
              ))}
              
              {/* Total Summary */}
              <div className="mt-4 pt-4 border-t-2 border-primary/20">
                <div className="flex justify-between items-center p-4 bg-primary/5 rounded-lg">
                  <span className="text-lg font-semibold">إجمالي المنتجات</span>
                  <span className="text-2xl font-bold text-primary">
                    {new Intl.NumberFormat("ar-EG", {
                      style: "currency",
                      currency: "EGP",
                    }).format(subOrder.total)}
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div className="text-center py-12">
              <Package className="h-16 w-16 text-muted-foreground/30 mx-auto mb-4" />
              <p className="text-muted-foreground text-lg">لا توجد منتجات</p>
            </div>
          )}
        </CardContent>
      </Card>

      {canPrintDocuments && (
        <Card>
          <CardHeader>
            <CardTitle>الإجراءات</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-3">
              {canUpdateStatus && (
                <Button
                  onClick={() => setShowStatusDialog(true)}
                  disabled={updating}
                  className="flex items-center gap-2"
                >
                  <Truck className="h-4 w-4" />
                  تحديث الحالة إلى {statusLabels[nextStatus || ""]}
                </Button>
              )}

              {subOrder.status === "SHIPPED" && (
                <Button
                  onClick={() => setShowDeliveryFailureDialog(true)}
                  disabled={updating}
                  variant="destructive"
                  className="flex items-center gap-2"
                >
                  <Truck className="h-4 w-4" />
                  فشل التسليم
                </Button>
              )}

              <Button
                onClick={handlePrintOrderDetails}
                disabled={generatingInvoice}
                variant="outline"
                className="flex items-center gap-2"
              >
                {generatingInvoice ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Printer className="h-4 w-4" />
                )}
                طباعة تفاصيل الطلب
              </Button>

              {canPrintDeliveryNote && (
                <Button
                  onClick={handlePrintDeliveryNote}
                  disabled={generatingDeliveryNote}
                  variant="outline"
                  className="flex items-center gap-2"
                >
                  {generatingDeliveryNote ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <FileText className="h-4 w-4" />
                  )}
                  طباعة إذن التسليم
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Status Update Dialog */}
      <Dialog open={showStatusDialog} onOpenChange={setShowStatusDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>تحديث حالة SubOrder</DialogTitle>
            <DialogDescription>
              هل أنت متأكد من تحديث حالة SubOrder إلى{" "}
              <strong>{statusLabels[nextStatus || ""]}</strong>؟
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setShowStatusDialog(false)}
              disabled={updating}
            >
              إلغاء
            </Button>
            <Button
              onClick={() => handleStatusUpdate(nextStatus || "")}
              disabled={updating}
            >
              {updating ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  جاري التحديث...
                </>
              ) : (
                "تأكيد"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delivery Failure Dialog */}
      <Dialog open={showDeliveryFailureDialog} onOpenChange={setShowDeliveryFailureDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>الإبلاغ عن فشل التسليم</DialogTitle>
            <DialogDescription asChild>
              <div className="space-y-4">
                <div>
                  يرجى اختيار سبب فشل التسليم (إلزامي):
                </div>
                <Select
                  value={deliveryFailureReason}
                  onValueChange={setDeliveryFailureReason}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="اختر سبب فشل التسليم" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="CLIENT_NOT_AVAILABLE">العميل غير متواجد</SelectItem>
                    <SelectItem value="CLIENT_REFUSED">العميل رفض الاستلام</SelectItem>
                    <SelectItem value="PAYMENT_NOT_READY">الدفع غير جاهز</SelectItem>
                    <SelectItem value="SITE_NOT_READY">الموقع غير جاهز</SelectItem>
                    <SelectItem value="OTHER">أخرى</SelectItem>
                  </SelectContent>
                </Select>
                {(deliveryFailureReason === "OTHER" || deliveryFailureReason) && (
                  <div className="space-y-2">
                    <label className="text-sm font-medium">
                      ملاحظات {deliveryFailureReason === "OTHER" && "(إلزامي)"}:
                    </label>
                    <textarea
                      className="w-full min-h-[100px] p-2 border rounded-md"
                      value={deliveryFailureNotes}
                      onChange={(e) => setDeliveryFailureNotes(e.target.value)}
                      placeholder="أدخل تفاصيل إضافية..."
                      required={deliveryFailureReason === "OTHER"}
                    />
                  </div>
                )}
                <div className="text-sm text-muted-foreground bg-yellow-50 p-3 rounded-md">
                  ⚠️ ملاحظة: لن يتم حساب عمولة عند فشل التسليم. يمكن للمسؤول إعادة جدولة التسليم لاحقاً.
                </div>
              </div>
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setShowDeliveryFailureDialog(false);
                setDeliveryFailureReason("");
                setDeliveryFailureNotes("");
              }}
              disabled={updating}
            >
              إلغاء
            </Button>
            <Button
              onClick={handleReportDeliveryFailure}
              disabled={updating || !deliveryFailureReason || (deliveryFailureReason === "OTHER" && !deliveryFailureNotes.trim())}
              variant="destructive"
            >
              {updating ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  جاري الإبلاغ...
                </>
              ) : (
                "تأكيد فشل التسليم"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

