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
import { useI18n } from "@/lib/i18n";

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

export default function AcceptedOrdersPage() {
  const { t, locale } = useI18n();
  const [subOrders, setSubOrders] = useState<SubOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>("ALL");

  const statusOptions = [
    { value: "ALL", label: t.orders.allOrders },
    { value: "ASSIGNED", label: t.orders.status.assigned },
    { value: "ACCEPTED", label: t.orders.status.confirmed },
    { value: "SHIPPED", label: t.orders.status.shipped },
    { value: "DELIVERED", label: t.orders.status.delivered },
    { value: "CASH_RECEIVED", label: t.orders.status.cashReceived },
    { value: "DELIVERY_FAILED", label: t.orders.status.deliveryFailed },
    { value: "RE_SCHEDULED", label: t.orders.status.reScheduled },
    { value: "REJECTED", label: t.orders.status.cancelled },
  ];

  const fetchSubOrders = async (status?: string) => {
    try {
      setLoading(true);
      // If status is "ALL", don't pass any status filter
      const filterStatus = status === "ALL" ? undefined : status;
      const traderSubOrders = await apiClient.getTraderSubOrders(filterStatus);
      setSubOrders(traderSubOrders || []);
    } catch (error) {
      console.error("Error fetching SubOrders:", error);
      toast.error(t.common.error);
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
          <h1 className="text-3xl font-bold tracking-tight">{t.orders.myOrders}</h1>
          <p className="text-muted-foreground mt-2">
            {t.orders.allOrders}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-sm text-muted-foreground">{t.common.filter}:</label>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-[180px]">
              <SelectValue placeholder={t.orders.allOrders} />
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
              {t.orders.noOrders}
            </p>
            <p className="text-sm text-muted-foreground mt-2">
              {t.orders.noOrdersDescription}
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
                      {t.orders.orderNumber} #{subOrder.id.slice(0, 8)}
                    </CardTitle>
                    <p className="text-sm text-muted-foreground mt-1">
                      {t.orders.orderNumber}: {subOrder.order?.orderNumber || "N/A"}
                    </p>
                    {subOrder.acceptedAt && (
                      <p className="text-xs text-muted-foreground mt-1">
                        {t.orders.status.confirmed}: {new Date(subOrder.acceptedAt).toLocaleDateString(locale === 'ar' ? 'ar-EG' : 'en-US')}
                      </p>
                    )}
                    <p className="text-xs text-muted-foreground mt-1">
                      {t.projects.createdAt}: {new Date(subOrder.createdAt).toLocaleDateString(locale === 'ar' ? 'ar-EG' : 'en-US')}
                    </p>
                  </div>
                  <Badge className={statusColors[subOrder.status] || "bg-gray-500"}>
                    {statusOptions.find((option) => option.value === subOrder.status)?.label || subOrder.status}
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
                        {subOrder.subOrderItems?.length || 0} {t.common.items}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {subOrder.subOrderItems?.reduce(
                          (sum, soi) => sum + (soi.orderItem?.quantity || 0),
                          0
                        ) || 0}{" "}
                        {t.projects.quantity}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <DollarSign className="h-4 w-4 text-muted-foreground" />
                    <div>
                      <p className="text-sm font-medium">
                        {subOrder.total.toLocaleString("en-EG", { maximumFractionDigits: 0 })} {t.common.egp}
                      </p>
                      <p className="text-xs text-muted-foreground">{t.common.total}</p>
                    </div>
                  </div>
                </div>

                {subOrder.subOrderItems && subOrder.subOrderItems.length > 0 && (
                  <div className="border-t pt-4">
                    <p className="text-sm font-medium mb-2">{t.orders.orderItems}:</p>
                    <div className="space-y-1">
                      {subOrder.subOrderItems.map((soi) => (
                        <div
                          key={soi.orderItem.id}
                          className="flex justify-between text-sm"
                        >
                          <span className="text-muted-foreground">
                            {soi.orderItem.item?.name || soi.orderItem.item?.nameAr || t.common.items} x{soi.orderItem.quantity}
                          </span>
                          <span>{soi.orderItem.price.toLocaleString("en-EG", { maximumFractionDigits: 0 })} {t.common.egp}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="border-t pt-4 mt-4">
                  <Link href={`/dashboard/sub-orders/${subOrder.id}`}>
                    <Button variant="outline" className="w-full">
                      {t.orders.orderDetails}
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
