"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiClient } from "@/lib/api/client";
import { toast } from "react-hot-toast";
import { Loader2, Package, User, DollarSign } from "lucide-react";
import Link from "next/link";

interface Order {
  id: string;
  orderNumber: string;
  status: string;
  total: number;
  createdAt: string;
  user: {
    name: string;
    email: string;
  };
  orderItems?: Array<{
    id: string;
    quantity: number;
    price: number;
    item?: {
      name: string;
    };
  }>;
}

const statusColors: Record<string, string> = {
  PENDING: "bg-yellow-500",
  CONFIRMED: "bg-blue-500",
  SHIPPED: "bg-purple-500",
  DELIVERED: "bg-green-500",
  CANCELLED: "bg-red-500",
};

export default function AcceptedOrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchOrders = async () => {
    try {
      setLoading(true);
      const allOrders = await apiClient.getOrders();
      const acceptedOrders = allOrders.filter(
        (order: Order) =>
          order.status === "CONFIRMED" ||
          order.status === "SHIPPED" ||
          order.status === "DELIVERED"
      );
      setOrders(acceptedOrders);
    } catch (error) {
      console.error("Error fetching orders:", error);
      toast.error("Failed to load orders");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrders();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">طلباتي المقبولة</h1>
        <p className="text-muted-foreground mt-2">
          الطلبات التي قبلتها وتقوم بمعالجتها
        </p>
      </div>

      {orders.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <Package className="h-12 w-12 text-muted-foreground mb-4" />
            <p className="text-lg font-medium text-muted-foreground">
              لا توجد طلبات مقبولة بعد
            </p>
            <p className="text-sm text-muted-foreground mt-2">
              اقبل الطلبات المعلقة لرؤيتها هنا
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4">
          {orders.map((order) => (
            <Card key={order.id} className="hover:shadow-lg transition-shadow">
              <CardHeader>
                <div className="flex items-start justify-between">
                  <div>
                    <CardTitle className="text-xl">
                      {order.orderNumber}
                    </CardTitle>
                    <p className="text-sm text-muted-foreground mt-1">
                      {new Date(order.createdAt).toLocaleDateString("ar-EG", {
                        year: "numeric",
                        month: "long",
                        day: "numeric",
                      })}
                    </p>
                  </div>
                  <Badge className={statusColors[order.status]}>
                    {order.status}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="flex items-center gap-2">
                    <User className="h-4 w-4 text-muted-foreground" />
                    <div>
                      <p className="text-sm font-medium">{order.user.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {order.user.email}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Package className="h-4 w-4 text-muted-foreground" />
                    <div>
                      <p className="text-sm font-medium">
                        {order.orderItems?.length || 0} منتجات
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {order.orderItems?.reduce(
                          (sum, item) => sum + item.quantity,
                          0
                        ) || 0}{" "}
                        قطعة
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <DollarSign className="h-4 w-4 text-muted-foreground" />
                    <div>
                      <p className="text-sm font-medium">
                        {order.total.toFixed(2)} جنيه
                      </p>
                      <p className="text-xs text-muted-foreground">الإجمالي</p>
                    </div>
                  </div>
                </div>

                {order.orderItems && order.orderItems.length > 0 && (
                  <div className="border-t pt-4">
                    <p className="text-sm font-medium mb-2">المنتجات:</p>
                    <div className="space-y-1">
                      {order.orderItems.map((item) => (
                        <div
                          key={item.id}
                          className="flex justify-between text-sm"
                        >
                          <span className="text-muted-foreground">
                            {item.item?.name || "منتج"} x{item.quantity}
                          </span>
                          <span>{item.price.toFixed(2)} جنيه</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex gap-2 pt-2">
                  <Link
                    href={`/dashboard/orders/${order.id}`}
                    className="flex-1"
                  >
                    <Button variant="outline" className="w-full">
                      عرض التفاصيل
                    </Button>
                  </Link>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
