"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { apiClient } from "@/lib/api/client";
import type { Order, SubOrder } from "@/lib/types";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatCurrency, formatDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuthStore } from "@/lib/store/auth.store";
import { toast } from "sonner";
import { PackageX, ArrowRight } from "lucide-react";

export default function OrderDetailsPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [returns, setReturns] = useState<any[]>([]);
  const [loadingReturns, setLoadingReturns] = useState(false);
  const user = useAuthStore((state) => state.user);

  useEffect(() => {
    const loadOrder = async () => {
      setLoading(true);
      try {
        const data = await apiClient.getOrder(params.id);
        console.log("Order data from API:", data);
        console.log("SubOrders in response:", (data as any).subOrders);
        console.log("SubOrders type:", typeof (data as any).subOrders);
        console.log("SubOrders is array:", Array.isArray((data as any).subOrders));
        console.log("SubOrders length:", (data as any).subOrders?.length);
        if ((data as any).subOrders && (data as any).subOrders.length > 0) {
          console.log("First suborder:", (data as any).subOrders[0]);
        }
        setOrder(data);
      } catch (error) {
        console.error("Error loading order:", error);
        router.push("/orders");
      } finally {
        setLoading(false);
      }
    };
    loadOrder();
  }, [params.id, router]);

  useEffect(() => {
    const loadReturns = async () => {
      if (!order) return;
      setLoadingReturns(true);
      try {
        const data = await apiClient.getReturnsByOrder(order.id);
        setReturns(Array.isArray(data) ? data : []);
      } catch (error) {
        console.error("Error loading returns:", error);
      } finally {
        setLoadingReturns(false);
      }
    };
    loadReturns();
  }, [order]);

  if (loading) {
    return <Skeleton className="h-64 rounded-3xl" />;
  }

  if (!order) return null;

  const orderItems: any[] =
    (order as any).items ?? (order as any).orderItems ?? [];
  const paymentStatus = order.paymentStatus || (order as any).paymentStatus;
  
  // Try multiple possible property names for suborders
  const rawSubOrders = (order as any).subOrders || 
                       (order as any).sub_orders || 
                       (order as any).suborders ||
                       order.subOrders;
  
  const subOrders: SubOrder[] = Array.isArray(rawSubOrders) ? rawSubOrders : [];
  
  // Debug: Log suborders to console
  console.log("SubOrders extraction:", {
    hasSubOrders: !!rawSubOrders,
    isArray: Array.isArray(rawSubOrders),
    length: subOrders.length,
    rawType: typeof rawSubOrders,
    orderKeys: Object.keys(order),
    firstSubOrder: subOrders[0]
  });

  // Calculate totals from suborders
  const itemsSubtotal = subOrders.reduce((sum, subOrder) => {
    const subOrderItemsTotal = subOrder.subOrderItems?.reduce((itemSum, subOrderItem) => {
      const orderItem = subOrderItem.orderItem;
      if (orderItem) {
        return itemSum + (orderItem.price * orderItem.quantity);
      }
      return itemSum;
    }, 0) || 0;
    return sum + subOrderItemsTotal;
  }, 0);

  const shippingTotal = subOrders.reduce((sum, subOrder) => {
    return sum + (subOrder.shippingCost || 0);
  }, 0);

  const grandTotal = itemsSubtotal + shippingTotal;

  // Get status badge color
  const getSubOrderStatusColor = (status: string) => {
    switch (status) {
      case "DELIVERED":
        return "bg-green-500 hover:bg-green-600 text-white";
      case "SHIPPED":
        return "bg-blue-500 hover:bg-blue-600 text-white";
      case "ASSIGNED":
      case "CONFIRMED":
        return "bg-yellow-500 hover:bg-yellow-600 text-white";
      case "REJECTED":
      case "CANCELLED":
        return "bg-red-500 hover:bg-red-600 text-white";
      case "PENDING":
        return "bg-gray-500 hover:bg-gray-600 text-white";
      default:
        return "bg-gray-400 hover:bg-gray-500 text-white";
    }
  };

  const getSubOrderStatusLabel = (status: string) => {
    const labels: Record<string, string> = {
      PENDING: "في انتظار التعيين",
      CONFIRMED: "مؤكد",
      ASSIGNED: "معين",
      ACCEPTED: "مقبول",
      SHIPPED: "تم الشحن",
      DELIVERED: "تم التسليم",
      DELIVERY_FAILED: "فشل التسليم",
      RE_SCHEDULED: "إعادة جدولة",
      REJECTED: "مرفوض",
      CANCELLED: "ملغي",
    };
    return labels[status] || status;
  };


  return (
    <>
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs uppercase tracking-[0.3em] text-primary">
            Order
          </p>
          <h1 className="text-3xl font-semibold">
            Order #{order.id.slice(-6)}
          </h1>
        </div>
        <Button variant="ghost" asChild>
          <Link href="/orders">Back to orders</Link>
        </Button>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Status</CardTitle>
            <p className="text-sm text-muted-foreground">
              {formatDate(order.createdAt)}
            </p>
          </div>
          <Badge>{order.status}</Badge>
        </CardHeader>
        <CardContent className="grid gap-6 md:grid-cols-2">
          <div className="space-y-3 text-sm">
            <p className="font-semibold uppercase tracking-wide text-muted-foreground">
              Shipping address
            </p>
            {typeof order.shippingAddress === "string" ? (
              <p>{order.shippingAddress}</p>
            ) : (
              <>
                <p>{order.shippingAddress?.name}</p>
                <p>{order.shippingAddress?.street}</p>
                <p>
                  {order.shippingAddress?.city},{" "}
                  {order.shippingAddress?.governorate}
                </p>
                {order.shippingAddress?.phone && (
                  <p>{order.shippingAddress.phone}</p>
                )}
              </>
            )}
          </div>
          <div className="space-y-3 text-sm">
            <p className="font-semibold uppercase tracking-wide text-muted-foreground">
              Payment
            </p>
            <p>Method: {order.paymentMethod}</p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Items</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {orderItems.map((item) => (
            <div
              key={item.id}
              className="flex items-center justify-between rounded-2xl border border-border/60 p-4 text-sm"
            >
              <div>
                <p className="font-medium">
                  {item.item?.name || (item as any).product?.name || "Item"}
                </p>
                <p className="text-xs text-muted-foreground">
                  {item.quantity} × {formatCurrency(item.price)}
                </p>
              </div>
              <p className="font-semibold">
                {formatCurrency(item.price * item.quantity)}
              </p>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* SubOrders Section */}
      <Card>
        <CardHeader>
          <CardTitle>الطلبات الفرعية</CardTitle>
        </CardHeader>
        {subOrders.length > 0 ? (
          <CardContent className="space-y-4">
            {subOrders.map((subOrder) => {
              const subOrderItemsTotal = subOrder.subOrderItems?.reduce((sum, subOrderItem) => {
                const orderItem = subOrderItem.orderItem;
                if (orderItem) {
                  return sum + (orderItem.price * orderItem.quantity);
                }
                return sum;
              }, 0) || 0;
              const subOrderTotal = subOrderItemsTotal + (subOrder.shippingCost || 0);
              const isAssigned = !!subOrder.traderId;

              return (
                <div
                  key={subOrder.id}
                  className="rounded-2xl border border-border/60 p-4 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-medium">طلب فرعي #{subOrder.id.slice(-6)}</p>
                      {isAssigned && subOrder.trader ? (
                        <p className="text-sm text-muted-foreground">
                          التاجر: {subOrder.trader.companyName || subOrder.trader.user?.name || "غير معروف"}
                        </p>
                      ) : (
                        <p className="text-sm text-muted-foreground">في انتظار التعيين</p>
                      )}
                    </div>
                    <Badge className={getSubOrderStatusColor(subOrder.status)}>
                      {getSubOrderStatusLabel(subOrder.status)}
                    </Badge>
                  </div>

                  <div className="space-y-2 pt-2 border-t border-border/60">
                    <p className="text-sm font-medium">المنتجات:</p>
                    {subOrder.subOrderItems && subOrder.subOrderItems.length > 0 ? (
                      subOrder.subOrderItems.map((subOrderItem: any) => {
                        const orderItem = subOrderItem.orderItem || subOrderItem.orderItemId;
                        if (!orderItem) {
                          console.warn("SubOrderItem missing orderItem:", subOrderItem);
                          return null;
                        }
                        // Handle both direct orderItem object and nested structure
                        const item = orderItem.item || orderItem;
                        const quantity = orderItem.quantity || 1;
                        const price = orderItem.price || 0;
                        const itemName = item?.name || item?.nameAr || "منتج";
                        
                        return (
                          <div
                            key={subOrderItem.id || subOrderItem.orderItemId}
                            className="flex items-center justify-between text-sm"
                          >
                            <span>
                              {itemName} × {quantity}
                            </span>
                            <span>{formatCurrency(price * quantity)}</span>
                          </div>
                        );
                      })
                    ) : (
                      <p className="text-sm text-muted-foreground">لا توجد منتجات في هذا الطلب الفرعي</p>
                    )}
                  </div>

                  <div className="space-y-2 pt-2 border-t border-border/60 text-sm">
                    <div className="flex justify-between">
                      <span>إجمالي المنتجات:</span>
                      <span>{formatCurrency(subOrderItemsTotal)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>مصاريف الشحن:</span>
                      <span>
                        {isAssigned && subOrder.shippingCost > 0 ? (
                          formatCurrency(subOrder.shippingCost)
                        ) : (
                          <span className="text-muted-foreground">سيتم حسابها لاحقا</span>
                        )}
                      </span>
                    </div>
                    <div className="flex justify-between border-t border-border/60 pt-2 font-semibold">
                      <span>إجمالي الطلب الفرعي:</span>
                      <span>
                        {isAssigned ? formatCurrency(subOrderTotal) : formatCurrency(subOrderItemsTotal)}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}

            {/* Order Summary */}
            <div className="space-y-2 pt-4 border-t border-border/70">
              <div className="flex justify-between text-sm">
                <span>إجمالي المنتجات:</span>
                <span>{formatCurrency(itemsSubtotal)}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span>إجمالي مصاريف الشحن:</span>
                <span>
                  {shippingTotal > 0 ? (
                    formatCurrency(shippingTotal)
                  ) : subOrders.some((so) => !so.traderId) ? (
                    <span className="text-muted-foreground">قيد الحساب</span>
                  ) : (
                    formatCurrency(0)
                  )}
                </span>
              </div>
              {subOrders.some((so) => !so.traderId) && (
                <p className="text-xs text-muted-foreground pt-2">
                  ملاحظة: المبلغ الإجمالي قد يتغير عند تعيين التجار المتبقين
                </p>
              )}
              <div className="flex justify-between border-t border-border/70 pt-2 text-lg font-semibold">
                <span>الإجمالي النهائي:</span>
                <span>{formatCurrency(grandTotal)}</span>
              </div>
            </div>
          </CardContent>
        ) : (
          <CardContent>
            <div className="text-center py-6 text-muted-foreground">
              <p>لا توجد طلبات فرعية بعد</p>
              <p className="text-sm mt-1">سيتم إنشاء الطلبات الفرعية قريباً</p>
            </div>
          </CardContent>
        )}
      </Card>

      {/* Returns Section - Show for delivered orders */}
      {order.status === "DELIVERED" && (
        <>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <PackageX className="h-5 w-5" />
                Returns & Exchanges
              </CardTitle>
              <Button asChild variant="outline">
                <Link href={`/returns/new/${order.id}`}>
                  Request Return
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Link>
              </Button>
            </CardHeader>
            <CardContent>
              {loadingReturns ? (
                <Skeleton className="h-24 rounded-xl" />
              ) : returns.length === 0 ? (
                <div className="text-center py-6 text-muted-foreground">
                  <PackageX className="mx-auto h-12 w-12 mb-3 opacity-50" />
                  <p>No return requests for this order</p>
                  <p className="text-sm mt-1">You can request a return within 7 days of delivery</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {returns.map((returnRequest) => {
                    // Use aggregateStatus if available, otherwise use status
                    const displayStatus = returnRequest.aggregateStatus || returnRequest.status;
                    const isSplit = returnRequest.splitCount && returnRequest.splitCount > 1;
                    
                    const getStatusColor = (status: string) => {
                      switch (status) {
                        case "APPROVED":
                        case "COMPLETED":
                          return "bg-green-500 hover:bg-green-600 text-white";
                        case "PARTIALLY_APPROVED":
                        case "PARTIALLY_COMPLETED":
                          return "bg-green-400 hover:bg-green-500 text-white";
                        case "REJECTED":
                        case "CANCELLED":
                          return "bg-red-500 hover:bg-red-600 text-white";
                        case "PARTIALLY_REJECTED":
                          return "bg-red-400 hover:bg-red-500 text-white";
                        case "UNDER_REVIEW":
                        case "PROCESSING":
                          return "bg-blue-500 hover:bg-blue-600 text-white";
                        default:
                          return "bg-orange-500 hover:bg-orange-600 text-white";
                      }
                    };

                    const getStatusLabel = (status: string) => {
                      const labels: Record<string, string> = {
                        REQUESTED: "Requested",
                        UNDER_REVIEW: "Under Review",
                        APPROVED: "Approved",
                        REJECTED: "Rejected",
                        PROCESSING: "Processing",
                        COMPLETED: "Completed",
                        CANCELLED: "Cancelled",
                        PARTIALLY_APPROVED: "Partially Approved",
                        PARTIALLY_REJECTED: "Partially Rejected",
                        PARTIALLY_COMPLETED: "Partially Completed",
                      };
                      return labels[status] || status;
                    };

                    return (
                      <div
                        key={returnRequest.id}
                        className="flex items-center justify-between rounded-xl border border-border/60 p-4"
                      >
                        <div className="flex-1">
                          <div className="flex items-center gap-3 mb-2">
                            <Badge className={getStatusColor(displayStatus)}>
                              {getStatusLabel(displayStatus)}
                            </Badge>
                            <span className="text-sm font-medium">
                              {returnRequest.returnNumber}
                            </span>
                            {isSplit && (
                              <Badge variant="outline" className="text-xs">
                                {returnRequest.splitCount} sub-requests
                              </Badge>
                            )}
                          </div>
                          <p className="text-sm text-muted-foreground">
                            Requested: {formatDate(returnRequest.requestedAt)}
                          </p>
                          {returnRequest.reason && (
                            <p className="text-sm text-muted-foreground mt-1 line-clamp-1">
                              {returnRequest.reason}
                            </p>
                          )}
                          {isSplit && returnRequest.splitReturns && (
                            <div className="mt-2 space-y-1">
                              {returnRequest.splitReturns.map((split: any, index: number) => (
                                <p key={split.id} className="text-xs text-muted-foreground">
                                  • Sub-request #{index + 1} ({split.returnNumber}): {getStatusLabel(split.status)}
                                </p>
                              ))}
                            </div>
                          )}
                        </div>
                        <Button variant="ghost" asChild>
                          <Link href={`/returns/${returnRequest.id}`}>
                            View Details
                            <ArrowRight className="ml-2 h-4 w-4" />
                          </Link>
                        </Button>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Review Section */}
          <Card>
            <CardHeader>
              <CardTitle>تقييم الطلب</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-center py-6">
                <p className="text-muted-foreground mb-4">
                  شارك تجربتك مع التجار في هذا الطلب
                </p>
                <Button asChild>
                  <Link href={`/orders/${order.id}/review`}>
                    تقييم التاجر
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </>
  );
}
