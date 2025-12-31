"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { apiClient } from "@/lib/api/client";
import type { Order } from "@/lib/types";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatCurrency, formatDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuthStore } from "@/lib/store/auth.store";
import { toast } from "sonner";
import { AlertCircle, CreditCard, Loader2, PackageX, ArrowRight } from "lucide-react";

export default function OrderDetailsPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [isRetrying, setIsRetrying] = useState(false);
  const [returns, setReturns] = useState<any[]>([]);
  const [loadingReturns, setLoadingReturns] = useState(false);
  const user = useAuthStore((state) => state.user);

  useEffect(() => {
    const loadOrder = async () => {
      setLoading(true);
      try {
        const data = await apiClient.getOrder(params.id);
        setOrder(data);
      } catch (error) {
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
  const deposit = (order as any).deposit;
  const paymentStatus = order.paymentStatus || (order as any).paymentStatus;

  const handleRetryPayment = async () => {
    setIsRetrying(true);
    try {
      if (!user) {
        toast.error("Please log in to continue");
        return;
      }

      // Prepare billing data from order shipping address
      const shippingAddr =
        typeof order.shippingAddress === "string"
          ? order.shippingAddress
          : order.shippingAddress?.street || "";

      // Build phone with sensible fallbacks; Paymob requires non-blank and Egyptian format starting with 01
      const rawPhone =
        (typeof order.shippingAddress === "object" &&
          order.shippingAddress?.phone) ||
        (order as any).phone ||
        user.phone ||
        "01000000000"; // safe default

      // Normalize phone: remove spaces, convert +20XXXXXXXXX to 0XXXXXXXXX, ensure starts with 0
      let normalizedPhone = String(rawPhone).replace(/\s+/g, "");
      if (normalizedPhone.startsWith("+20")) {
        normalizedPhone = "0" + normalizedPhone.substring(3);
      } else if (!normalizedPhone.startsWith("0")) {
        normalizedPhone = "0" + normalizedPhone;
      }

      const billingData = {
        firstName: user.name?.split(" ")[0] || "Customer",
        lastName: user.name?.split(" ").slice(1).join(" ") || "User", // Provide default to avoid blank
        email: user.email,
        phone: normalizedPhone,
        address: shippingAddr,
        city:
          typeof order.shippingAddress === "object"
            ? order.shippingAddress?.city || "Cairo"
            : "Cairo",
        apartment: "",
        floor: "",
        building: "",
        postalCode: "",
        state:
          typeof order.shippingAddress === "object"
            ? order.shippingAddress?.governorate || "Cairo"
            : "Cairo",
      };

      // Determine payment type: if deposit is required, pay deposit only; otherwise full payment
      const isDepositRequired = deposit?.required === true;
      const paymentType = isDepositRequired ? "DEPOSIT" : "FULL";
      const amountToPay = isDepositRequired ? deposit.amount : order.total;

      const response = await apiClient.retryPayment(order.id, billingData, {
        paymentType,
        amount: amountToPay,
      });

      if (response.iframeUrl) {
        // Redirect to Paymob payment page
        window.location.href = response.iframeUrl;
      } else {
        toast.error("Failed to initiate payment. Please try again.");
      }
    } catch (error: any) {
      toast.error(error.response?.data?.message || "Failed to retry payment");
    } finally {
      setIsRetrying(false);
    }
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
            {deposit?.required && (
              <>
                <p>Deposit: {formatCurrency(deposit.amount)}</p>
                <p>Balance: {formatCurrency(order.total - deposit.amount)}</p>
              </>
            )}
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
          <div className="flex items-center justify-between border-t border-border/70 pt-4 text-lg font-semibold">
            <span>Total</span>
            <span>{formatCurrency(order.total)}</span>
          </div>
        </CardContent>
      </Card>

      {/* Retry Payment Section - Only show if deposit is required */}
      {deposit?.required && deposit?.amount && (paymentStatus === "PENDING" || paymentStatus === "FAILED") && (
        <Card className="border-yellow-200 dark:border-yellow-900">
          <CardContent className="pt-6">
            <div className="rounded-lg bg-yellow-50 dark:bg-yellow-900/20 p-4 mb-4">
              <div className="flex items-start gap-3">
                <AlertCircle className="h-5 w-5 text-yellow-600 mt-0.5 flex-shrink-0" />
                <div className="flex-1">
                  <h4 className="font-semibold text-yellow-900 dark:text-yellow-100">
                    {paymentStatus === "FAILED"
                      ? "Payment Failed - Retry Required"
                      : "Deposit Payment Pending"}
                  </h4>
                  <p className="text-sm text-yellow-700 dark:text-yellow-300 mt-1">
                    Pay {formatCurrency(deposit.amount)} deposit to reserve your order
                  </p>
                  {deposit?.expiresAt && (
                    <p className="text-xs text-yellow-600 dark:text-yellow-400 mt-2">
                      Expires: {formatDate(deposit.expiresAt)}
                    </p>
                  )}
                </div>
              </div>
            </div>

            <Button
              onClick={handleRetryPayment}
              disabled={isRetrying}
              className="w-full"
              size="lg"
            >
              {isRetrying ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Processing...
                </>
              ) : (
                <>
                  <CreditCard className="mr-2 h-4 w-4" />
                  Pay Deposit ({formatCurrency(deposit.amount)})
                </>
              )}
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Returns Section - Show for delivered orders */}
      {order.status === "DELIVERED" && (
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
      )}
    </>
  );
}
