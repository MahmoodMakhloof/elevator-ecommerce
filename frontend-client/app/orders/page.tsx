"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiClient } from "@/lib/api/client";
import type { Order } from "@/lib/types";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { formatCurrency, formatDate } from "@/lib/utils";
import { useAuthStore } from "@/lib/store/auth.store";
import { PackageX } from "lucide-react";

const getStatusClassName = (status: string) => {
  switch (status) {
    case "DELIVERED":
      return "bg-green-600 hover:bg-green-700 text-white";
    case "SHIPPED":
      return "bg-blue-600 hover:bg-blue-700 text-white";
    case "CONFIRMED":
      return "bg-purple-600 hover:bg-purple-700 text-white";
    case "CANCELLED":
      return "bg-red-600 hover:bg-red-700 text-white";
    case "PENDING":
    default:
      return "bg-orange-500 hover:bg-orange-600 text-white";
  }
};

const getItems = (order: any) => order.items ?? order.orderItems ?? [];

export default function OrdersPage() {
  const router = useRouter();
  const { user, token, fetchUser } = useAuthStore();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    // Wait for hydration from localStorage
    if (!mounted) return;
    
    // If no token, user is definitely not logged in
    if (!token) {
      router.push("/login?redirect=/orders");
      return;
    }

    // If token exists but no user, try to fetch user
    if (token && !user) {
      fetchUser().catch(() => {
        // If fetch fails, token is invalid, redirect to login
        router.push("/login?redirect=/orders");
      });
      return;
    }

    // User is logged in, load orders
    if (user) {
      const loadOrders = async () => {
        setLoading(true);
        try {
          const data = await apiClient.getOrders();
          setOrders(data.data ?? data);
        } finally {
          setLoading(false);
        }
      };

      loadOrders();
    }
  }, [mounted, user, token, router, fetchUser]);

  if (!mounted) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="text-muted-foreground">Loading...</div>
      </div>
    );
  }

  if (!token) {
    return null; // Will redirect to login
  }

  if (!user) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="text-muted-foreground">Loading user...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs uppercase tracking-[0.3em] text-primary">
            Orders
          </p>
          <h1 className="text-3xl font-semibold">Track fulfillment</h1>
        </div>
        <Button variant="outline" asChild>
          <Link href="/returns">
            <PackageX className="mr-2 h-4 w-4" />
            My Returns
          </Link>
        </Button>
      </div>

      {loading ? (
        <div className="space-y-4">
          {Array.from({ length: 3 }).map((_, idx) => (
            <Skeleton key={idx} className="h-32 rounded-3xl" />
          ))}
        </div>
      ) : orders.length === 0 ? (
        <Card className="p-8 text-center text-muted-foreground">
          <p>No orders yet.</p>
          <Link href="/items" className="text-primary">
            Start shopping →
          </Link>
        </Card>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => (
            <Card key={order.id} className="transition hover:border-primary/50">
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>Order #{order.id.slice(-6)}</CardTitle>
                <Badge className={getStatusClassName(order.status)}>
                  {order.status}
                </Badge>
              </CardHeader>
              <CardContent className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
                <div>
                  <p>{formatDate(order.createdAt)}</p>
                  <p>{getItems(order).length} items</p>
                </div>
                <p className="text-lg font-semibold text-foreground">
                  {formatCurrency(order.total)}
                </p>
                <Link href={`/orders/${order.id}`} className="text-primary">
                  View details →
                </Link>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
