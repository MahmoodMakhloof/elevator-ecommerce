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
    CreditCard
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

    const fetchOrder = async () => {
        try {
            setLoading(true);
            const data = await apiClient.getOrder(params.id as string);
            setOrder(data);
        } catch (error) {
            console.error("Error fetching order:", error);
            toast.error("فشل تحميل بيانات الطلب");
        } finally {
            setLoading(false);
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
            await apiClient.confirmCashPayment(order.id, remaining);
            toast.success("تم تأكيد استلام الدفع النقدي بنجاح");
            fetchOrder();
        } catch (error: any) {
            console.error("Error confirming cash payment:", error);
            toast.error(error?.response?.data?.message || "فشل تأكيد استلام الدفع");
        } finally {
            setUpdating(false);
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
    <title>طلب ${order.orderNumber}</title>
    <style>
        body { font-family: Arial, sans-serif; padding: 20px; direction: rtl; }
        .header { text-align: center; margin-bottom: 30px; border-bottom: 2px solid #000; padding-bottom: 20px; }
        .section { margin-bottom: 25px; }
        .section-title { font-weight: bold; font-size: 18px; margin-bottom: 10px; border-bottom: 1px solid #ccc; padding-bottom: 5px; }
        .info-row { display: flex; justify-content: space-between; margin-bottom: 8px; }
        .items-table { width: 100%; border-collapse: collapse; margin-top: 10px; }
        .items-table th, .items-table td { border: 1px solid #ddd; padding: 8px; text-align: right; }
        .items-table th { background-color: #f2f2f2; }
        .total-row { font-weight: bold; font-size: 16px; }
        @media print { .no-print { display: none; } }
    </style>
</head>
<body>
    <div class="header">
        <h1>تفاصيل الطلب</h1>
        <p>رقم الطلب: ${order.orderNumber}</p>
        <p>التاريخ: ${new Date(order.createdAt).toLocaleString("ar-EG")}</p>
    </div>

    <div class="section">
        <div class="section-title">معلومات العميل</div>
        <div class="info-row"><span>الاسم:</span><span>${order.user.name}</span></div>
        <div class="info-row"><span>البريد الإلكتروني:</span><span>${order.user.email}</span></div>
        <div class="info-row"><span>رقم الهاتف:</span><span>${order.user.phone || shipping?.phone || "غير متوفر"}</span></div>
    </div>

    <div class="section">
        <div class="section-title">عنوان الشحن</div>
        <div>${shipping?.fullName || ""}</div>
        <div>${shipping?.street || ""}, ${shipping?.city || ""}, ${shipping?.governorate || ""}</div>
    </div>

    <div class="section">
        <div class="section-title">المنتجات</div>
        <table class="items-table">
            <thead>
                <tr>
                    <th>المنتج</th>
                    <th>الكمية</th>
                    <th>السعر</th>
                    <th>الإجمالي</th>
                </tr>
            </thead>
            <tbody>
                ${order.orderItems.map(item => `
                    <tr>
                        <td>${item.item?.name || "منتج"}</td>
                        <td>${item.quantity}</td>
                        <td>${formatCurrencyPrint(item.price)}</td>
                        <td>${formatCurrencyPrint(item.subtotal)}</td>
                    </tr>
                `).join("")}
                                <tr class="total-row">
                    <td colspan="3">الإجمالي الكلي</td>
                    <td>${formatCurrencyPrint(order.total)}</td>
                </tr>
            </tbody>
        </table>
    </div>

    <div class="section">
        <div class="section-title">معلومات الدفع</div>
        <div class="info-row"><span>وسيلة الدفع:</span><span>${order.paymentMethod}</span></div>
        <div class="info-row"><span>حالة الدفع:</span><span>${order.paymentStatus}</span></div>
        <div class="info-row"><span>المبلغ المدفوع:</span><span>${formatCurrencyPrint(totalPaid)}</span></div>
        <div class="info-row"><span>المبلغ المتبقي:</span><span>${formatCurrencyPrint(remaining)}</span></div>
        ${order.deposit ? `
            <div class="info-row"><span>العربون:</span><span>${formatCurrencyPrint(order.deposit.amount)}</span></div>
        ` : ""}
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
                            onClick={handlePrint}
                            disabled={updating}
                        >
                            <Printer className="h-4 w-4 mr-2" />
                            طباعة
                        </Button>
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={handleExport}
                            disabled={updating}
                        >
                            <Download className="h-4 w-4 mr-2" />
                            تصدير
                        </Button>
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
                                // All orders are Cash on Delivery, so always show button if there's remaining amount and order is shipped
                                const needsPayment = remaining > 0 && (order.status === "SHIPPED" || order.status === "CONFIRMED");
                                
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
                                            تأكيد استلام {formatCurrency(remaining)} نقداً
                                        </Button>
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
