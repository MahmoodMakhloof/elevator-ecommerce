"use client";

import { printHtmlDocument } from "@/lib/print";

import { useState, useEffect, useMemo } from "react";
import { useParams, useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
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
import { useI18n } from "@/lib/i18n";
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
  AlertTriangle,
  Calendar,
  ChevronRight,
} from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";

// --- Configuration Maps ---
const statusColors: Record<string, string> = {
  PENDING_PAYMENT: "bg-yellow-500",
  CONFIRMED: "bg-blue-500",
  ASSIGNED: "bg-orange-500",
  ACCEPTED: "bg-green-500",
  SHIPPED: "bg-purple-500",
  DELIVERED: "bg-indigo-500",
  DELIVERY_FAILED: "bg-red-600",
  RE_SCHEDULED: "bg-yellow-600",
  CASH_RECEIVED: "bg-green-600",
  REJECTED: "bg-red-500",
  CANCELLED: "bg-gray-500",
};

const nextStatusOptions: Record<string, string[]> = {
  ASSIGNED: ["SHIPPED"],
  ACCEPTED: ["SHIPPED"],
  SHIPPED: ["DELIVERED"],
};

// Visual Stepper Order
const orderSteps = ["CONFIRMED", "ASSIGNED", "SHIPPED", "DELIVERED"];

export default function SubOrderDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const { t, locale } = useI18n();
  
  // Status label helper
  const getStatusLabel = (status: string) => {
    const statusMap: Record<string, string> = {
      PENDING_PAYMENT: t.orders.status.pending,
      CONFIRMED: t.orders.status.confirmed,
      ASSIGNED: t.orders.status.assigned,
      ACCEPTED: t.orders.status.accepted,
      SHIPPED: t.orders.status.shipped,
      DELIVERED: t.orders.status.delivered,
      DELIVERY_FAILED: t.orders.status.deliveryFailed,
      RE_SCHEDULED: t.orders.status.reScheduled,
      CASH_RECEIVED: t.orders.status.cashReceived,
      REJECTED: t.orders.status.rejected,
      CANCELLED: t.orders.status.cancelled,
    };
    return statusMap[status] || status;
  };
  
  const [shippingClass, setShippingClass] = useState("");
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
      toast.error(t.common.error);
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

  // --- Calculations (Memoized) ---
  const orderFinancials = useMemo(() => {
    if (!subOrder?.subOrderItems) return { totalSupplier: 0, totalMargin: 0, totalFinal: 0 };

    return subOrder.subOrderItems.reduce(
      (acc: any, soi: any) => {
        const quantity = soi.orderItem?.quantity || 0;
        const unitPrice = soi.orderItem?.price || 0;
        const unitSupplierPrice = soi.orderItem?.internalSupplierPrice || 0;
        
        // Logic: Margin = Sell Price - Supplier Price. Fallback to DB stored margin if logic fails.
        let unitMargin = unitPrice - unitSupplierPrice;
        if (unitMargin <= 0) unitMargin = soi.orderItem?.adminMargin || 0;

        acc.totalSupplier += unitSupplierPrice * quantity;
        acc.totalMargin += unitMargin * quantity;
        acc.totalFinal += unitPrice * quantity;
        return acc;
      },
      { totalSupplier: 0, totalMargin: 0, totalFinal: 0 }
    );
  }, [subOrder]);

  // --- Handlers ---

  const handleStatusUpdate = async () => {
    if (!subOrder || !selectedStatus) return;
    if (selectedStatus === "SHIPPED" && !shippingClass) { toast.error(locale === "ar" ? "اختر حجم الشحنة أولًا" : "Choose shipment size first"); return; }
    setUpdating(true);
    try {
      await apiClient.updateSubOrderStatus(subOrder.id, selectedStatus as any, selectedStatus === "SHIPPED" ? shippingClass : undefined);
      toast.success(t.orders.statusUpdatedSuccess);
      setShowStatusDialog(false);
      await fetchSubOrder();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || t.orders.statusUpdateFailed);
    } finally {
      setUpdating(false);
    }
  };

  const handleReportDeliveryFailure = async () => {
    if (!subOrder || !deliveryFailureReason) return;
    setUpdating(true);
    try {
      await apiClient.reportDeliveryFailure(subOrder.id, deliveryFailureReason, deliveryFailureNotes || undefined);
      toast.success(t.orders.failureReported);
      setShowDeliveryFailureDialog(false);
      setDeliveryFailureReason("");
      setDeliveryFailureNotes("");
      await fetchSubOrder();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || t.orders.operationFailed);
    } finally {
      setUpdating(false);
    }
  };

  const handlePrintOrderDetails = async () => {
    if (!subOrder) return;
    setGeneratingInvoice(true);
    try {
      const html = await apiClient.getSubOrderDetailsHTML(subOrder.id);
      printHtml(html);
    } catch (error) {
      toast.error(t.common.error);
    } finally {
      setGeneratingInvoice(false);
    }
  };

  const handlePrintDeliveryNote = async () => {
    if (!subOrder) return;
    setGeneratingDeliveryNote(true);
    try {
      // Logic: Try generate first, then fetch HTML
      try {
        const res = await apiClient.generateSubOrderDeliveryNote(subOrder.id);
        if (res.html) printHtml(res.html);
        else {
            const html = await apiClient.getSubOrderDeliveryNoteHTML(subOrder.id);
            printHtml(html);
        }
      } catch (e) {
        // If generate fails, try direct fetch
        const html = await apiClient.getSubOrderDeliveryNoteHTML(subOrder.id);
        printHtml(html);
      }
    } catch (error: any) {
      const msg = error?.response?.data?.message || error?.message || t.common.error;
      toast.error(msg);
    } finally {
      setGeneratingDeliveryNote(false);
    }
  };

  const printHtml = printHtmlDocument;

  const formatAddress = (address: any): string => {
    if (!address) return "";
    if (typeof address === "string") return address;
    if (typeof address === "object") {
      return [address.street, address.city, address.governorate, address.postalCode].filter(Boolean).join(", ");
    }
    return "";
  };

  // --- Render Helpers ---

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] gap-4">
        <Loader2 className="h-10 w-10 animate-spin text-primary" />
        <p className="text-muted-foreground">{t.orders.loadingData}</p>
      </div>
    );
  }

  if (!subOrder) return null;

  const nextStatus = nextStatusOptions[subOrder.status]?.[0];
  const canUpdateStatus = !!nextStatus;
  const currentStepIndex = orderSteps.indexOf(subOrder.status);
  const isFailed = ["DELIVERY_FAILED", "REJECTED", "CANCELLED"].includes(subOrder.status);

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-10">
      {["ASSIGNED", "ACCEPTED"].includes(subOrder.status) && <div className="rounded-lg border p-4 space-y-2">
        <label htmlFor="shipping-class" className="font-medium">{locale === "ar" ? "حجم الشحنة — يتم حساب السعر حسب المحافظة والمسافة" : "Shipment size — priced by destination and distance"}</label>
        <select id="shipping-class" className="block h-10 w-full rounded-md border bg-background px-3" value={shippingClass} onChange={(e) => setShippingClass(e.target.value)}>
          <option value="" disabled>{locale === "ar" ? "اختر حجم الشحنة" : "Choose shipment size"}</option>
          {[["SMALL", "صغيرة", "Small"], ["MEDIUM", "متوسطة (تروسيكل)", "Medium"], ["LARGE", "كبيرة", "Large"], ["VERY_LARGE", "كبيرة جدًا", "Very large"]].map(([value, ar, en]) => <option key={value} value={value}>{locale === "ar" ? ar : en}</option>)}
        </select>
      </div>}

      {/* Header Section */}
      <div className="flex flex-col md:flex-row gap-4 md:items-center justify-between bg-white p-6 rounded-xl border shadow-sm">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <Button variant="ghost" size="icon" asChild className="h-8 w-8 -mr-2">
          <Link href="/dashboard/supplier-orders/accepted">
                <ArrowLeft className="h-4 w-4" />
          </Link>
        </Button>
            <Badge variant="outline" className="text-muted-foreground">
              SubOrder #{subOrder.id.slice(0, 8)}
            </Badge>
          </div>
          <h1 className="text-2xl font-bold tracking-tight">
            {t.orders.orderNumber}: <span className="text-primary">{subOrder.order?.orderNumber || subOrder.orderId}</span>
            </h1>
          <p className="text-sm text-muted-foreground mt-1 flex items-center gap-2">
            <Calendar className="h-3.5 w-3.5" />
            {t.orders.createdOn}: {new Date(subOrder.createdAt).toLocaleDateString(locale === 'ar' ? 'ar-EG' : 'en-US')}
            </p>
          </div>
        
        <div className="flex items-center gap-3">
             <Badge className={cn("px-4 py-1.5 text-sm font-medium", statusColors[subOrder.status])}>
            {getStatusLabel(subOrder.status)}
          </Badge>
        </div>
      </div>

      {/* Progress Stepper (Only show if not failed/cancelled) */}
      {!isFailed && currentStepIndex !== -1 && (
        <Card>
          <CardContent className="pt-6">
            <div className="relative flex items-center justify-between w-full">
              <div className="absolute left-0 top-1/2 -translate-y-1/2 w-full h-1 bg-gray-100 -z-0" />
              <div 
                className="absolute right-0 top-1/2 -translate-y-1/2 h-1 bg-green-500 transition-all duration-500 -z-0"
                style={{ width: `${(currentStepIndex / (orderSteps.length - 1)) * 100}%` }}
              />
              
              {orderSteps.map((step, index) => {
                 const isCompleted = index <= currentStepIndex;
                 return (
                   <div key={step} className="flex flex-col items-center gap-2 z-10 bg-white px-2">
                     <div className={cn(
                       "w-8 h-8 rounded-full flex items-center justify-center border-2 transition-colors",
                       isCompleted ? "bg-green-500 border-green-500 text-white" : "bg-white border-gray-300 text-gray-300"
                     )}>
                       {isCompleted ? <CheckCircle className="h-5 w-5" /> : <div className="h-2.5 w-2.5 rounded-full bg-gray-300" />}
                     </div>
                     <span className={cn("text-xs font-medium", isCompleted ? "text-foreground" : "text-muted-foreground")}>
                       {getStatusLabel(step)}
                     </span>
                   </div>
                 )
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Action Bar */}
      <Card className="bg-slate-50 border-slate-200">
        <CardContent className="p-4 flex flex-wrap gap-3 items-center justify-end">
            <span className="text-sm font-medium text-muted-foreground ml-auto">{t.orders.quickActions}:</span>
            
            <Button 
                variant="outline" 
                onClick={handlePrintOrderDetails}
                disabled={generatingInvoice}
                className="bg-white"
            >
                {generatingInvoice ? <Loader2 className="h-4 w-4 animate-spin" /> : <Printer className="h-4 w-4 ml-2" />}
                {t.orders.printInvoice}
            </Button>

            <Button 
                variant="outline"
                onClick={handlePrintDeliveryNote}
                disabled={generatingDeliveryNote || !["SHIPPED", "DELIVERED"].includes(subOrder.status)}
                className="bg-white"
            >
                {generatingDeliveryNote ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4 ml-2" />}
                {t.orders.deliveryNote}
            </Button>

            {canUpdateStatus && (
                <Button 
                    onClick={() => {
                        setSelectedStatus(nextStatus);
                        setShowStatusDialog(true);
                    }}
                    className="bg-primary hover:bg-primary/90"
                >
                    {t.orders.updateStatusTo}: {getStatusLabel(nextStatus)}
                </Button>
            )}

            {subOrder.status === "SHIPPED" && (
                <Button 
                    variant="destructive"
                    onClick={() => setShowDeliveryFailureDialog(true)}
                >
                    <AlertTriangle className="h-4 w-4 ml-2" />
                    {t.orders.reportDeliveryFailure}
                </Button>
            )}
        </CardContent>
      </Card>

      <div className="grid gap-6 md:grid-cols-2">
        
        {/* Financial Details */}
        <Card className="h-full">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <DollarSign className="h-5 w-5 text-green-600" />
              {t.orders.financialSummary}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid grid-cols-1 gap-4">
                <div className="flex items-center justify-between p-4 bg-blue-50/50 rounded-lg border border-blue-100">
                    <div>
                        <p className="text-sm text-muted-foreground">{t.orders.supplierAmount}</p>
                        <p className="text-xs text-blue-600 mt-1">{t.orders.supplierAmountDesc}</p>
                </div>
                    <p className="text-2xl font-bold text-blue-700">
                        {new Intl.NumberFormat(locale === 'ar' ? 'ar-EG' : 'en-US', { style: "currency", currency: "EGP", minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(orderFinancials.totalSupplier)}
                    </p>
            </div>

                <div className="flex items-center justify-between p-4 bg-purple-50/50 rounded-lg border border-purple-100">
                    <div>
                        <p className="text-sm text-muted-foreground">{t.orders.platformCommission}</p>
                        <p className="text-xs text-purple-600 mt-1">{t.orders.totalMargin}</p>
                    </div>
                    <p className="text-2xl font-bold text-purple-700">
                        {new Intl.NumberFormat(locale === 'ar' ? 'ar-EG' : 'en-US', { style: "currency", currency: "EGP", minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(orderFinancials.totalMargin)}
                    </p>
                  </div>

                {subOrder.traderId && subOrder.shippingCost > 0 && (
                  <div className="flex items-center justify-between p-4 bg-orange-50/50 rounded-lg border border-orange-100">
                    <div>
                        <p className="text-sm text-muted-foreground">{t.orders.shippingCost}</p>
                        <p className="text-xs text-orange-600 mt-1">{t.orders.deliveryCost}</p>
                    </div>
                    <p className="text-2xl font-bold text-orange-700">
                        {new Intl.NumberFormat(locale === 'ar' ? 'ar-EG' : 'en-US', { style: "currency", currency: "EGP", minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(subOrder.shippingCost || 0)}
                    </p>
                  </div>
                )}

                <div className="flex items-center justify-between p-4 bg-green-50/50 rounded-lg border border-green-100 shadow-sm">
                    <div>
                        <p className="text-sm font-medium text-gray-700">{t.orders.orderTotalForCustomer}</p>
                        <p className="text-xs text-green-600 mt-1">{t.orders.priceForCustomer}</p>
                    </div>
                    <p className="text-3xl font-extrabold text-green-700">
                        {new Intl.NumberFormat(locale === 'ar' ? 'ar-EG' : 'en-US', { style: "currency", currency: "EGP", minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(orderFinancials.totalFinal)}
                    </p>
                    </div>
                  </div>

            <div className="border-t pt-4">
               <h4 className="text-sm font-medium mb-3">{t.orders.trackingLog}</h4>
               <div className="space-y-2 text-sm">
                 {subOrder.acceptedAt && <div className="flex justify-between text-muted-foreground"><span>{t.orders.acceptedAt}</span> <span>{new Date(subOrder.acceptedAt).toLocaleString(locale === 'ar' ? 'ar-EG' : 'en-US')}</span></div>}
                 {subOrder.shippedAt && <div className="flex justify-between text-muted-foreground"><span>{t.orders.shippedAt}</span> <span>{new Date(subOrder.shippedAt).toLocaleString(locale === 'ar' ? 'ar-EG' : 'en-US')}</span></div>}
                 {subOrder.deliveredAt && <div className="flex justify-between text-green-600 font-medium"><span>{t.orders.deliveredAt}</span> <span>{new Date(subOrder.deliveredAt).toLocaleString(locale === 'ar' ? 'ar-EG' : 'en-US')}</span></div>}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Customer Info */}
        <Card className="h-full">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-lg">
              <div className="h-9 w-9 rounded-full bg-blue-100 flex items-center justify-center">
                <User className="h-5 w-5 text-blue-600" />
              </div>
              {t.orders.customerInfo}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center gap-3 p-3 bg-gradient-to-r from-blue-50 to-indigo-50 rounded-lg border border-blue-100">
                <div className="h-12 w-12 rounded-full bg-blue-500 flex items-center justify-center shadow-sm">
                    <User className="h-6 w-6 text-white" />
                </div>
                <div className="flex-1">
                    <p className="font-bold text-lg text-gray-900">{subOrder.order?.user?.name || t.common.loading}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">{t.orders.customerDetails}</p>
                </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {subOrder.order?.user?.phone && (
                   <div className="p-3 bg-green-50 rounded-lg border border-green-100 hover:bg-green-100/50 transition-colors">
                     <div className="flex items-center gap-2 mb-1">
                       <Phone className="h-4 w-4 text-green-600" />
                       <span className="text-xs font-semibold text-green-800">{t.projects.phone}</span>
                     </div>
                     <a 
                       href={`tel:${subOrder.order.user.phone}`}
                       dir="ltr" 
                       className="text-base font-bold text-green-700 hover:text-green-800 hover:underline block"
                     >
                       {subOrder.order.user.phone}
                     </a>
                     <p className="text-xs text-green-600 mt-1">{t.orders.clickToCall}</p>
                   </div>
                 )}
                 {subOrder.order?.user?.email && (
                   <div className="p-3 bg-blue-50 rounded-lg border border-blue-100 hover:bg-blue-100/50 transition-colors">
                     <div className="flex items-center gap-2 mb-1">
                       <Mail className="h-4 w-4 text-blue-600" />
                       <span className="text-xs font-semibold text-blue-800">{t.projects.email}</span>
            </div>
                     <a 
                       href={`mailto:${subOrder.order.user.email}`}
                       className="text-sm font-medium text-blue-700 hover:text-blue-800 hover:underline block truncate"
                     >
                       {subOrder.order.user.email}
                     </a>
                     <p className="text-xs text-blue-600 mt-1">{t.orders.clickToEmail}</p>
                   </div>
                 )}
            </div>

            {formatAddress(subOrder.order?.shippingAddress) && (
              <div className="p-4 bg-gradient-to-br from-orange-50 to-amber-50 rounded-lg border-2 border-orange-200 shadow-sm">
                <div className="flex items-start gap-3">
                    <div className="h-10 w-10 rounded-full bg-orange-500 flex items-center justify-center flex-shrink-0 shadow-sm">
                      <MapPin className="h-5 w-5 text-white" />
                    </div>
                    <div className="flex-1 min-w-0">
                        <p className="text-sm font-bold text-orange-900 mb-2 flex items-center gap-2">
                          <span>عنوان التوصيل</span>
                          <a 
                            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(formatAddress(subOrder.order?.shippingAddress))}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs text-orange-600 hover:text-orange-700 hover:underline flex items-center gap-1"
                            onClick={(e: React.MouseEvent) => e.stopPropagation()}
                          >
                            <MapPin className="h-3 w-3" />
                            فتح في الخرائط
                          </a>
                        </p>
                        <p className="text-sm text-gray-800 leading-relaxed font-medium">
                            {formatAddress(subOrder.order?.shippingAddress)}
                        </p>
                    </div>
                </div>
              </div>
            )}

            {subOrder.order?.notes && (
                <div className="p-4 bg-gradient-to-br from-yellow-50 to-amber-50 rounded-lg border-2 border-yellow-200 shadow-sm">
                     <div className="flex items-start gap-3">
                        <div className="h-10 w-10 rounded-full bg-yellow-500 flex items-center justify-center flex-shrink-0 shadow-sm">
                          <StickyNote className="h-5 w-5 text-white" />
                        </div>
                        <div className="flex-1">
                            <p className="text-sm font-bold text-yellow-900 mb-2">ملاحظات العميل</p>
                            <p className="text-sm text-gray-800 leading-relaxed whitespace-pre-wrap">{subOrder.order.notes}</p>
                        </div>
                     </div>
                </div>
            )}
            
            {subOrder.order?.paymentMethod && (
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <DollarSign className="h-4 w-4 text-slate-600" />
                    <span className="text-sm font-medium text-slate-700">طريقة الدفع</span>
                  </div>
                  <Badge variant="outline" className="font-semibold">
                    {subOrder.order.paymentMethod === "CASH_ON_DELIVERY" ? "الدفع عند الاستلام" : "دفع إلكتروني"}
                  </Badge>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Items List */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Package className="h-5 w-5 text-primary" />
            تفاصيل المنتجات
          </CardTitle>
          <CardDescription>عدد المنتجات: {subOrder.subOrderItems?.length || 0}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border overflow-hidden">
            <table className="w-full text-sm text-right">
                <thead className="bg-gray-50 border-b">
                    <tr>
                        <th className="p-3 font-medium text-muted-foreground">المنتج</th>
                        <th className="p-3 font-medium text-muted-foreground">الكمية</th>
                        <th className="p-3 font-medium text-muted-foreground">سعر المورد (للوحدة)</th>
                        <th className="p-3 font-medium text-muted-foreground">سعر البيع (للوحدة)</th>
                        <th className="p-3 font-medium text-muted-foreground">الإجمالي</th>
                    </tr>
                </thead>
                <tbody className="divide-y">
                    {subOrder.subOrderItems?.map((soi: any, i: number) => {
                        const qty = soi.orderItem?.quantity || 0;
                        const supplierPrice = soi.orderItem?.internalSupplierPrice || 0;
                        const sellPrice = soi.orderItem?.price || 0;
                        const total = sellPrice * qty;

                        return (
                            <tr key={soi.id || i} className="hover:bg-gray-50/50">
                                <td className="p-3">
                                    <p className="font-medium text-gray-900">{soi.orderItem?.item?.name || soi.orderItem?.item?.nameAr}</p>
                                    <p className="text-xs text-muted-foreground">SKU: {soi.orderItem?.item?.sku || "N/A"}</p>
                                </td>
                                <td className="p-3 font-medium">{qty}</td>
                                <td className="p-3 text-blue-600">
                                    {new Intl.NumberFormat("ar-EG", { style: "currency", currency: "EGP", minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(supplierPrice)}
                                </td>
                                <td className="p-3">
                                    {new Intl.NumberFormat("ar-EG", { style: "currency", currency: "EGP", minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(sellPrice)}
                                </td>
                                <td className="p-3 font-bold text-green-600">
                                    {new Intl.NumberFormat("ar-EG", { style: "currency", currency: "EGP", minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(total)}
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
            </div>
        </CardContent>
      </Card>

      {/* --- Dialogs --- */}

      {/* Status Update Dialog */}
      <Dialog open={showStatusDialog} onOpenChange={setShowStatusDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>تحديث حالة الطلب</DialogTitle>
            <DialogDescription>
              سيتم تغيير حالة الطلب إلى <span className="font-bold text-primary">{getStatusLabel(selectedStatus)}</span>.
              هل أنت متأكد من المتابعة؟
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setShowStatusDialog(false)}>إلغاء</Button>
            <Button onClick={handleStatusUpdate} disabled={updating} className="bg-primary">
              {updating && <Loader2 className="h-4 w-4 ml-2 animate-spin" />}
              تأكيد التحديث
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delivery Failure Dialog */}
      <Dialog open={showDeliveryFailureDialog} onOpenChange={setShowDeliveryFailureDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="text-red-600 flex items-center gap-2">
                <AlertTriangle className="h-5 w-5" />
                الإبلاغ عن فشل التسليم
            </DialogTitle>
            <DialogDescription>
              يرجى توضيح سبب عدم القدرة على تسليم الطلب.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
                <label className="text-sm font-medium">السبب الرئيسي</label>
                <Select value={deliveryFailureReason} onValueChange={setDeliveryFailureReason}>
                  <SelectTrigger>
                        <SelectValue placeholder="اختر سبب الرفض/الفشل" />
                  </SelectTrigger>
                  {/* Values MUST match the backend DeliveryFailureReason enum
                      (report-delivery-failure.dto.ts). This list was copied from
                      the project-order reasons, so every choice but "Other"
                      failed with "Reason must be one of ...". Every reason other
                      than OTHER counts against the customer's trust score, so do
                      not add supplier-side causes (damaged goods, wrong address)
                      here without changing that rule too. */}
                  <SelectContent>
                        <SelectItem value="CLIENT_NOT_AVAILABLE">العميل مش موجود / مبيردش</SelectItem>
                        <SelectItem value="CLIENT_REFUSED">العميل رفض الاستلام</SelectItem>
                        <SelectItem value="PAYMENT_NOT_READY">العميل مش جاهز بالفلوس</SelectItem>
                        <SelectItem value="SITE_NOT_READY">الموقع مش جاهز للاستلام</SelectItem>
                        <SelectItem value="OTHER">سبب آخر</SelectItem>
                  </SelectContent>
                </Select>
            </div>
                  <div className="space-y-2">
                <label className="text-sm font-medium">
                  ملاحظات إضافية
                  {deliveryFailureReason === "OTHER" && (
                    <span className="text-red-600"> * (مطلوبة لسبب آخر)</span>
                  )}
                </label>
                <Textarea
                    placeholder="اكتب مزيد من التفاصيل..."
                      value={deliveryFailureNotes}
                      onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setDeliveryFailureNotes(e.target.value)}
                    />
                </div>
              </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDeliveryFailureDialog(false)}>إلغاء</Button>
            {/* The API rejects OTHER without notes; say so here instead of
                letting the request fail after the trader has pressed confirm. */}
            <Button
              variant="destructive"
              onClick={handleReportDeliveryFailure}
              disabled={
                updating ||
                !deliveryFailureReason ||
                (deliveryFailureReason === "OTHER" && !deliveryFailureNotes.trim())
              }
            >
              {updating && <Loader2 className="h-4 w-4 ml-2 animate-spin" />}
              تأكيد الفشل
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </div>
  );
}