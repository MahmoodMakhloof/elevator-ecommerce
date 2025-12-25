"use client";

import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { Order } from "@/lib/types";
import { apiClient } from "@/lib/api/client";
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
import { Loader2, ArrowLeft } from "lucide-react";
import { toast } from "react-hot-toast";

export default function OrderDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (id) {
      loadOrder();
    }
  }, [id]);

  const loadOrder = async () => {
    setLoading(true);
    try {
      const data = await apiClient.getOrder(id);
      console.log("Order data:", data);
      console.log("Order items:", (data as any)?.orderItems);
      setOrder(data);
    } catch (error) {
      console.error("Error loading order:", error);
      toast.error("Failed to load order details");
      router.push("/dashboard/orders");
    } finally {
      setLoading(false);
    }
  };

  const handleStatusUpdate = async (newStatus: string) => {
    if (!order) return;
    try {
      await apiClient.updateOrderStatus(order.id, newStatus);
      toast.success("Order status updated successfully");
      loadOrder();
    } catch (error: any) {
      const message =
        error.response?.data?.message ||
        error.message ||
        "Failed to update order";
      toast.error(message);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!order) {
    return (
      <div className="text-center py-12">
        <p className="text-muted-foreground text-lg">Order not found</p>
        <Button asChild className="mt-4">
          <Link href="/dashboard/orders">Back to Orders</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="outline" size="icon" asChild>
          <Link href="/dashboard/orders">
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </Button>
        <div>
          <h1 className="text-3xl md:text-4xl font-bold tracking-tight bg-gradient-to-r from-foreground to-foreground/70 bg-clip-text text-transparent">
            Order #{order.id.slice(0, 8)}
          </h1>
          <p className="text-muted-foreground text-base md:text-lg mt-2">
            Order Details
          </p>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card className="border-2 shadow-lg">
          <CardHeader>
            <CardTitle>Order Information</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <p className="text-sm text-muted-foreground">Status</p>
              <div className="flex items-center gap-2 mt-1">
                <Badge
                  variant={
                    order.status === "DELIVERED" ? "default" : "secondary"
                  }
                >
                  {order.status}
                </Badge>
                <Select value={order.status} onValueChange={handleStatusUpdate}>
                  <SelectTrigger className="w-[140px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="PENDING">Pending</SelectItem>
                    <SelectItem value="CONFIRMED">Confirmed</SelectItem>
                    <SelectItem value="PROCESSING">Processing</SelectItem>
                    <SelectItem value="SHIPPED">Shipped</SelectItem>
                    <SelectItem value="DELIVERED">Delivered</SelectItem>
                    <SelectItem value="CANCELLED">Cancelled</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Total</p>
              <p className="font-medium text-2xl text-primary">
                {new Intl.NumberFormat("ar-EG", {
                  style: "currency",
                  currency: "EGP",
                }).format(order.total || 0)}
              </p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Created At</p>
              <p className="font-medium">
                {new Date(order.createdAt).toLocaleString()}
              </p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Payment Status</p>
              <Badge
                variant={
                  order.paymentStatus === "PAID" ? "default" : "secondary"
                }
              >
                {order.paymentStatus}
              </Badge>
            </div>
            {(order as any).depositPaid && (
              <div>
                <p className="text-sm text-muted-foreground">Deposit Status</p>
                <Badge variant="default" className="bg-green-600">
                  ✓ Deposit Paid
                </Badge>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-2 shadow-lg">
          <CardHeader>
            <CardTitle>Customer Information</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <p className="text-sm text-muted-foreground">Name</p>
              <p className="font-medium">{order.user?.name}</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Email</p>
              <p className="font-medium">{order.user?.email}</p>
            </div>
            {order.shippingAddress && (
              <div>
                <p className="text-sm text-muted-foreground mb-2">
                  Shipping Address
                </p>
                <div className="font-medium space-y-1">
                  {order.shippingAddress.name && (
                    <p>{order.shippingAddress.name}</p>
                  )}
                  {order.shippingAddress.street && (
                    <p>{order.shippingAddress.street}</p>
                  )}
                  <p>
                    {order.shippingAddress.city}
                    {order.shippingAddress.city &&
                      order.shippingAddress.governorate &&
                      ", "}
                    {order.shippingAddress.governorate}
                  </p>
                  {order.shippingAddress.zipCode && (
                    <p>{order.shippingAddress.zipCode}</p>
                  )}
                  {order.shippingAddress.phone && (
                    <p className="text-muted-foreground">
                      {order.shippingAddress.phone}
                    </p>
                  )}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Deposit Details Section */}
      {(order as any).deposit && (
        <Card className="border-2 shadow-lg">
          <CardHeader>
            <CardTitle>Deposit Information</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              <div>
                <p className="text-sm text-muted-foreground">
                  Deposit Required
                </p>
                <p className="font-semibold">
                  {(order as any).deposit.required ? "Yes" : "No"}
                </p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Deposit Status</p>
                <Badge
                  variant={
                    (order as any).deposit.status === "PAID"
                      ? "default"
                      : (order as any).deposit.status === "EXPIRED"
                      ? "destructive"
                      : "secondary"
                  }
                >
                  {(order as any).deposit.status}
                </Badge>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Deposit Amount</p>
                <p className="font-semibold">
                  {new Intl.NumberFormat("ar-EG", {
                    style: "currency",
                    currency: "EGP",
                  }).format((order as any).deposit.amount || 0)}{" "}
                  ({(order as any).deposit.percentage}%)
                </p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Order Total</p>
                <p className="font-semibold">
                  {new Intl.NumberFormat("ar-EG", {
                    style: "currency",
                    currency: "EGP",
                  }).format((order as any).deposit.orderTotal || 0)}
                </p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">
                  Remaining Balance
                </p>
                <p className="font-semibold">
                  {new Intl.NumberFormat("ar-EG", {
                    style: "currency",
                    currency: "EGP",
                  }).format(
                    ((order as any).deposit.orderTotal || 0) -
                      ((order as any).deposit.amount || 0)
                  )}
                </p>
              </div>
              {(order as any).deposit.paidAt && (
                <div>
                  <p className="text-sm text-muted-foreground">Paid At</p>
                  <p className="text-sm font-medium">
                    {new Date((order as any).deposit.paidAt).toLocaleString()}
                  </p>
                </div>
              )}
              {(order as any).deposit.expiresAt &&
                !(order as any).deposit.paidAt && (
                  <div>
                    <p className="text-sm text-muted-foreground">Expires At</p>
                    <p className="text-sm text-yellow-600 font-medium">
                      {new Date(
                        (order as any).deposit.expiresAt
                      ).toLocaleString()}
                    </p>
                  </div>
                )}
            </div>

            {/* Payment Attempts */}
            {(order as any).payments && (order as any).payments.length > 0 && (
              <div className="border-t pt-4">
                <p className="text-sm font-semibold mb-2">Payment Attempts</p>
                <div className="space-y-2">
                  {(order as any).payments.map((payment: any) => (
                    <div
                      key={payment.id}
                      className="flex items-center justify-between text-sm p-2 rounded bg-muted/50"
                    >
                      <div>
                        <p className="font-medium">
                          {new Intl.NumberFormat("ar-EG", {
                            style: "currency",
                            currency: "EGP",
                          }).format(payment.amount || 0)}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {new Date(payment.createdAt).toLocaleString()}
                        </p>
                      </div>
                      <Badge
                        variant={
                          payment.status === "SUCCESS"
                            ? "default"
                            : payment.status === "FAILED"
                            ? "destructive"
                            : "secondary"
                        }
                      >
                        {payment.status}
                      </Badge>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <Card className="border-2 shadow-lg">
        <CardHeader>
          <CardTitle>Order Items</CardTitle>
        </CardHeader>
        <CardContent>
          {((order as any).orderItems && (order as any).orderItems.length > 0) ||
          (order.items && order.items.length > 0) ? (
            <div className="space-y-4">
              {((order as any).orderItems || order.items || []).map((item: any) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between border-b pb-4 last:border-0"
                >
                  <div className="flex-1">
                    <p className="font-medium">
                      {item.item?.name ||
                        item.product?.name ||
                        "Unknown Item"}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      Quantity: {item.quantity} ×{" "}
                      {new Intl.NumberFormat("ar-EG", {
                        style: "currency",
                        currency: "EGP",
                      }).format(item.price || 0)}
                    </p>
                    {item.item?.category && (
                      <p className="text-xs text-muted-foreground">
                        Category: {item.item.category.name}
                      </p>
                    )}
                  </div>
                  <div className="text-right">
                    <p className="font-bold">
                      {new Intl.NumberFormat("ar-EG", {
                        style: "currency",
                        currency: "EGP",
                      }).format(
                        item.subtotal || item.price * item.quantity || 0
                      )}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-muted-foreground text-center py-8">
              No items found in this order
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
