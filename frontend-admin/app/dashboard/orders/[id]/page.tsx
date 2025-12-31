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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Loader2, ArrowLeft, UserPlus, Users, AlertTriangle, DollarSign } from "lucide-react";
import { toast } from "react-hot-toast";

export default function OrderDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [subOrders, setSubOrders] = useState<any[]>([]);
  const [loadingSubOrders, setLoadingSubOrders] = useState(false);
  const [assignDialogOpen, setAssignDialogOpen] = useState(false);
  const [warningDialogOpen, setWarningDialogOpen] = useState(false);
  const [selectedSubOrderId, setSelectedSubOrderId] = useState<string | null>(null);
  const [availableTraders, setAvailableTraders] = useState<any[]>([]);
  const [loadingTraders, setLoadingTraders] = useState(false);
  const [selectedTraderId, setSelectedTraderId] = useState<string | null>(null);
  const [pendingAssignmentChange, setPendingAssignmentChange] = useState<{ subOrderId: string; traderId: string } | null>(null);
  const [financialDetails, setFinancialDetails] = useState<any>(null);
  const [loadingFinancial, setLoadingFinancial] = useState(false);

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
      loadSubOrders();
      loadFinancialDetails();
    } catch (error) {
      console.error("Error loading order:", error);
      toast.error("Failed to load order details");
      router.push("/dashboard/orders");
    } finally {
      setLoading(false);
    }
  };

  const loadFinancialDetails = async () => {
    setLoadingFinancial(true);
    try {
      const data = await apiClient.getOrderFinancialDetails(id);
      setFinancialDetails(data);
    } catch (error: any) {
      console.error("Error loading financial details:", error);
      // Don't show error toast - financial details are optional
    } finally {
      setLoadingFinancial(false);
    }
  };

  const loadSubOrders = async () => {
    setLoadingSubOrders(true);
    try {
      const data = await apiClient.getSubOrdersByOrder(id);
      setSubOrders(data || []);
    } catch (error: any) {
      console.error("Error loading SubOrders:", error);
      // If 500 error (e.g., Prisma client not regenerated), use empty array
      if (error.response?.status === 500) {
        console.warn("SubOrders endpoint returned 500, using empty array. Prisma client may need regeneration.");
        setSubOrders([]);
      } else {
        toast.error("Failed to load SubOrders");
      }
    } finally {
      setLoadingSubOrders(false);
    }
  };

  const handleOpenAssignDialog = async (subOrderId: string) => {
    setSelectedSubOrderId(subOrderId);
    setAssignDialogOpen(true);
    setLoadingTraders(true);
    try {
      const traders = await apiClient.getAvailableTradersForSubOrder(subOrderId);
      setAvailableTraders(traders || []);
    } catch (error: any) {
      console.error("Error loading traders:", error);
      toast.error(error?.response?.data?.message || "Failed to load available traders");
    } finally {
      setLoadingTraders(false);
    }
  };

  const handleAssignTrader = async (traderId: string, showWarning: boolean = false) => {
    if (!selectedSubOrderId) return;
    
    // Find the SubOrder
    const subOrder = subOrders.find((so: any) => so.id === selectedSubOrderId);
    if (!subOrder) return;
    
    // Check if SubOrder is already ACCEPTED
    if (subOrder.status === "ACCEPTED") {
      toast.error("Cannot change assignment after trader has accepted it");
      setAssignDialogOpen(false);
      setSelectedSubOrderId(null);
      return;
    }
    
    // If SubOrder is ASSIGNED and we're trying to change, show warning
    if (subOrder.status === "ASSIGNED" && subOrder.traderId && showWarning) {
      setPendingAssignmentChange({ subOrderId: selectedSubOrderId, traderId });
      setWarningDialogOpen(true);
      setSelectedTraderId(traderId);
      return;
    }
    
    // Proceed with assignment
    try {
      await apiClient.assignSubOrder(selectedSubOrderId, traderId);
      toast.success("Trader assigned to SubOrder successfully");
      setAssignDialogOpen(false);
      setSelectedSubOrderId(null);
      setSelectedTraderId(null);
      loadSubOrders();
      loadOrder();
    } catch (error: any) {
      console.error("Error assigning trader:", error);
      toast.error(error?.response?.data?.message || "Failed to assign trader");
    }
  };
  
  const handleConfirmAssignmentChange = async () => {
    if (!pendingAssignmentChange) return;
    
    try {
      await apiClient.assignSubOrder(pendingAssignmentChange.subOrderId, pendingAssignmentChange.traderId);
      toast.success("Trader assigned to SubOrder successfully. Previous assignment was cancelled.");
      setWarningDialogOpen(false);
      setAssignDialogOpen(false);
      setSelectedSubOrderId(null);
      setSelectedTraderId(null);
      setPendingAssignmentChange(null);
      loadSubOrders();
      loadOrder();
    } catch (error: any) {
      console.error("Error assigning trader:", error);
      toast.error(error?.response?.data?.message || "Failed to assign trader");
      setWarningDialogOpen(false);
      setPendingAssignmentChange(null);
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
            {(() => {
              const depositAmount = (order as any).depositAmount;
              const depositRequired = (order as any).deposit?.required ?? false;
              const depositPaid = (order as any).depositPaid;
              
              // Only show deposit status if deposit is required
              if (!depositRequired || depositAmount === null || depositAmount === undefined) {
                return null; // Don't show deposit status if no deposit required
              }
              
              return (
                <div>
                  <p className="text-sm text-muted-foreground">Deposit Status</p>
                  <Badge 
                    variant={depositPaid ? "default" : "secondary"} 
                    className={depositPaid ? "bg-green-600" : ""}
                  >
                    {depositPaid ? "✓ Deposit Paid" : "Deposit Pending"}
                  </Badge>
                </div>
              );
            })()}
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
                    {/* Show SubOrder assignment if exists */}
                    {(() => {
                      // Find SubOrder that contains this item
                      const subOrderWithItem = subOrders.find((so: any) =>
                        so.subOrderItems?.some((soi: any) => soi.orderItem?.itemId === item.itemId)
                      );
                      if (subOrderWithItem?.trader) {
                        return (
                          <div className="mt-2">
                            <p className="text-xs text-muted-foreground">
                              In SubOrder assigned to: <span className="font-medium text-foreground">{subOrderWithItem.trader.user?.name || "Unknown"}</span>
                            </p>
                            <Badge
                              variant={
                                subOrderWithItem.status === "ACCEPTED"
                                  ? "default"
                                  : subOrderWithItem.status === "ASSIGNED"
                                  ? "secondary"
                                  : "outline"
                              }
                              className="mt-1"
                            >
                              {subOrderWithItem.status}
                            </Badge>
                          </div>
                        );
                      }
                      return null;
                    })()}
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

      {/* SubOrders Section */}
      <Card className="border-2 shadow-lg">
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <Users className="h-5 w-5" />
            SubOrders
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loadingSubOrders ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : subOrders.length === 0 ? (
            <div className="text-center py-8">
              <p className="text-muted-foreground mb-4">No SubOrders yet</p>
              <p className="text-sm text-muted-foreground">
                SubOrders will be created when order is confirmed
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {subOrders.map((subOrder: any) => (
                <div
                  key={subOrder.id}
                  className="border rounded-lg p-4 space-y-3"
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-2">
                        <p className="font-medium">SubOrder #{subOrder.id.slice(0, 8)}</p>
                        <Badge
                          variant={
                            subOrder.status === "ACCEPTED"
                              ? "default"
                              : subOrder.status === "REJECTED"
                              ? "destructive"
                              : subOrder.status === "CANCELLED"
                              ? "destructive"
                              : subOrder.status === "ASSIGNED"
                              ? "secondary"
                              : subOrder.status === "CONFIRMED"
                              ? "outline"
                              : "secondary"
                          }
                        >
                          {subOrder.status}
                        </Badge>
                      </div>
                      <p className="text-sm text-muted-foreground">
                        Total: {subOrder.total.toFixed(2)} EGP
                      </p>
                      {subOrder.trader && (
                        <>
                          <p className="text-sm text-muted-foreground mt-1">
                            Trader: {subOrder.trader?.user?.name || "Unknown"}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            Email: {subOrder.trader?.user?.email || "N/A"}
                          </p>
                        </>
                      )}
                      {subOrder.assignedAt && (
                        <p className="text-xs text-muted-foreground mt-1">
                          Assigned: {new Date(subOrder.assignedAt).toLocaleString()}
                        </p>
                      )}
                    </div>
                    {(subOrder.status === "CONFIRMED" || 
                      subOrder.status === "REJECTED" ||
                      (subOrder.status === "ASSIGNED" && subOrder.traderId)) && (
                      <Button
                        size="sm"
                        onClick={() => handleOpenAssignDialog(subOrder.id)}
                      >
                        <UserPlus className="h-4 w-4 mr-2" />
                        {subOrder.traderId && subOrder.status !== "REJECTED" ? "Change Trader" : "Assign Trader"}
                      </Button>
                    )}
                  </div>
                  
                  {/* Items in SubOrder */}
                  {subOrder.subOrderItems && subOrder.subOrderItems.length > 0 && (
                    <div className="border-t pt-3 mt-3">
                      <p className="text-sm font-medium mb-2">Items ({subOrder.subOrderItems.length}):</p>
                      <ul className="space-y-1">
                        {subOrder.subOrderItems.map((soi: any, idx: number) => (
                          <li key={idx} className="text-sm text-muted-foreground flex justify-between">
                            <span>{soi.orderItem?.item?.name || soi.orderItem?.item?.nameAr || "Unknown Item"}</span>
                            <span className="font-medium">Qty: {soi.orderItem?.quantity || 0}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Assignment History */}
                  {subOrder.assignmentHistory && subOrder.assignmentHistory.length > 0 && (
                    <div className="border-t pt-3 mt-3">
                      <p className="text-sm font-medium mb-2">Assignment History:</p>
                      <div className="space-y-2">
                        {subOrder.assignmentHistory.map((hist: any, idx: number) => (
                          <div key={idx} className="text-xs border rounded p-2 bg-muted/30">
                            <div className="flex justify-between items-start mb-1">
                              <div className="flex items-center gap-2">
                                <span className="font-medium">{hist.trader?.user?.name || "Unknown"}</span>
                                <Badge 
                                  variant={
                                    hist.status === "ACCEPTED" ? "default" :
                                    hist.status === "REJECTED" ? "destructive" :
                                    hist.status === "TIMEOUT" ? "destructive" :
                                    "secondary"
                                  }
                                  className="text-xs"
                                >
                                  {hist.status}
                                </Badge>
                                {hist.attemptOrder > 1 && (
                                  <Badge variant="outline" className="text-xs">
                                    Attempt #{hist.attemptOrder}
                                  </Badge>
                                )}
                              </div>
                              <span className="text-muted-foreground">
                                {new Date(hist.assignedAt).toLocaleString()}
                              </span>
                            </div>
                            {hist.supplierScore && (
                              <p className="text-xs text-muted-foreground">
                                Score: {hist.supplierScore.toFixed(2)}
                              </p>
                            )}
                            {hist.rejectionReason && (
                              <p className="text-xs text-red-600 mt-1">
                                Reason: {hist.rejectionReason}
                              </p>
                            )}
                            {hist.respondedAt && (
                              <p className="text-xs text-muted-foreground mt-1">
                                Responded: {new Date(hist.respondedAt).toLocaleString()}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Financial Details Section */}
      {loadingFinancial ? (
        <Card className="border-2 shadow-lg">
          <CardContent className="pt-6">
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          </CardContent>
        </Card>
      ) : financialDetails ? (
        <Card className="border-2 shadow-lg">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <DollarSign className="h-5 w-5" />
              التفاصيل المالية
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Summary */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <p className="text-sm text-muted-foreground">دفعة العميل</p>
                <p className="text-2xl font-bold">
                  {new Intl.NumberFormat("ar-EG", {
                    style: "currency",
                    currency: "EGP",
                  }).format(financialDetails.customerPayment)}
                </p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">العربون المستلم</p>
                <p className="text-2xl font-bold text-green-600">
                  {new Intl.NumberFormat("ar-EG", {
                    style: "currency",
                    currency: "EGP",
                  }).format(financialDetails.depositReceived)}
                </p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">عمولة المنصة</p>
                <p className="text-2xl font-bold text-blue-600">
                  {new Intl.NumberFormat("ar-EG", {
                    style: "currency",
                    currency: "EGP",
                  }).format(financialDetails.platformCommission)}
                </p>
              </div>
            </div>

            {/* Per-Trader Breakdown */}
            {financialDetails.traders && financialDetails.traders.length > 0 && (
              <div className="border-t pt-4">
                <p className="text-lg font-semibold mb-4">تفاصيل الموردين</p>
                <div className="space-y-4">
                  {financialDetails.traders.map((trader: any) => (
                    <div key={trader.traderId} className="border rounded-lg p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="font-medium">{trader.traderName}</p>
                          <p className="text-sm text-muted-foreground">
                            SubOrders: {trader.subOrders.length}
                          </p>
                        </div>
                        <div className="flex gap-4">
                          <div className="text-right">
                            <p className="text-xs text-muted-foreground">مستحقات (ليه)</p>
                            <p className="text-lg font-semibold text-green-600">
                              {new Intl.NumberFormat("ar-EG", {
                                style: "currency",
                                currency: "EGP",
                              }).format(trader.payable)}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="text-xs text-muted-foreground">مستحقات (عليه)</p>
                            <p className="text-lg font-semibold text-red-600">
                              {new Intl.NumberFormat("ar-EG", {
                                style: "currency",
                                currency: "EGP",
                              }).format(trader.receivable)}
                            </p>
                          </div>
                        </div>
                      </div>
                      {trader.subOrders && trader.subOrders.length > 0 && (
                        <div className="border-t pt-3">
                          <p className="text-sm font-medium mb-2">SubOrders:</p>
                          <div className="space-y-2">
                            {trader.subOrders.map((so: any) => (
                              <div
                                key={so.subOrderId}
                                className="flex items-center justify-between text-sm bg-muted/50 p-2 rounded"
                              >
                                <div>
                                  <p className="font-medium">SubOrder #{so.subOrderId.slice(0, 8)}</p>
                                  <p className="text-xs text-muted-foreground">
                                    الإجمالي:{" "}
                                    {new Intl.NumberFormat("ar-EG", {
                                      style: "currency",
                                      currency: "EGP",
                                    }).format(so.subOrderTotal)}
                                  </p>
                                </div>
                                <Badge variant="outline" className="bg-red-50 text-red-700">
                                  عمولة:{" "}
                                  {new Intl.NumberFormat("ar-EG", {
                                    style: "currency",
                                    currency: "EGP",
                                  }).format(so.adminMargin)}
                                </Badge>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}

      {/* Assign Trader Dialog */}
      <Dialog open={assignDialogOpen} onOpenChange={setAssignDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Assign Trader to SubOrder</DialogTitle>
            <DialogDescription>
              Select a trader to assign to this SubOrder. The trader must be able to fulfill all items in the SubOrder.
            </DialogDescription>
          </DialogHeader>
          {loadingTraders ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin" />
            </div>
          ) : availableTraders.length === 0 ? (
            <p className="text-center py-8 text-muted-foreground">
              No available traders for this SubOrder
            </p>
          ) : (
            <div className="space-y-2 max-h-[400px] overflow-y-auto">
              {availableTraders.map((trader: any) => (
                <div
                  key={trader.id}
                  className="flex items-center justify-between border rounded-lg p-3 hover:bg-muted/50 cursor-pointer"
                  onClick={() => {
                    const subOrder = subOrders.find((so: any) => so.id === selectedSubOrderId);
                    const showWarning = subOrder?.status === "ASSIGNED" && subOrder?.traderId;
                    handleAssignTrader(trader.id, showWarning);
                  }}
                >
                  <div>
                    <p className="font-medium">{trader.user?.name || "Unknown"}</p>
                    <p className="text-sm text-muted-foreground">
                      {trader.user?.email || "N/A"}
                    </p>
                    {trader.avgScore !== undefined && (
                      <p className="text-xs text-muted-foreground">
                        Avg Score: {trader.avgScore.toFixed(1)}
                      </p>
                    )}
                  </div>
                  {trader.avgScore !== undefined && (
                    <Badge variant="outline">
                      Score: {trader.avgScore.toFixed(1)}
                    </Badge>
                  )}
                </div>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Warning Dialog for Changing Assignment */}
      <AlertDialog open={warningDialogOpen} onOpenChange={setWarningDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-amber-500" />
              Change Assignment?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This will replace the current trader assignment for this SubOrder. The previous trader will be notified and the assignment will be cancelled. Are you sure you want to continue?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => {
              setWarningDialogOpen(false);
              setPendingAssignmentChange(null);
              setSelectedTraderId(null);
            }}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmAssignmentChange}>
              Continue
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
