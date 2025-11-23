"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { apiClient } from "@/lib/api/client";
import { toast } from "react-hot-toast";
import { Package, ArrowLeft, Phone, Mail, MapPin, Loader2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Order, OrderItem } from "@/lib/types";

export default function OrderDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);

  const orderId = params.id as string;

  useEffect(() => {
    const fetchOrder = async () => {
      try {
        const response = await apiClient.getOrder(orderId);
        setOrder(response);
      } catch (error) {
        toast.error("Failed to load order");
        console.error(error);
      } finally {
        setLoading(false);
      }
    };

    if (orderId) {
      fetchOrder();
    }
  }, [orderId]);

  const handleStatusUpdate = async (status: string) => {
    if (!order) return;
    try {
      await apiClient.updateOrderStatus(order.id, status);
      toast.success("Order status updated successfully");
      const updatedOrder = await apiClient.getOrder(orderId);
      setOrder(updatedOrder);
    } catch (error) {
      console.error("Error updating order status:", error);
      toast.error("Failed to update order status");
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
      <div className="flex items-center justify-center py-12">
        <div className="text-center">
          <Package className="h-16 w-16 mx-auto text-muted-foreground/50 mb-4" />
          <h1 className="text-3xl font-bold mb-4">Order Not Found</h1>
          <Link
            href="/dashboard/orders"
            className="text-primary hover:text-primary/80 inline-flex items-center gap-2"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Orders
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight bg-gradient-to-r from-foreground to-foreground/70 bg-clip-text text-transparent">
            Order Details
          </h1>
          <p className="text-muted-foreground mt-2">
            Order #{order.id.slice(0, 8)}
          </p>
        </div>
        <Button variant="outline" asChild>
          <Link href="/dashboard/orders">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to Orders
          </Link>
        </Button>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        {/* Order Information */}
        <Card className="border-2 shadow-lg">
          <CardHeader>
            <CardTitle>Order Information</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Status</span>
              <Badge>{order.status}</Badge>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Payment Method</span>
              <span className="font-medium">{order.paymentMethod}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Date</span>
              <span className="font-medium">
                {new Date(order.createdAt).toLocaleString()}
              </span>
            </div>
            {order.notes && (
              <div>
                <span className="text-muted-foreground">Notes</span>
                <p className="mt-1 text-sm">{order.notes}</p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Customer Information */}
        <Card className="border-2 shadow-lg">
          <CardHeader>
            <CardTitle>Customer Information</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <span className="text-muted-foreground">Name</span>
              <p className="font-medium">{order.user?.name}</p>
            </div>
            {order.user?.email && (
              <div className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-muted-foreground" />
                <span className="text-sm">{order.user.email}</span>
              </div>
            )}
            {order.shippingAddress?.phone && (
              <div className="flex items-center gap-2">
                <Phone className="h-4 w-4 text-muted-foreground" />
                <span className="text-sm">{order.shippingAddress.phone}</span>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Shipping Address */}
      {order.shippingAddress && (
        <Card className="border-2 shadow-lg">
          <CardHeader>
            <CardTitle>Shipping Address</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-start gap-2">
              <MapPin className="h-5 w-5 text-muted-foreground mt-0.5" />
              <div>
                <p className="font-medium">{order.shippingAddress.name}</p>
                <p className="text-sm text-muted-foreground">
                  {order.shippingAddress.street}
                </p>
                <p className="text-sm text-muted-foreground">
                  {order.shippingAddress.city}, {order.shippingAddress.governorate}
                </p>
                {order.shippingAddress.zipCode && (
                  <p className="text-sm text-muted-foreground">
                    {order.shippingAddress.zipCode}
                  </p>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Order Items */}
      <Card className="border-2 shadow-lg">
        <CardHeader>
          <CardTitle>Order Items</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {order.items?.map((item: OrderItem) => (
              <div
                key={item.id}
                className="flex items-center justify-between border-b pb-4 last:border-0"
              >
                <div>
                  <p className="font-medium">{item.product.name}</p>
                  <p className="text-sm text-muted-foreground">
                    Quantity: {item.quantity} ×{" "}
                    {new Intl.NumberFormat("ar-EG", {
                      style: "currency",
                      currency: "EGP",
                    }).format(item.price)}
                  </p>
                </div>
                <p className="font-bold">
                  {new Intl.NumberFormat("ar-EG", {
                    style: "currency",
                    currency: "EGP",
                  }).format(item.price * item.quantity)}
                </p>
              </div>
            ))}
            <div className="flex justify-between border-t pt-4">
              <span className="text-lg font-bold">Total</span>
              <span className="text-lg font-bold text-primary">
                {new Intl.NumberFormat("ar-EG", {
                  style: "currency",
                  currency: "EGP",
                }).format(order.total)}
              </span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Status Actions */}
      {order.status === "PENDING" && (
        <div className="flex gap-2">
          <Button
            onClick={() => handleStatusUpdate("CONFIRMED")}
            className="shadow-lg hover:shadow-xl transition-all duration-300"
          >
            Confirm Order
          </Button>
          <Button
            variant="outline"
            onClick={() => handleStatusUpdate("CANCELLED")}
          >
            Cancel Order
          </Button>
        </div>
      )}
      {order.status === "CONFIRMED" && (
        <Button
          onClick={() => handleStatusUpdate("SHIPPED")}
          className="shadow-lg hover:shadow-xl transition-all duration-300"
        >
          Mark as Shipped
        </Button>
      )}
    </div>
  );
}

