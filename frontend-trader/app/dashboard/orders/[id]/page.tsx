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
    DollarSign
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
                                الدفع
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
                        </CardContent>
                    </Card>
                </div>
            </div>
        </div>
    );
}
