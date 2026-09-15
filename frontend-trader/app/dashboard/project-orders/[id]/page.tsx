"use client";

import { useState, useEffect, useMemo } from "react";
import { useParams, useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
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
import {
  Loader2,
  Package,
  User,
  DollarSign,
  ArrowLeft,
  CheckCircle,
  FileText,
  Printer,
  Phone,
  Mail,
  MapPin,
  StickyNote,
  AlertTriangle,
  Calendar,
} from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";

// --- Configuration Maps ---
const statusColors: Record<string, string> = {
  PENDING: "bg-yellow-500",
  CONFIRMED: "bg-blue-500",
  ASSIGNED: "bg-orange-500",
  SHIPPED: "bg-purple-500",
  DELIVERED: "bg-indigo-500",
  DELIVERY_FAILED: "bg-red-600",
  CANCELLED: "bg-gray-500",
};

const getStatusLabels = (locale: 'ar' | 'en'): Record<string, string> => ({
  PENDING: locale === 'ar' ? "قيد الانتظار" : "Pending",
  CONFIRMED: locale === 'ar' ? "مؤكد" : "Confirmed",
  ASSIGNED: locale === 'ar' ? "مُسند" : "Assigned",
  SHIPPED: locale === 'ar' ? "تم الشحن" : "Shipped",
  DELIVERED: locale === 'ar' ? "تم التوصيل" : "Delivered",
  DELIVERY_FAILED: locale === 'ar' ? "فشل التسليم" : "Delivery Failed",
  CANCELLED: locale === 'ar' ? "ملغي" : "Cancelled",
});

const nextStatusOptions: Record<string, string[]> = {
  PENDING: ["CONFIRMED"],
  CONFIRMED: ["SHIPPED"],
  ASSIGNED: ["SHIPPED"],
  SHIPPED: ["DELIVERED"],
};

// Visual Stepper Order
const orderSteps = ["PENDING", "CONFIRMED", "ASSIGNED", "SHIPPED", "DELIVERED"];

export default function ProjectOrderDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const { locale, t: i18nT } = useI18n();
  const t = i18nT.projects;
  const tOrders = i18nT.orders;
  const tCommon = i18nT.common;
  const statusLabels = getStatusLabels(locale);
  const [projectOrder, setProjectOrder] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [selectedStatus, setSelectedStatus] = useState<string>("");
  const [showStatusDialog, setShowStatusDialog] = useState(false);
  const [showDeliveryFailureDialog, setShowDeliveryFailureDialog] = useState(false);
  const [deliveryFailureReason, setDeliveryFailureReason] = useState<string>("");
  const [deliveryFailureNotes, setDeliveryFailureNotes] = useState<string>("");
  const [generatingInvoice, setGeneratingInvoice] = useState(false);
  const [generatingDeliveryNote, setGeneratingDeliveryNote] = useState(false);

  const fetchProjectOrder = async () => {
    try {
      setLoading(true);
      const data = await apiClient.getProjectOrder(params.id as string);
      setProjectOrder(data);
      setSelectedStatus(data.status);
    } catch (error: any) {
      console.error("Error fetching ProjectOrder:", error);
      toast.error(t.loadOrderError);
      router.push("/dashboard/projects");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (params.id) {
      fetchProjectOrder();
    }
  }, [params.id]);

  // --- Calculations (Memoized) ---
  const orderFinancials = useMemo(() => {
    if (!projectOrder?.items) return { totalSupplier: 0, totalMargin: 0, totalFinal: 0, shippingCost: 0 };

    const totals = projectOrder.items.reduce(
      (acc: any, item: any) => {
        const quantity = item.quantity || 0;
        const unitPrice = item.unitPrice || 0;
        const sellingPrice = item.sellingPrice || unitPrice;
        
        const itemSupplierTotal = unitPrice * quantity;
        const itemSellingTotal = sellingPrice * quantity;
        const itemMargin = itemSellingTotal - itemSupplierTotal;

        acc.totalSupplier += itemSupplierTotal;
        acc.totalMargin += itemMargin;
        acc.totalFinal += itemSellingTotal;
        return acc;
      },
      { totalSupplier: 0, totalMargin: 0, totalFinal: 0 }
    );

    totals.shippingCost = projectOrder.shippingCost || 0;
    totals.totalFinal += totals.shippingCost;

    return totals;
  }, [projectOrder]);

  // --- Handlers ---

  const handleStatusUpdate = async () => {
    if (!projectOrder || !selectedStatus) return;
    setUpdating(true);
    try {
      await apiClient.updateProjectOrderStatus(projectOrder.id, selectedStatus);
      toast.success(t.statusUpdated);
      setShowStatusDialog(false);
      await fetchProjectOrder();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || t.statusUpdateError);
    } finally {
      setUpdating(false);
    }
  };

  const handleReportDeliveryFailure = async () => {
    if (!projectOrder || !deliveryFailureReason) return;
    setUpdating(true);
    try {
      await apiClient.reportProjectOrderDeliveryFailure(
        projectOrder.id,
        deliveryFailureReason,
        deliveryFailureNotes || undefined
      );
      toast.success(t.failureReportSuccess);
      setShowDeliveryFailureDialog(false);
      setDeliveryFailureReason("");
      setDeliveryFailureNotes("");
      await fetchProjectOrder();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || t.failureReportError);
    } finally {
      setUpdating(false);
    }
  };

  const handlePrintOrderDetails = async () => {
    if (!projectOrder) return;
    setGeneratingInvoice(true);
    try {
      const html = await apiClient.getProjectOrderInvoiceHTML(projectOrder.id);
      printHtml(html);
    } catch (error) {
      toast.error(t.printInvoiceError);
    } finally {
      setGeneratingInvoice(false);
    }
  };

  const handlePrintDeliveryNote = async () => {
    if (!projectOrder) return;
    setGeneratingDeliveryNote(true);
    try {
      // Logic: Try generate first, then fetch HTML
      try {
        const res = await apiClient.generateProjectOrderDeliveryNote(projectOrder.id);
        if (res.html) printHtml(res.html);
        else {
          const html = await apiClient.getProjectOrderDeliveryNoteHTML(projectOrder.id);
          printHtml(html);
        }
      } catch (e) {
        // If generate fails, try direct fetch
        const html = await apiClient.getProjectOrderDeliveryNoteHTML(projectOrder.id);
        printHtml(html);
      }
    } catch (error: any) {
      const msg = error?.response?.data?.message || error?.message || t.printDeliveryNoteError;
      toast.error(msg);
    } finally {
      setGeneratingDeliveryNote(false);
    }
  };

  const printHtml = (html: string) => {
    const win = window.open("", "_blank");
    if (win) {
      win.document.write(html);
      win.document.close();
      win.onload = () => win.print();
    }
  };

  const formatAddress = (address: any): string => {
    if (!address) return "";
    if (typeof address === "string") return address;
    if (typeof address === "object") {
      return [address.street, address.city, address.governorate, address.postalCode]
        .filter(Boolean)
        .join(", ");
    }
    return "";
  };

  // --- Render Helpers ---

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] gap-4">
        <Loader2 className="h-10 w-10 animate-spin text-primary" />
        <p className="text-muted-foreground">{t.loadingOrderData}</p>
      </div>
    );
  }

  if (!projectOrder) return null;

  const nextStatus = nextStatusOptions[projectOrder.status]?.[0];
  const canUpdateStatus = !!nextStatus;
  const currentStepIndex = orderSteps.indexOf(projectOrder.status);
  const isFailed = ["DELIVERY_FAILED", "CANCELLED"].includes(projectOrder.status);

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-10">
      {/* Header Section */}
      <div className="flex flex-col md:flex-row gap-4 md:items-center justify-between bg-white p-6 rounded-xl border shadow-sm">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <Button variant="ghost" size="icon" asChild className="h-8 w-8 -mr-2">
              <Link href="/dashboard/projects">
                <ArrowLeft className="h-4 w-4" />
              </Link>
            </Button>
            <Badge variant="outline" className="text-muted-foreground">
              {t.projectOrderNumber} #{projectOrder.id.slice(0, 8)}
            </Badge>
          </div>
          <h1 className="text-2xl font-bold tracking-tight">
            {t.orderNumber}: <span className="text-primary">{projectOrder.orderNumber}</span>
          </h1>
          <p className="text-sm text-muted-foreground mt-1 flex items-center gap-2">
            <Calendar className="h-3.5 w-3.5" />
            {t.orderCreated}: {new Date(projectOrder.createdAt).toLocaleDateString(locale === 'ar' ? 'ar-EG' : 'en-US')}
          </p>
        </div>
        
        <div className="flex items-center gap-3">
          <Badge className={cn("px-4 py-1.5 text-sm font-medium", statusColors[projectOrder.status])}>
            {statusLabels[projectOrder.status] || projectOrder.status}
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
                      {statusLabels[step]}
                    </span>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Action Bar */}
      <Card className="bg-slate-50 border-slate-200">
        <CardContent className="p-4 flex flex-wrap gap-3 items-center justify-end">
          <span className="text-sm font-medium text-muted-foreground ml-auto">{t.quickActionsLabel}:</span>
          
          <Button 
            variant="outline" 
            onClick={handlePrintOrderDetails}
            disabled={generatingInvoice}
            className="bg-white"
          >
            {generatingInvoice ? <Loader2 className="h-4 w-4 animate-spin" /> : <Printer className="h-4 w-4 ml-2" />}
            {t.printInvoiceBtn}
          </Button>

          <Button 
            variant="outline"
            onClick={handlePrintDeliveryNote}
            disabled={generatingDeliveryNote || !["SHIPPED", "DELIVERED"].includes(projectOrder.status)}
            className="bg-white"
          >
            {generatingDeliveryNote ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4 ml-2" />}
            {t.deliveryNoteBtn}
          </Button>

          {canUpdateStatus && (
            <Button 
              onClick={() => {
                setSelectedStatus(nextStatus);
                setShowStatusDialog(true);
              }}
              className="bg-primary hover:bg-primary/90"
            >
              {t.updateStatusBtn}: {statusLabels[nextStatus]}
            </Button>
          )}

          {projectOrder.status === "SHIPPED" && (
            <Button 
              variant="destructive"
              onClick={() => setShowDeliveryFailureDialog(true)}
            >
              <AlertTriangle className="h-4 w-4 ml-2" />
              {t.reportFailureBtn}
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
              {t.financialSummary}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid grid-cols-1 gap-4">
              <div className="flex items-center justify-between p-4 bg-blue-50/50 rounded-lg border border-blue-100">
                <div>
                  <p className="text-sm text-muted-foreground">{t.supplierDues}</p>
                  <p className="text-xs text-blue-600 mt-1">{t.amountTransferred}</p>
                </div>
                <p className="text-2xl font-bold text-blue-700">
                  {new Intl.NumberFormat(locale === 'ar' ? 'ar-EG' : 'en-US', { style: "currency", currency: "EGP", minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(orderFinancials.totalSupplier)}
                </p>
              </div>

              {projectOrder.status === "DELIVERED" && projectOrder.commissionAmount && (
                <div className="flex items-center justify-between p-4 bg-purple-50/50 rounded-lg border border-purple-100">
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-sm text-muted-foreground">{t.platformCommission}</p>
                      {projectOrder.commissionAccrued && (
                        <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200">
                          {t.accrued}
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-purple-600 mt-1">{t.totalMargin}</p>
                  </div>
                  <p className="text-2xl font-bold text-purple-700">
                    {new Intl.NumberFormat(locale === 'ar' ? 'ar-EG' : 'en-US', { style: "currency", currency: "EGP", minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(projectOrder.commissionAmount)}
                  </p>
                </div>
              )}

              {projectOrder.shippingCost > 0 && (
                <div className="flex items-center justify-between p-4 bg-orange-50/50 rounded-lg border border-orange-100">
                  <div>
                    <p className="text-sm text-muted-foreground">{t.shippingCostLabel}</p>
                    <p className="text-xs text-orange-600 mt-1">{t.deliveryExpenses}</p>
                  </div>
                  <p className="text-2xl font-bold text-orange-700">
                    {new Intl.NumberFormat(locale === 'ar' ? 'ar-EG' : 'en-US', { style: "currency", currency: "EGP", minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(projectOrder.shippingCost)}
                  </p>
                </div>
              )}

              <div className="flex items-center justify-between p-4 bg-green-50/50 rounded-lg border border-green-100 shadow-sm">
                <div>
                  <p className="text-sm font-medium text-gray-700">{t.orderTotalLabel}</p>
                  <p className="text-xs text-green-600 mt-1">{t.customerPrice}</p>
                </div>
                <p className="text-3xl font-extrabold text-green-700">
                  {new Intl.NumberFormat(locale === 'ar' ? 'ar-EG' : 'en-US', { style: "currency", currency: "EGP", minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(projectOrder.total)}
                </p>
              </div>
            </div>

            <div className="border-t pt-4">
              <h4 className="text-sm font-medium mb-3">{t.trackingHistory}</h4>
              <div className="space-y-2 text-sm">
                {projectOrder.shippedAt && (
                  <div className="flex justify-between text-muted-foreground">
                    <span>{t.shippedOn}</span>
                    <span>{new Date(projectOrder.shippedAt).toLocaleString(locale === 'ar' ? 'ar-EG' : 'en-US')}</span>
                  </div>
                )}
                {projectOrder.deliveredAt && (
                  <div className="flex justify-between text-green-600 font-medium">
                    <span>{t.deliveredOn}</span>
                    <span>{new Date(projectOrder.deliveredAt).toLocaleString(locale === 'ar' ? 'ar-EG' : 'en-US')}</span>
                  </div>
                )}
                {projectOrder.deliveryFailedAt && (
                  <div className="flex justify-between text-red-600 font-medium">
                    <span>{t.deliveryFailedOn}</span>
                    <span>{new Date(projectOrder.deliveryFailedAt).toLocaleString(locale === 'ar' ? 'ar-EG' : 'en-US')}</span>
                  </div>
                )}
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
              {t.customerData}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center gap-3 p-3 bg-gradient-to-r from-blue-50 to-indigo-50 rounded-lg border border-blue-100">
              <div className="h-12 w-12 rounded-full bg-blue-500 flex items-center justify-center shadow-sm">
                <User className="h-6 w-6 text-white" />
              </div>
              <div className="flex-1">
                <p className="font-bold text-lg text-gray-900">{projectOrder.user?.name || t.notAvailable}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{t.customerInformation}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {projectOrder.user?.phone && (
                <div className="p-3 bg-green-50 rounded-lg border border-green-100 hover:bg-green-100/50 transition-colors">
                  <div className="flex items-center gap-2 mb-1">
                    <Phone className="h-4 w-4 text-green-600" />
                    <span className="text-xs font-semibold text-green-800">{t.phoneNumber}</span>
                  </div>
                  <a 
                    href={`tel:${projectOrder.user.phone}`}
                    dir="ltr" 
                    className="text-base font-bold text-green-700 hover:text-green-800 hover:underline block"
                  >
                    {projectOrder.user.phone}
                  </a>
                  <p className="text-xs text-green-600 mt-1">{tOrders.clickToCall}</p>
                </div>
              )}
              {projectOrder.user?.email && (
                <div className="p-3 bg-blue-50 rounded-lg border border-blue-100 hover:bg-blue-100/50 transition-colors">
                  <div className="flex items-center gap-2 mb-1">
                    <Mail className="h-4 w-4 text-blue-600" />
                    <span className="text-xs font-semibold text-blue-800">{t.emailAddress}</span>
                  </div>
                  <a 
                    href={`mailto:${projectOrder.user.email}`}
                    className="text-sm font-medium text-blue-700 hover:text-blue-800 hover:underline block truncate"
                  >
                    {projectOrder.user.email}
                  </a>
                  <p className="text-xs text-blue-600 mt-1">{tOrders.clickToEmail}</p>
                </div>
              )}
            </div>

            {formatAddress(projectOrder.shippingAddress) && (
              <div className="p-4 bg-gradient-to-br from-orange-50 to-amber-50 rounded-lg border-2 border-orange-200 shadow-sm">
                <div className="flex items-start gap-3">
                  <div className="h-10 w-10 rounded-full bg-orange-500 flex items-center justify-center flex-shrink-0 shadow-sm">
                    <MapPin className="h-5 w-5 text-white" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-orange-900 mb-2 flex items-center gap-2">
                      <span>{t.deliveryAddressLabel}</span>
                      <a 
                        href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(formatAddress(projectOrder.shippingAddress))}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs text-orange-600 hover:text-orange-700 hover:underline flex items-center gap-1"
                        onClick={(e: React.MouseEvent) => e.stopPropagation()}
                      >
                        <MapPin className="h-3 w-3" />
                        {t.openMaps}
                      </a>
                    </p>
                    <p className="text-sm text-gray-800 leading-relaxed font-medium">
                      {formatAddress(projectOrder.shippingAddress)}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {projectOrder.notes && (
              <div className="p-4 bg-gradient-to-br from-yellow-50 to-amber-50 rounded-lg border-2 border-yellow-200 shadow-sm">
                <div className="flex items-start gap-3">
                  <div className="h-10 w-10 rounded-full bg-yellow-500 flex items-center justify-center flex-shrink-0 shadow-sm">
                    <StickyNote className="h-5 w-5 text-white" />
                  </div>
                  <div className="flex-1">
                    <p className="text-sm font-bold text-yellow-900 mb-2">{t.customerNotesLabel}</p>
                    <p className="text-sm text-gray-800 leading-relaxed whitespace-pre-wrap">{projectOrder.notes}</p>
                  </div>
                </div>
              </div>
            )}
            
            {projectOrder.paymentMethod && (
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <DollarSign className="h-4 w-4 text-slate-600" />
                    <span className="text-sm font-medium text-slate-700">{t.paymentMethodLabel}</span>
                  </div>
                  <Badge variant="outline" className="font-semibold">
                    {projectOrder.paymentMethod === "CASH_ON_DELIVERY" ? t.cashOnDelivery : t.electronicPayment}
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
            {t.productDetailsLabel}
          </CardTitle>
          <CardDescription>{t.productsCount}: {projectOrder.items?.length || 0}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border overflow-hidden">
            <table className="w-full text-sm text-right">
              <thead className="bg-gray-50 border-b">
                <tr>
                  <th className="p-3 font-medium text-muted-foreground">{t.productName}</th>
                  <th className="p-3 font-medium text-muted-foreground">{t.quantityLabel}</th>
                  <th className="p-3 font-medium text-muted-foreground">{t.supplierPriceUnit}</th>
                  <th className="p-3 font-medium text-muted-foreground">{t.sellingPriceUnit}</th>
                  <th className="p-3 font-medium text-muted-foreground">{t.totalAmount}</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {projectOrder.items?.map((item: any, i: number) => {
                  const qty = item.quantity || 0;
                  const supplierPrice = item.unitPrice || 0;
                  const sellPrice = item.sellingPrice || supplierPrice;
                  const total = sellPrice * qty;

                  return (
                    <tr key={item.id || i} className="hover:bg-gray-50/50">
                      <td className="p-3">
                        <p className="font-medium text-gray-900">{item.item?.name || item.item?.nameAr || item.name}</p>
                        <p className="text-xs text-muted-foreground">{t.skuLabel}: {item.item?.sku || "N/A"}</p>
                      </td>
                      <td className="p-3 font-medium">{qty}</td>
                      <td className="p-3 text-blue-600">
                        {new Intl.NumberFormat(locale === 'ar' ? 'ar-EG' : 'en-US', { style: "currency", currency: "EGP", minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(supplierPrice)}
                      </td>
                      <td className="p-3">
                        {new Intl.NumberFormat(locale === 'ar' ? 'ar-EG' : 'en-US', { style: "currency", currency: "EGP", minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(sellPrice)}
                      </td>
                      <td className="p-3 font-bold text-green-600">
                        {new Intl.NumberFormat(locale === 'ar' ? 'ar-EG' : 'en-US', { style: "currency", currency: "EGP", minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(total)}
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
            <DialogTitle>{t.updateStatusTitle}</DialogTitle>
            <DialogDescription>
              {t.statusChangeConfirm} <span className="font-bold text-primary">{statusLabels[selectedStatus]}</span>.
              {t.areSure}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setShowStatusDialog(false)}>{tCommon.cancel}</Button>
            <Button onClick={handleStatusUpdate} disabled={updating} className="bg-primary">
              {updating && <Loader2 className="h-4 w-4 ml-2 animate-spin" />}
              {t.confirmUpdateBtn}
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
              {t.reportFailureTitle}
            </DialogTitle>
            <DialogDescription>
              {t.reportFailureDesc}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">{t.mainReasonLabel}</label>
              <Select value={deliveryFailureReason} onValueChange={setDeliveryFailureReason}>
                <SelectTrigger>
                  <SelectValue placeholder={t.selectFailureReason} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="CUSTOMER_UNREACHABLE">{tOrders.customerUnreachable}</SelectItem>
                  <SelectItem value="CUSTOMER_REFUSED">{tOrders.customerRefused}</SelectItem>
                  <SelectItem value="WRONG_ADDRESS">{tOrders.wrongAddress}</SelectItem>
                  <SelectItem value="DAMAGED_ITEMS">{tOrders.damagedItems}</SelectItem>
                  <SelectItem value="OTHER">{tOrders.otherReason}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">{t.additionalNotesLabel}</label>
              <Textarea 
                placeholder={t.writeMoreDetails}
                value={deliveryFailureNotes}
                onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setDeliveryFailureNotes(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDeliveryFailureDialog(false)}>{tCommon.cancel}</Button>
            <Button variant="destructive" onClick={handleReportDeliveryFailure} disabled={updating || !deliveryFailureReason}>
              {updating && <Loader2 className="h-4 w-4 ml-2 animate-spin" />}
              {t.confirmFailureBtn}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </div>
  );
}
