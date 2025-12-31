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
} from "lucide-react";
import Link from "next/link";

const statusColors: Record<string, string> = {
  PENDING_PAYMENT: "bg-yellow-500",
  CONFIRMED: "bg-blue-500",
  ASSIGNED: "bg-orange-500",
  ACCEPTED: "bg-green-500",
  SHIPPED: "bg-purple-500",
  DELIVERED: "bg-indigo-500",
  CASH_RECEIVED: "bg-green-600",
  REJECTED: "bg-red-500",
  CANCELLED: "bg-gray-500",
};

const statusLabels: Record<string, string> = {
  PENDING_PAYMENT: "في انتظار الدفع",
  CONFIRMED: "مؤكد",
  ASSIGNED: "مُسند",
  ACCEPTED: "مقبول",
  SHIPPED: "تم الشحن",
  DELIVERED: "تم التوصيل",
  CASH_RECEIVED: "تم استلام النقدية",
  REJECTED: "مرفوض",
  CANCELLED: "ملغي",
};

const nextStatusOptions: Record<string, string[]> = {
  ACCEPTED: ["SHIPPED"],
  SHIPPED: ["DELIVERED"],
  // DELIVERED -> CASH_RECEIVED is handled by confirm cash payment button, not status update
};

export default function SubOrderDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const [subOrder, setSubOrder] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [selectedStatus, setSelectedStatus] = useState<string>("");
  const [showStatusDialog, setShowStatusDialog] = useState(false);
  const [showCashDialog, setShowCashDialog] = useState(false);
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

  const handleConfirmCashPayment = async () => {
    if (!subOrder) return;

    setUpdating(true);
    try {
      await apiClient.confirmCashPaymentForSubOrder(subOrder.id);
      toast.success("تم تأكيد استلام النقدية بنجاح");
      setShowCashDialog(false);
      await fetchSubOrder();
    } catch (error: any) {
      console.error("Error confirming cash payment:", error);
      toast.error(
        error?.response?.data?.message || "فشل تأكيد استلام النقدية"
      );
    } finally {
      setUpdating(false);
    }
  };

  const handlePrintInvoice = async (type: 'client' | 'supplier' = 'supplier') => {
    if (!subOrder) return;

    setGeneratingInvoice(true);
    try {
      // Generate both invoices if they don't exist
      try {
        await apiClient.generateSubOrderInvoice(subOrder.id);
      } catch (error) {
        // Invoices might already exist, continue
      }

      // Get the requested invoice type
      let invoice;
      try {
        invoice = await apiClient.getSubOrderInvoice(subOrder.id, type);
      } catch (error) {
        // If invoice doesn't exist, try to generate again
        await apiClient.generateSubOrderInvoice(subOrder.id);
        invoice = await apiClient.getSubOrderInvoice(subOrder.id, type);
      }

      // Get invoice HTML
      const invoiceHTML = await apiClient.getInvoiceHTML(invoice.id);

      // Open in new window for printing
      const printWindow = window.open("", "_blank");
      if (printWindow) {
        printWindow.document.write(invoiceHTML);
        printWindow.document.close();
        printWindow.onload = () => {
          printWindow.print();
        };
      }
    } catch (error: any) {
      console.error("Error printing invoice:", error);
      toast.error("فشل طباعة الفاتورة");
    } finally {
      setGeneratingInvoice(false);
    }
  };

  const handlePrintDeliveryNote = async () => {
    if (!subOrder) return;

    setGeneratingDeliveryNote(true);
    try {
      // First, try to get existing delivery note
      let deliveryNote;
      try {
        deliveryNote = await apiClient.getSubOrderDeliveryNote(subOrder.id);
      } catch (error) {
        // If no delivery note exists, generate one
        deliveryNote = await apiClient.generateSubOrderDeliveryNote(subOrder.id);
      }

      // Get delivery note HTML
      const deliveryNoteHTML = await apiClient.getSubOrderDeliveryNoteHTML(subOrder.id);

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
      toast.error("فشل طباعة إذن التسليم");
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

  const canUpdateStatus = nextStatusOptions[subOrder.status]?.length > 0;
  const canConfirmCash =
    subOrder.status === "DELIVERED" && subOrder.order?.paymentMethod === "CASH_ON_DELIVERY";
  const nextStatus = nextStatusOptions[subOrder.status]?.[0];
  // Show print actions only after suborder is accepted
  const canPrintDocuments = ["ACCEPTED", "SHIPPED", "DELIVERED", "CASH_RECEIVED"].includes(subOrder.status);

  return (
    <div className="space-y-6">
      <div>
        <Button variant="outline" size="sm" asChild className="mb-4">
          <Link href="/dashboard/supplier-orders/accepted">
            <ArrowLeft className="mr-2 h-4 w-4" />
            رجوع إلى SubOrders المقبولة
          </Link>
        </Button>
        <div className="flex items-center gap-3">
          <div className="flex-1">
            <p className="text-sm uppercase tracking-[0.3em] text-primary">
              SubOrder #{subOrder.id.slice(0, 8)}
            </p>
            <h1 className="text-3xl font-semibold">
              SubOrder للطلب: {subOrder.order?.orderNumber || subOrder.orderId}
            </h1>
          </div>
          <Badge className={statusColors[subOrder.status]}>
            {statusLabels[subOrder.status] || subOrder.status}
          </Badge>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>معلومات SubOrder</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center gap-2">
              <DollarSign className="h-4 w-4 text-muted-foreground" />
              <div>
                <p className="text-sm font-medium">المبلغ الإجمالي</p>
                <p className="text-2xl font-bold text-primary">
                  {new Intl.NumberFormat("ar-EG", {
                    style: "currency",
                    currency: "EGP",
                  }).format(subOrder.total)}
                </p>
              </div>
            </div>

            {subOrder.acceptedAt && (
              <div>
                <p className="text-sm font-medium">تاريخ القبول</p>
                <p className="text-sm text-muted-foreground">
                  {new Date(subOrder.acceptedAt).toLocaleDateString("ar-EG", {
                    year: "numeric",
                    month: "long",
                    day: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </p>
              </div>
            )}

            {subOrder.shippedAt && (
              <div>
                <p className="text-sm font-medium">تاريخ الشحن</p>
                <p className="text-sm text-muted-foreground">
                  {new Date(subOrder.shippedAt).toLocaleDateString("ar-EG", {
                    year: "numeric",
                    month: "long",
                    day: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </p>
              </div>
            )}

            {subOrder.deliveredAt && (
              <div>
                <p className="text-sm font-medium">تاريخ التوصيل</p>
                <p className="text-sm text-muted-foreground">
                  {new Date(subOrder.deliveredAt).toLocaleDateString("ar-EG", {
                    year: "numeric",
                    month: "long",
                    day: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </p>
              </div>
            )}

            {subOrder.cashReceivedAt && (
              <div>
                <p className="text-sm font-medium">تاريخ استلام النقدية</p>
                <p className="text-sm text-muted-foreground">
                  {new Date(subOrder.cashReceivedAt).toLocaleDateString("ar-EG", {
                    year: "numeric",
                    month: "long",
                    day: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>معلومات العميل</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center gap-2">
              <User className="h-4 w-4 text-muted-foreground" />
              <div>
                <p className="text-sm font-medium">
                  {subOrder.order?.user?.name || "عميل"}
                </p>
                <p className="text-sm text-muted-foreground">
                  {subOrder.order?.user?.email || "غير متاح"}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>المنتجات</CardTitle>
        </CardHeader>
        <CardContent>
          {subOrder.subOrderItems && subOrder.subOrderItems.length > 0 ? (
            <div className="space-y-4">
              {subOrder.subOrderItems.map((soi: any, index: number) => (
                <div
                  key={soi.id || index}
                  className="flex items-center justify-between border-b pb-4 last:border-0"
                >
                  <div className="flex-1">
                    <p className="font-medium">
                      {soi.orderItem?.item?.name ||
                        soi.orderItem?.item?.nameAr ||
                        "منتج غير معروف"}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      الكمية: {soi.orderItem?.quantity || 0}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-medium">
                      {new Intl.NumberFormat("ar-EG", {
                        style: "currency",
                        currency: "EGP",
                      }).format(soi.orderItem?.price || 0)}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      المجموع:{" "}
                      {new Intl.NumberFormat("ar-EG", {
                        style: "currency",
                        currency: "EGP",
                      }).format((soi.orderItem?.price || 0) * (soi.orderItem?.quantity || 0))}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-center text-muted-foreground py-8">
              لا توجد منتجات
            </p>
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

              {canConfirmCash && (
                <Button
                  onClick={() => setShowCashDialog(true)}
                  disabled={updating}
                  variant="default"
                  className="flex items-center gap-2 bg-green-600 hover:bg-green-700"
                >
                  <CheckCircle className="h-4 w-4" />
                  تأكيد استلام النقدية
                </Button>
              )}

              <Button
                onClick={() => handlePrintInvoice('client')}
                disabled={generatingInvoice}
                variant="outline"
                className="flex items-center gap-2"
              >
                {generatingInvoice ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Receipt className="h-4 w-4" />
                )}
                طباعة فاتورة العميل
              </Button>

              <Button
                onClick={() => handlePrintInvoice('supplier')}
                disabled={generatingInvoice}
                variant="outline"
                className="flex items-center gap-2"
              >
                {generatingInvoice ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Receipt className="h-4 w-4" />
                )}
                طباعة فاتورة المورد
              </Button>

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

      {/* Cash Payment Confirmation Dialog */}
      <Dialog open={showCashDialog} onOpenChange={setShowCashDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>تأكيد استلام النقدية</DialogTitle>
            <DialogDescription>
              هل أنت متأكد من تأكيد استلام النقدية بقيمة{" "}
              <strong>
                {new Intl.NumberFormat("ar-EG", {
                  style: "currency",
                  currency: "EGP",
                }).format(subOrder.total)}
              </strong>
              ؟
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setShowCashDialog(false)}
              disabled={updating}
            >
              إلغاء
            </Button>
            <Button
              onClick={handleConfirmCashPayment}
              disabled={updating}
              className="bg-green-600 hover:bg-green-700"
            >
              {updating ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  جاري التأكيد...
                </>
              ) : (
                "تأكيد"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

