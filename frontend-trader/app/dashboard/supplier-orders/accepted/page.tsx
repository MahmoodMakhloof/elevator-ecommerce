"use client";

import { useState, useEffect } from "react";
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
import { apiClient } from "@/lib/api/client";
import { toast } from "react-hot-toast";
import { Loader2, Package, User, DollarSign } from "lucide-react";
import Link from "next/link";

interface SubOrder {
  id: string;
  status: string;
  total: number;
  createdAt: string;
  acceptedAt?: string | null;
  order: {
    orderNumber: string;
    user: {
      name: string;
      email: string;
    };
  };
  subOrderItems?: Array<{
    orderItem: {
      id: string;
      quantity: number;
      price: number;
      item?: {
        name: string;
        nameAr?: string;
      };
    };
  }>;
}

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

const statusOptions = [
  { value: "ALL", label: "جميع الحالات" },
  { value: "ASSIGNED", label: "مُسند" },
  { value: "ACCEPTED", label: "مقبول" },
  { value: "SHIPPED", label: "تم الشحن" },
  { value: "DELIVERED", label: "تم التسليم" },
  { value: "CASH_RECEIVED", label: "تم استلام النقد" },
  { value: "REJECTED", label: "مرفوض" },
];

export default function AcceptedOrdersPage() {
  const [subOrders, setSubOrders] = useState<SubOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>("ALL");

  const fetchSubOrders = async (status?: string) => {
    try {
      setLoading(true);
      // If status is "ALL", don't pass any status filter
      const filterStatus = status === "ALL" ? undefined : status;
      const traderSubOrders = await apiClient.getTraderSubOrders(filterStatus);
      setSubOrders(traderSubOrders || []);
    } catch (error) {
      console.error("Error fetching SubOrders:", error);
      toast.error("Failed to load SubOrders");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSubOrders(statusFilter);
  }, [statusFilter]);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">SubOrders الخاصة بي</h1>
          <p className="text-muted-foreground mt-2">
            جميع SubOrders المُسندة إليك
          </p>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-sm text-muted-foreground">فلترة حسب الحالة:</label>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-[180px]">
              <SelectValue placeholder="جميع الحالات" />
            </SelectTrigger>
            <SelectContent>
              {statusOptions.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {subOrders.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <Package className="h-12 w-12 text-muted-foreground mb-4" />
            <p className="text-lg font-medium text-muted-foreground">
              {statusFilter !== "ALL"
                ? `لا توجد SubOrders بالحالة المحددة`
                : "لا توجد SubOrders مُسندة إليك بعد"}
            </p>
            <p className="text-sm text-muted-foreground mt-2">
              {statusFilter !== "ALL"
                ? "جرب اختيار حالة أخرى أو اختر 'جميع الحالات' لعرض جميع SubOrders"
                : "سيتم إرسال SubOrders إليك عند توفرها"}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4">
          {subOrders.map((subOrder) => (
            <Card key={subOrder.id} className="hover:shadow-lg transition-shadow">
              <CardHeader>
                <div className="flex items-start justify-between">
                  <div>
                    <CardTitle className="text-xl">
                      SubOrder #{subOrder.id.slice(0, 8)}
                    </CardTitle>
                    <p className="text-sm text-muted-foreground mt-1">
                      Order: {subOrder.order?.orderNumber || "N/A"}
                    </p>
                    {subOrder.acceptedAt && (
                      <p className="text-xs text-muted-foreground mt-1">
                        Accepted: {new Date(subOrder.acceptedAt).toLocaleDateString("ar-EG", {
                          year: "numeric",
                          month: "long",
                          day: "numeric",
                        })}
                      </p>
                    )}
                    <p className="text-xs text-muted-foreground mt-1">
                      Created: {new Date(subOrder.createdAt).toLocaleDateString("ar-EG", {
                        year: "numeric",
                        month: "long",
                        day: "numeric",
                      })}
                    </p>
                  </div>
                  <Badge className={statusColors[subOrder.status] || "bg-gray-500"}>
                    {subOrder.status}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="flex items-center gap-2">
                    <User className="h-4 w-4 text-muted-foreground" />
                    <div>
                      <p className="text-sm font-medium">{subOrder.order?.user?.name || "N/A"}</p>
                      <p className="text-xs text-muted-foreground">
                        {subOrder.order?.user?.email || "N/A"}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Package className="h-4 w-4 text-muted-foreground" />
                    <div>
                      <p className="text-sm font-medium">
                        {subOrder.subOrderItems?.length || 0} منتجات
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {subOrder.subOrderItems?.reduce(
                          (sum, soi) => sum + (soi.orderItem?.quantity || 0),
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
                        {subOrder.total.toFixed(2)} جنيه
                      </p>
                      <p className="text-xs text-muted-foreground">الإجمالي</p>
                    </div>
                  </div>
                </div>

                {subOrder.subOrderItems && subOrder.subOrderItems.length > 0 && (
                  <div className="border-t pt-4">
                    <p className="text-sm font-medium mb-2">المنتجات:</p>
                    <div className="space-y-1">
                      {subOrder.subOrderItems.map((soi) => (
                        <div
                          key={soi.orderItem.id}
                          className="flex justify-between text-sm"
                        >
                          <span className="text-muted-foreground">
                            {soi.orderItem.item?.name || soi.orderItem.item?.nameAr || "منتج"} x{soi.orderItem.quantity}
                          </span>
                          <span>{soi.orderItem.price.toFixed(2)} جنيه</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="border-t pt-4 mt-4">
                  <Link href={`/dashboard/sub-orders/${subOrder.id}`}>
                    <Button variant="outline" className="w-full">
                      عرض تفاصيل SubOrder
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
