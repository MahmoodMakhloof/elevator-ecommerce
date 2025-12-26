"use client";

import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiClient } from "@/lib/api/client";
import { toast } from "react-hot-toast";
import {
    Loader2,
    Package,
    User,
    MapPin,
    Phone,
    Mail,
    ArrowLeft,
    Truck,
    CheckCircle2,
    Clock,
    Calendar,
    DollarSign,
    Printer,
    Download,
    CreditCard,
    FileText,
    Eye
} from "lucide-react";
import { formatCurrency } from "@/lib/utils";

interface OrderItem {
    id: string;
    itemId: string;
    quantity: number;
    price: number;
    subtotal: number;
    item?: {
        name: string;
        brand?: string;
        images?: string[];
    };
}

interface Payment {
    id: string;
    amount: number;
    status: string;
    paymentType: string;
    paymentMethod: string;
    createdAt: string;
}

interface Order {
    id: string;
    orderNumber: string;
    status: string;
    paymentStatus: string;
    paymentMethod: string;
    total: number;
    createdAt: string;
    shippingAddress: any;
    user: {
        name: string;
        email: string;
        phone?: string;
    };
    orderItems: OrderItem[];
    payments?: Payment[];
    deposit?: {
        amount: number;
        status: string;
        required: boolean;
    } | null;
}

const statusColors: Record<string, string> = {
    PENDING: "bg-yellow-500",
    CONFIRMED: "bg-blue-500",
    SHIPPED: "bg-purple-500",
    DELIVERED: "bg-green-500",
    CANCELLED: "bg-red-500",
};

export default function OrderDetailsPage() {
    const params = useParams();
    const router = useRouter();
    const [order, setOrder] = useState<Order | null>(null);
    const [loading, setLoading] = useState(true);
    const [updating, setUpdating] = useState(false);
    const [invoice, setInvoice] = useState<any>(null);
    const [loadingInvoice, setLoadingInvoice] = useState(false);

    const fetchOrder = async () => {
        try {
            setLoading(true);
            const data = await apiClient.getOrder(params.id as string);
            setOrder(data);
            
            // Fetch invoice if order is paid
            if (data.paymentStatus === "PAID" || data.paymentStatus === "DEPOSIT_PAID") {
                fetchInvoice(data.id);
            }
        } catch (error) {
            console.error("Error fetching order:", error);
            toast.error("فشل تحميل بيانات الطلب");
        } finally {
            setLoading(false);
        }
    };

    const fetchInvoice = async (orderId?: string) => {
        const targetOrderId = orderId || order?.id;
        if (!targetOrderId) return;
        try {
            setLoadingInvoice(true);
            const invoices = await apiClient.getInvoices();
            const orderInvoice = invoices.find((inv: any) => 
                inv.order?.id === targetOrderId || 
                inv.orderId === targetOrderId ||
                (inv.order?.orderNumber === order?.orderNumber)
            );
            if (orderInvoice) {
                setInvoice(orderInvoice);
            }
        } catch (error) {
            console.error("Error fetching invoice:", error);
        } finally {
            setLoadingInvoice(false);
        }
    };

    useEffect(() => {
        if (params.id) {
            fetchOrder();
        }
    }, [params.id]);

    const updateStatus = async (newStatus: string) => {
        try {
            setUpdating(true);
            await apiClient.updateOrderStatus(order!.id, newStatus);
            toast.success("تم تحديث حالة الطلب بنجاح");
            fetchOrder();
        } catch (error) {
            console.error("Error updating status:", error);
            toast.error("فشل تحديث حالة الطلب");
        } finally {
            setUpdating(false);
        }
    };

    const handleConfirmCashPayment = async () => {
        if (!order) return;
        
        const totalPaid = order.payments?.reduce((sum, p) => sum + (p.status === "COMPLETED" ? p.amount : 0), 0) || 0;
        const remaining = order.total - totalPaid;

        if (remaining <= 0) {
            toast.error("الطلب مدفوع بالكامل بالفعل");
            return;
        }

        if (!confirm(`هل تريد تأكيد استلام ${formatCurrency(remaining)} نقداً من العميل؟`)) {
            return;
        }

        try {
            setUpdating(true);
            const result = await apiClient.confirmCashPayment(order.id, remaining);
            
            // Check if order is now fully paid
            const newTotalPaid = totalPaid + remaining;
            const isFullyPaid = newTotalPaid >= order.total;
            
            await fetchOrder();
            // Fetch invoice after payment confirmation
            setTimeout(async () => {
                await fetchInvoice();
                
                // If invoice exists, send it to customer
                if (invoice) {
                    try {
                        const sendResult = await apiClient.sendInvoiceToCustomer(invoice.id);
                        if (sendResult.invoiceLink) {
                            // Show invoice link to trader so they can share it with customer
                            const shareMessage = `تم إنشاء رابط الفاتورة للعميل:\n${sendResult.invoiceLink}\n\nيمكنك مشاركة هذا الرابط مع العميل عبر WhatsApp أو SMS`;
                            if (confirm(`${shareMessage}\n\nهل تريد نسخ الرابط؟`)) {
                                navigator.clipboard.writeText(sendResult.invoiceLink);
                                toast.success("تم نسخ رابط الفاتورة");
                            }
                        }
                    } catch (error) {
                        console.error("Error sending invoice:", error);
                    }
                }
            }, 1500);
            
            if (isFullyPaid) {
                toast.success("✅ تم تأكيد استلام الدفع النقدي بنجاح - الطلب مكتمل الآن");
            } else {
                toast.success("✅ تم تأكيد استلام الدفع النقدي بنجاح");
            }
        } catch (error: any) {
            console.error("Error confirming cash payment:", error);
            toast.error(error?.response?.data?.message || "فشل تأكيد استلام الدفع");
        } finally {
            setUpdating(false);
        }
    };

    const handleViewInvoice = async () => {
        if (!invoice) {
            toast.error("الفاتورة غير متوفرة");
            return;
        }

        try {
            const html = await apiClient.getInvoiceHTML(invoice.id);
            const printWindow = window.open("", "_blank");
            if (printWindow) {
                printWindow.document.write(html);
                printWindow.document.close();
            }
        } catch (error) {
            console.error("Error loading invoice:", error);
            toast.error("فشل تحميل الفاتورة");
        }
    };

    const handleDownloadInvoice = async () => {
        if (!invoice) {
            toast.error("الفاتورة غير متوفرة");
            return;
        }

        try {
            const html = await apiClient.getInvoiceHTML(invoice.id);
            const blob = new Blob([html], { type: "text/html" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `invoice-${invoice.invoiceNumber || invoice.id}.html`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
        } catch (error) {
            console.error("Error downloading invoice:", error);
            toast.error("فشل تحميل الفاتورة");
        }
    };

    const handlePrint = () => {
        window.print();
    };

    const handleExport = () => {
        if (!order) return;
        
        const content = generateOrderPrintContent(order);
        const printWindow = window.open("", "_blank");
        if (printWindow) {
            printWindow.document.write(content);
            printWindow.document.close();
            printWindow.print();
        }
    };

    const generateOrderPrintContent = (order: Order) => {
        const shipping = typeof order.shippingAddress === 'string'
            ? JSON.parse(order.shippingAddress)
            : order.shippingAddress;
        
        const totalPaid = order.payments?.reduce((sum, p) => sum + (p.status === "COMPLETED" ? p.amount : 0), 0) || 0;
        const remaining = order.total - totalPaid;

        // Helper function to format currency in print content
        const formatCurrencyPrint = (amount: number) => {
            return new Intl.NumberFormat("ar-EG", {
                style: "currency",
                currency: "EGP",
            }).format(amount);
        };

        return `
<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
    <meta charset="UTF-8">
    <title>طلب ${order.orderNumber} - للدليفري</title>
    <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { font-family: 'Arial', 'Tahoma', sans-serif; padding: 30px; direction: rtl; background: #f5f5f5; }
        .container { max-width: 800px; margin: 0 auto; background: white; padding: 40px; box-shadow: 0 0 20px rgba(0,0,0,0.1); }
        .header { text-align: center; margin-bottom: 40px; border-bottom: 3px solid #2563eb; padding-bottom: 20px; }
        .header h1 { color: #1e40af; font-size: 28px; margin-bottom: 10px; }
        .header p { color: #64748b; font-size: 14px; margin: 5px 0; }
        .delivery-badge { background: #fef3c7; border: 2px solid #f59e0b; padding: 10px 20px; border-radius: 8px; text-align: center; margin-bottom: 30px; }
        .delivery-badge strong { color: #d97706; font-size: 18px; }
        .section { margin-bottom: 30px; padding: 20px; background: #f8fafc; border-radius: 8px; border-right: 4px solid #2563eb; }
        .section-title { font-weight: bold; font-size: 20px; margin-bottom: 15px; color: #1e40af; border-bottom: 2px solid #cbd5e1; padding-bottom: 8px; }
        .info-row { display: flex; justify-content: space-between; margin-bottom: 10px; padding: 8px 0; border-bottom: 1px dotted #cbd5e1; }
        .info-row span:first-child { font-weight: bold; color: #475569; }
        .info-row span:last-child { color: #1e293b; font-size: 16px; }
        .phone-highlight { background: #dbeafe; padding: 5px 10px; border-radius: 4px; font-weight: bold; color: #1e40af; }
        .address-box { background: white; padding: 15px; border-radius: 6px; border: 2px solid #e2e8f0; margin-top: 10px; }
        .address-box p { margin: 5px 0; font-size: 15px; }
        .items-table { width: 100%; border-collapse: collapse; margin-top: 15px; background: white; }
        .items-table th { background-color: #2563eb; color: white; padding: 12px; text-align: right; font-weight: bold; }
        .items-table td { border: 1px solid #e2e8f0; padding: 10px; text-align: right; }
        .items-table tr:nth-child(even) { background-color: #f8fafc; }
        .total-row { font-weight: bold; font-size: 18px; background-color: #dbeafe !important; color: #1e40af; }
        .payment-summary { background: #ecfdf5; border: 2px solid #10b981; padding: 15px; border-radius: 8px; margin-top: 15px; }
        .payment-summary .info-row { border-bottom: none; }
        .payment-summary .paid { color: #059669; font-weight: bold; }
        .payment-summary .remaining { color: #dc2626; font-weight: bold; font-size: 18px; }
        @media print { 
            body { background: white; padding: 0; }
            .no-print { display: none; }
            .container { box-shadow: none; padding: 20px; }
            .delivery-badge { page-break-inside: avoid; }
        }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>📦 تفاصيل الطلب للدليفري</h1>
            <p><strong>رقم الطلب:</strong> ${order.orderNumber}</p>
            <p><strong>التاريخ:</strong> ${new Date(order.createdAt).toLocaleString("ar-EG", { 
                year: 'numeric', 
                month: 'long', 
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit'
            })}</p>
            <p><strong>الحالة:</strong> ${order.status}</p>
        </div>

        <div class="delivery-badge">
            <strong>⚠️ مهم للدليفري:</strong> تأكد من استلام المبلغ المتبقي قبل التسليم
        </div>

        <div class="section">
            <div class="section-title">📞 معلومات العميل</div>
            <div class="info-row">
                <span>الاسم الكامل:</span>
                <span style="font-size: 18px; font-weight: bold;">${order.user.name}</span>
            </div>
            <div class="info-row">
                <span>رقم الهاتف:</span>
                <span class="phone-highlight">${order.user.phone || shipping?.phone || "غير متوفر"}</span>
            </div>
            <div class="info-row">
                <span>البريد الإلكتروني:</span>
                <span>${order.user.email}</span>
            </div>
        </div>

        <div class="section">
            <div class="section-title">📍 عنوان الشحن والتوصيل</div>
            <div class="address-box">
                <p><strong>الاسم:</strong> ${shipping?.fullName || order.user.name || "غير متوفر"}</p>
                <p><strong>الشارع:</strong> ${shipping?.street || "غير متوفر"}</p>
                <p><strong>المدينة:</strong> ${shipping?.city || "غير متوفر"}</p>
                <p><strong>المحافظة:</strong> ${shipping?.governorate || "غير متوفر"}</p>
                ${shipping?.postalCode ? `<p><strong>الرمز البريدي:</strong> ${shipping.postalCode}</p>` : ""}
            </div>
        </div>

        <div class="section">
            <div class="section-title">📋 تفاصيل المنتجات والأصناف</div>
            <table class="items-table">
                <thead>
                    <tr>
                        <th style="width: 40%;">اسم المنتج</th>
                        <th style="width: 15%;">الكمية</th>
                        <th style="width: 20%;">سعر الوحدة</th>
                        <th style="width: 25%;">الإجمالي</th>
                    </tr>
                </thead>
                <tbody>
                    ${order.orderItems.map((item, index) => `
                        <tr>
                            <td><strong>${item.item?.name || "منتج غير معروف"}</strong>${item.item?.brand ? `<br/><small style="color: #64748b;">العلامة التجارية: ${item.item.brand}</small>` : ""}</td>
                            <td style="font-weight: bold; font-size: 16px;">${item.quantity}</td>
                            <td>${formatCurrencyPrint(item.price)}</td>
                            <td><strong>${formatCurrencyPrint(item.subtotal)}</strong></td>
                        </tr>
                    `).join("")}
                    <tr class="total-row">
                        <td colspan="3" style="text-align: left; padding-right: 20px;"><strong>الإجمالي الكلي</strong></td>
                        <td><strong>${formatCurrencyPrint(order.total)}</strong></td>
                    </tr>
                </tbody>
            </table>
        </div>

        <div class="section">
            <div class="section-title">💰 معلومات الدفع والمالية</div>
            <div class="payment-summary">
                <div class="info-row">
                    <span>وسيلة الدفع:</span>
                    <span>${order.paymentMethod === "CASH_ON_DELIVERY" ? "الدفع عند الاستلام" : order.paymentMethod}</span>
                </div>
                <div class="info-row">
                    <span>حالة الدفع:</span>
                    <span style="font-weight: bold; color: ${order.paymentStatus === "PAID" ? "#059669" : order.paymentStatus === "DEPOSIT_PAID" ? "#f59e0b" : "#dc2626"};">
                        ${order.paymentStatus === "PAID" ? "✅ مدفوع بالكامل" : order.paymentStatus === "DEPOSIT_PAID" ? "⚠️ مدفوع جزئياً (عربون)" : "❌ غير مدفوع"}
                    </span>
                </div>
                <div class="info-row">
                    <span>إجمالي قيمة الطلب:</span>
                    <span style="font-size: 18px;"><strong>${formatCurrencyPrint(order.total)}</strong></span>
                </div>
                <div class="info-row">
                    <span class="paid">المبلغ المدفوع:</span>
                    <span class="paid" style="font-size: 18px;"><strong>${formatCurrencyPrint(totalPaid)}</strong></span>
                </div>
                ${remaining > 0 ? `
                <div class="info-row" style="background: #fee2e2; padding: 10px; border-radius: 6px; margin-top: 10px;">
                    <span class="remaining">⚠️ المبلغ المتبقي (يجب استلامه):</span>
                    <span class="remaining" style="font-size: 20px;"><strong>${formatCurrencyPrint(remaining)}</strong></span>
                </div>
                ` : ""}
                ${order.deposit && order.deposit.required ? `
                <div class="info-row">
                    <span>العربون المدفوع:</span>
                    <span><strong>${formatCurrencyPrint(order.deposit.amount)}</strong></span>
                </div>
                ` : ""}
            </div>
        </div>

        <div style="text-align: center; margin-top: 40px; padding-top: 20px; border-top: 2px solid #e2e8f0; color: #64748b; font-size: 12px;">
            <p>📄 تم إنشاء هذه الوثيقة تلقائياً من نظام إدارة الطلبات</p>
            <p>📞 للاستفسارات: support@montralifts.com</p>
        </div>
    </div>
</body>
</html>
        `;
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-[400px]">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
        );
    }

    if (!order) {
        return (
            <div className="text-center py-12">
                <Package className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                <h2 className="text-2xl font-bold">الطلب غير موجود</h2>
                <Button
                    variant="link"
                    onClick={() => router.back()}
                    className="mt-4"
                >
                    العودة للخلف
                </Button>
            </div>
        );
    }

    const shipping = typeof order.shippingAddress === 'string'
        ? JSON.parse(order.shippingAddress)
        : order.shippingAddress;

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                    <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => router.back()}
                        className="rounded-full"
                    >
                        <ArrowLeft className="h-5 w-5" />
                    </Button>
                    <div>
                        <h1 className="text-3xl font-bold tracking-tight">تفاصيل الطلب</h1>
                        <p className="text-muted-foreground mt-1">
                            رقم الطلب: {order.orderNumber}
                        </p>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    <div className="flex gap-2 no-print">
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={handleExport}
                            disabled={updating}
                            className="bg-blue-50 hover:bg-blue-100 border-blue-300"
                        >
                            <Printer className="h-4 w-4 mr-2" />
                            طباعة للدليفري
                        </Button>
                        {(order.paymentStatus === "PAID" || order.paymentStatus === "DEPOSIT_PAID") && invoice && (
                            <>
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={handleViewInvoice}
                                    disabled={loadingInvoice}
                                    className="bg-green-50 hover:bg-green-100 border-green-300"
                                >
                                    <Eye className="h-4 w-4 mr-2" />
                                    عرض فاتورة العميل
                                </Button>
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={handleDownloadInvoice}
                                    disabled={loadingInvoice}
                                    className="bg-blue-50 hover:bg-blue-100 border-blue-300"
                                >
                                    <FileText className="h-4 w-4 mr-2" />
                                    تحميل الفاتورة
                                </Button>
                            </>
                        )}
                    </div>
                    <Badge className={`${statusColors[order.status]} text-white px-3 py-1`}>
                        {order.status}
                    </Badge>
                </div>
            </div>

            <div className="grid gap-6 md:grid-cols-3">
                {/* Main Content */}
                <div className="md:col-span-2 space-y-6">
                    {/* Order Items */}
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <Package className="h-5 w-5 text-primary" />
                                المنتجات
                            </CardTitle>
                        </CardHeader>
                        <CardContent>
                            <div className="divide-y">
                                {order.orderItems.map((item) => (
                                    <div key={item.id} className="py-4 flex items-center justify-between">
                                        <div className="flex items-center gap-4">
                                            <div className="h-16 w-16 rounded-lg bg-muted flex items-center justify-center">
                                                {item.item?.images?.[0] ? (
                                                    <img
                                                        src={item.item.images[0]}
                                                        alt={item.item.name}
                                                        className="h-full w-full object-cover rounded-lg"
                                                    />
                                                ) : (
                                                    <Package className="h-8 w-8 text-muted-foreground" />
                                                )}
                                            </div>
                                            <div>
                                                <p className="font-semibold">{item.item?.name || "منتج"}</p>
                                                <p className="text-sm text-muted-foreground">
                                                    {item.item?.brand} | السعر: {formatCurrency(item.price)}
                                                </p>
                                            </div>
                                        </div>
                                        <div className="text-right">
                                            <p className="font-bold">x {item.quantity}</p>
                                            <p className="text-primary font-bold">
                                                {formatCurrency(item.subtotal)}
                                            </p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                            <div className="border-t mt-4 pt-4 space-y-2">
                                <div className="flex justify-between text-sm">
                                    <span className="text-muted-foreground">الإجمالي الفرعي</span>
                                    <span>{formatCurrency(order.total)}</span>
                                </div>
                                <div className="flex justify-between text-lg font-bold text-primary">
                                    <span>الإجمالي الكلي</span>
                                    <span>{formatCurrency(order.total)}</span>
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    {/* Action Card */}
                    <Card className="border-primary/20 bg-primary/5">
                        <CardHeader>
                            <CardTitle className="text-lg flex items-center gap-2">
                                <Truck className="h-5 w-5 text-primary" />
                                تحديث حالة الشحن
                            </CardTitle>
                        </CardHeader>
                        <CardContent>
                            <div className="flex flex-wrap gap-3">
                                {order.status === "CONFIRMED" && (
                                    <Button
                                        onClick={() => updateStatus("SHIPPED")}
                                        disabled={updating}
                                        className="flex-1"
                                    >
                                        {updating ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Truck className="mr-2 h-4 w-4" />}
                                        تم الشحن
                                    </Button>
                                )}
                                {order.status === "SHIPPED" && (
                                    <Button
                                        onClick={() => updateStatus("DELIVERED")}
                                        disabled={updating}
                                        className="flex-1 bg-green-600 hover:bg-green-700"
                                    >
                                        {updating ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-2 h-4 w-4" />}
                                        تم التوصيل
                                    </Button>
                                )}
                                {order.status !== "DELIVERED" && order.status !== "CANCELLED" && (
                                    <Button
                                        variant="destructive"
                                        onClick={() => updateStatus("CANCELLED")}
                                        disabled={updating}
                                        className="flex-1"
                                    >
                                        إلغاء الطلب
                                    </Button>
                                )}
                            </div>
                        </CardContent>
                    </Card>
                </div>

                {/* Sidebar Info */}
                <div className="space-y-6">
                    {/* Customer Info */}
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-lg flex items-center gap-2">
                                <User className="h-5 w-5 text-primary" />
                                معلومات العميل
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="flex items-start gap-3">
                                <User className="h-4 w-4 text-muted-foreground mt-1" />
                                <div>
                                    <p className="text-sm font-medium">الاسم</p>
                                    <p className="text-sm text-muted-foreground">{order.user.name}</p>
                                </div>
                            </div>
                            <div className="flex items-start gap-3">
                                <Mail className="h-4 w-4 text-muted-foreground mt-1" />
                                <div>
                                    <p className="text-sm font-medium">البريد الإلكتروني</p>
                                    <p className="text-sm text-muted-foreground">{order.user.email}</p>
                                </div>
                            </div>
                            <div className="flex items-start gap-3">
                                <Phone className="h-4 w-4 text-muted-foreground mt-1" />
                                <div>
                                    <p className="text-sm font-medium">رقم الهاتف</p>
                                    <p className="text-sm text-muted-foreground">{order.user.phone || shipping?.phone || "غير متوفر"}</p>
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    {/* Shipping Info */}
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-lg flex items-center gap-2">
                                <MapPin className="h-5 w-5 text-primary" />
                                عنوان الشحن
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-2">
                            <p className="text-sm font-semibold">{shipping?.fullName}</p>
                            <p className="text-sm text-muted-foreground">
                                {shipping?.street}, {shipping?.city}, {shipping?.governorate}
                            </p>
                            <div className="flex items-center gap-2 text-xs text-muted-foreground pt-2">
                                <Clock className="h-3 w-3" />
                                <span>طلب في: {new Date(order.createdAt).toLocaleString("ar-EG")}</span>
                            </div>
                        </CardContent>
                    </Card>

                    {/* Payment Info */}
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-lg flex items-center gap-2">
                                <DollarSign className="h-5 w-5 text-primary" />
                                معلومات الدفع
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-3">
                            <div className="flex justify-between items-center text-sm">
                                <span>وسيلة الدفع:</span>
                                <Badge variant="outline">{order.paymentMethod}</Badge>
                            </div>
                            <div className="flex justify-between items-center text-sm">
                                <span>حالة الدفع:</span>
                                <Badge
                                    variant={order.paymentStatus === "PAID" || order.paymentStatus === "DEPOSIT_PAID" ? "default" : "destructive"}
                                    className={order.paymentStatus === "PAID" || order.paymentStatus === "DEPOSIT_PAID" ? "bg-green-100 text-green-700 hover:bg-green-100" : ""}
                                >
                                    {order.paymentStatus}
                                </Badge>
                            </div>
                            <div className="border-t pt-3 space-y-2">
                                {(() => {
                                    const totalPaid = order.payments?.reduce((sum, p) => sum + (p.status === "COMPLETED" ? p.amount : 0), 0) || 0;
                                    const remaining = order.total - totalPaid;
                                    return (
                                        <>
                                            <div className="flex justify-between items-center">
                                                <span className="text-sm font-medium">إجمالي الطلب:</span>
                                                <span className="text-sm font-bold">{formatCurrency(order.total)}</span>
                                            </div>
                                            <div className="flex justify-between items-center text-green-600">
                                                <span className="text-sm font-medium">المدفوع:</span>
                                                <span className="text-sm font-bold">{formatCurrency(totalPaid)}</span>
                                            </div>
                                            {remaining > 0 && (
                                                <div className="flex justify-between items-center text-orange-600">
                                                    <span className="text-sm font-medium">الباقي:</span>
                                                    <span className="text-sm font-bold">{formatCurrency(remaining)}</span>
                                                </div>
                                            )}
                                            {order.deposit && order.deposit.required && (
                                                <div className="flex justify-between items-center text-sm text-muted-foreground">
                                                    <span>العربون:</span>
                                                    <span>{formatCurrency(order.deposit.amount)}</span>
                                                </div>
                                            )}
                                        </>
                                    );
                                })()}
                            </div>
                            {(() => {
                                const totalPaid = order.payments?.reduce((sum, p) => sum + (p.status === "COMPLETED" ? p.amount : 0), 0) || 0;
                                const remaining = order.total - totalPaid;
                                // All orders are Cash on Delivery, so always show button if there's remaining amount and order is shipped or confirmed
                                const needsPayment = remaining > 0 && (order.status === "SHIPPED" || order.status === "CONFIRMED" || order.status === "DELIVERED");
                                
                                if (needsPayment) {
                                    return (
                                        <Button
                                            onClick={handleConfirmCashPayment}
                                            disabled={updating}
                                            className="w-full mt-4 bg-green-600 hover:bg-green-700"
                                        >
                                            {updating ? (
                                                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                                            ) : (
                                                <CreditCard className="h-4 w-4 mr-2" />
                                            )}
                                            تأكيد استلام {formatCurrency(remaining)} نقداً من العميل
                                        </Button>
                                    );
                                }
                                
                                // Show invoice buttons if payment is complete
                                if ((order.paymentStatus === "PAID" || order.paymentStatus === "DEPOSIT_PAID") && invoice) {
                                    return (
                                        <div className="space-y-2 mt-4">
                                            <Button
                                                onClick={handleViewInvoice}
                                                disabled={loadingInvoice}
                                                variant="outline"
                                                className="w-full bg-green-50 hover:bg-green-100 border-green-300"
                                            >
                                                {loadingInvoice ? (
                                                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                                                ) : (
                                                    <Eye className="h-4 w-4 mr-2" />
                                                )}
                                                عرض فاتورة العميل
                                            </Button>
                                            <Button
                                                onClick={handleDownloadInvoice}
                                                disabled={loadingInvoice}
                                                variant="outline"
                                                className="w-full bg-blue-50 hover:bg-blue-100 border-blue-300"
                                            >
                                                <FileText className="h-4 w-4 mr-2" />
                                                تحميل الفاتورة
                                            </Button>
                                        </div>
                                    );
                                }
                                
                                return null;
                            })()}
                        </CardContent>
                    </Card>
                </div>
            </div>
        </div>
    );
}
