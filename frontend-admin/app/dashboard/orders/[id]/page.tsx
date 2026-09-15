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
  Loader2, 
  ArrowLeft, 
  Package, 
  DollarSign,
  CheckCircle2,
  XCircle,
  Clock,
  Truck,
  User,
  FileText,
  TrendingUp,
  ShoppingCart,
  Calendar,
  RefreshCw
} from "lucide-react";
import { toast } from "react-hot-toast";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";

export default function OrderDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [subOrders, setSubOrders] = useState<any[]>([]);
  const [loadingSubOrders, setLoadingSubOrders] = useState(false);
  const [financialDetails, setFinancialDetails] = useState<any>(null);
  const [loadingFinancial, setLoadingFinancial] = useState(false);
  const [rescheduleDialogOpen, setRescheduleDialogOpen] = useState(false);
  const [selectedSubOrderId, setSelectedSubOrderId] = useState<string | null>(null);
  const [rescheduleNotes, setRescheduleNotes] = useState("");
  const [rescheduling, setRescheduling] = useState(false);

  useEffect(() => {
    if (id) {
      loadOrder();
    }
  }, [id]);

  const loadOrder = async () => {
    setLoading(true);
    try {
      const data = await apiClient.getOrder(id);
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
      if (error.response?.status === 500) {
        setSubOrders([]);
      } else {
        toast.error("Failed to load SubOrders");
      }
    } finally {
      setLoadingSubOrders(false);
    }
  };

  const handleStatusUpdate = async (newStatus: string) => {
    if (!order) return;
    try {
      await apiClient.updateOrderStatus(order.id, newStatus);
      toast.success("Order status updated");
      loadOrder();
    } catch (error: any) {
      const message = error.response?.data?.message || error.message || "Failed to update order";
      toast.error(message);
    }
  };

  const handleRescheduleClick = (subOrderId: string) => {
    setSelectedSubOrderId(subOrderId);
    setRescheduleNotes("");
    setRescheduleDialogOpen(true);
  };

  const handleReschedule = async () => {
    if (!selectedSubOrderId) return;
    setRescheduling(true);
    try {
      await apiClient.rescheduleFailedDelivery(
        selectedSubOrderId,
        rescheduleNotes.trim() || undefined
      );
      toast.success("Delivery rescheduled successfully");
      setRescheduleDialogOpen(false);
      setSelectedSubOrderId(null);
      setRescheduleNotes("");
      loadSubOrders();
      loadOrder();
    } catch (error: any) {
      const message = error.response?.data?.message || error.message || "Failed to reschedule delivery";
      toast.error(message);
    } finally {
      setRescheduling(false);
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "DELIVERED":
        return <CheckCircle2 className="h-4 w-4 text-green-600" />;
      case "SHIPPED":
        return <Truck className="h-4 w-4 text-orange-600" />;
      case "ASSIGNED":
      case "CONFIRMED":
        return <Clock className="h-4 w-4 text-blue-600" />;
      case "DELIVERY_FAILED":
        return <XCircle className="h-4 w-4 text-red-600" />;
      case "RE_SCHEDULED":
        return <Calendar className="h-4 w-4 text-yellow-600" />;
      case "CANCELLED":
        return <XCircle className="h-4 w-4 text-red-600" />;
      default:
        return <Package className="h-4 w-4 text-gray-600" />;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "DELIVERED":
        return "bg-green-100 text-green-800 border-green-300";
      case "SHIPPED":
        return "bg-orange-100 text-orange-800 border-orange-300";
      case "ASSIGNED":
      case "CONFIRMED":
        return "bg-blue-100 text-blue-800 border-blue-300";
      case "DELIVERY_FAILED":
        return "bg-red-100 text-red-800 border-red-300";
      case "RE_SCHEDULED":
        return "bg-yellow-100 text-yellow-800 border-yellow-300";
      case "CANCELLED":
        return "bg-red-100 text-red-800 border-red-300";
      default:
        return "bg-gray-100 text-gray-800 border-gray-300";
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

  // Calculate statistics
  const deliveredSubOrders = subOrders.filter((so: any) => so.status === "DELIVERED");
  const shippedSubOrders = subOrders.filter((so: any) => so.status === "SHIPPED");
  const assignedSubOrders = subOrders.filter((so: any) => 
    ["CONFIRMED", "ASSIGNED"].includes(so.status)
  );
  const totalCommission = subOrders.reduce((sum, so: any) => sum + (so.commissionAmount || 0), 0);
  const totalSubOrderValue = subOrders.reduce((sum, so: any) => sum + (so.total || 0), 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Button variant="outline" size="icon" asChild>
            <Link href="/dashboard/orders">
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>
          <div>
            <h1 className="text-2xl font-bold">Order #{order.orderNumber || order.id.slice(0, 8)}</h1>
            <p className="text-sm text-muted-foreground">
              Created: {new Date(order.createdAt).toLocaleDateString("en-US", {
                year: "numeric",
                month: "long",
                day: "numeric",
                hour: "2-digit",
                minute: "2-digit"
              })}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Badge className={getStatusColor(order.status)}>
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

      {/* Quick Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Total Amount</p>
                <p className="text-2xl font-bold">
                  {new Intl.NumberFormat("ar-EG", {
                    style: "currency", minimumFractionDigits: 0, maximumFractionDigits: 0,
                    currency: "EGP",
                  }).format(order.total || 0)}
                </p>
              </div>
              <DollarSign className="h-8 w-8 text-muted-foreground" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Delivered</p>
                <p className="text-2xl font-bold text-green-600">{deliveredSubOrders.length}</p>
                <p className="text-xs text-muted-foreground mt-1">
                  of {subOrders.length} SubOrders
                </p>
              </div>
              <CheckCircle2 className="h-8 w-8 text-green-600" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">In Progress</p>
                <p className="text-2xl font-bold text-blue-600">
                  {assignedSubOrders.length + shippedSubOrders.length}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  {shippedSubOrders.length} shipped, {assignedSubOrders.length} assigned
                </p>
              </div>
              <Clock className="h-8 w-8 text-blue-600" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Commission</p>
                <p className="text-2xl font-bold text-purple-600">
                  {new Intl.NumberFormat("ar-EG", {
                    style: "currency", minimumFractionDigits: 0, maximumFractionDigits: 0,
                    currency: "EGP",
                  }).format(totalCommission)}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  Platform revenue
                </p>
              </div>
              <TrendingUp className="h-8 w-8 text-purple-600" />
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        {/* Customer Info */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <User className="h-5 w-5" />
              Customer Information
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div>
              <p className="text-sm text-muted-foreground">Name</p>
              <p className="font-medium">{order.user?.name || "N/A"}</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Email</p>
              <p className="font-medium text-sm break-all">{order.user?.email || "N/A"}</p>
            </div>
            {order.user?.phone && (
              <div>
                <p className="text-sm text-muted-foreground">Phone</p>
                <p className="font-medium">{order.user.phone}</p>
              </div>
            )}
            <div>
              <p className="text-sm text-muted-foreground">Payment Status</p>
              <Badge variant={order.paymentStatus === "PAID" ? "default" : "secondary"}>
                {order.paymentStatus}
              </Badge>
            </div>
            {order.paymentMethod && (
              <div>
                <p className="text-sm text-muted-foreground">Payment Method</p>
                <p className="font-medium text-sm">
                  {order.paymentMethod === "CASH_ON_DELIVERY" ? "Cash on Delivery" : order.paymentMethod}
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Order Items Summary */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShoppingCart className="h-5 w-5" />
              Order Items ({(order as any).orderItems?.length || 0})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {((order as any).orderItems || []).slice(0, 5).map((item: any) => {
                const subOrderWithItem = subOrders.find((so: any) =>
                  so.subOrderItems?.some((soi: any) => soi.orderItem?.itemId === item.itemId)
                );
                return (
                  <div key={item.id} className="flex items-start justify-between border-b pb-2 last:border-0">
                    <div className="flex-1">
                      <p className="text-sm font-medium line-clamp-1">
                        {item.item?.name || "Unknown Item"}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Qty: {item.quantity} × {new Intl.NumberFormat("ar-EG", {
                          style: "currency", minimumFractionDigits: 0, maximumFractionDigits: 0,
                          currency: "EGP",
                        }).format(item.price || 0)}
                      </p>
                      {subOrderWithItem && (
                        <div className="flex items-center gap-1 mt-1">
                          {getStatusIcon(subOrderWithItem.status)}
                          <span className="text-xs text-muted-foreground">
                            {subOrderWithItem.trader?.user?.name || subOrderWithItem.trader?.companyName || "Unassigned"}
                          </span>
                        </div>
                      )}
                    </div>
                    <p className="text-sm font-bold">
                      {new Intl.NumberFormat("ar-EG", {
                        style: "currency", minimumFractionDigits: 0, maximumFractionDigits: 0,
                        currency: "EGP",
                      }).format(item.subtotal || item.price * item.quantity || 0)}
                    </p>
                  </div>
                );
              })}
              {((order as any).orderItems || []).length > 5 && (
                <p className="text-xs text-muted-foreground text-center pt-2">
                  +{((order as any).orderItems || []).length - 5} more items
                </p>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Order Summary */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5" />
              Order Summary
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex justify-between">
              <span className="text-sm text-muted-foreground">Subtotal</span>
              <span className="font-medium">
                {new Intl.NumberFormat("ar-EG", {
                  style: "currency", minimumFractionDigits: 0, maximumFractionDigits: 0,
                  currency: "EGP",
                }).format((order.total || 0) - (order.shippingCost || 0) - (order.tax || 0))}
              </span>
            </div>
            {order.shippingCost > 0 && (
              <div className="flex justify-between">
                <span className="text-sm text-muted-foreground">Shipping</span>
                <span className="font-medium">
                  {new Intl.NumberFormat("ar-EG", {
                    style: "currency", minimumFractionDigits: 0, maximumFractionDigits: 0,
                    currency: "EGP",
                  }).format(order.shippingCost || 0)}
                </span>
              </div>
            )}
            {order.tax > 0 && (
              <div className="flex justify-between">
                <span className="text-sm text-muted-foreground">Tax</span>
                <span className="font-medium">
                  {new Intl.NumberFormat("ar-EG", {
                    style: "currency", minimumFractionDigits: 0, maximumFractionDigits: 0,
                    currency: "EGP",
                  }).format(order.tax || 0)}
                </span>
              </div>
            )}
            <div className="flex justify-between pt-2 border-t">
              <span className="font-semibold">Total</span>
              <span className="font-bold text-lg">
                {new Intl.NumberFormat("ar-EG", {
                  style: "currency", minimumFractionDigits: 0, maximumFractionDigits: 0,
                  currency: "EGP",
                }).format(order.total || 0)}
              </span>
            </div>
            {subOrders.length > 0 && (
              <div className="pt-3 border-t">
                <div className="flex justify-between text-xs text-muted-foreground mb-1">
                  <span>SubOrders</span>
                  <span>{subOrders.length}</span>
                </div>
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>Total Commission</span>
                  <span className="font-medium text-purple-600">
                    {new Intl.NumberFormat("ar-EG", {
                      style: "currency", minimumFractionDigits: 0, maximumFractionDigits: 0,
                      currency: "EGP",
                    }).format(totalCommission)}
                  </span>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* SubOrders */}
      <Card>
        <CardHeader>
          <CardTitle>SubOrders ({subOrders.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {loadingSubOrders ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : subOrders.length === 0 ? (
            <div className="text-center py-8">
              <Package className="h-12 w-12 text-muted-foreground mx-auto mb-3" />
              <p className="text-muted-foreground">No SubOrders created yet</p>
              <p className="text-xs text-muted-foreground mt-1">
                SubOrders are automatically created when order is confirmed
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {subOrders.map((subOrder: any) => (
                <div
                  key={subOrder.id}
                  className="border rounded-lg p-4 hover:bg-muted/50 transition-colors"
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1 space-y-3">
                      <div className="flex items-center gap-3 flex-wrap">
                        <span className="font-semibold text-sm">#{subOrder.id.slice(0, 8)}</span>
                        <Badge className={getStatusColor(subOrder.status)}>
                          <span className="flex items-center gap-1">
                            {getStatusIcon(subOrder.status)}
                            {subOrder.status}
                          </span>
                        </Badge>
                        {subOrder.commissionAmount && (
                          <Badge variant="outline" className="text-xs">
                            Commission: {new Intl.NumberFormat("ar-EG", {
                              style: "currency", minimumFractionDigits: 0, maximumFractionDigits: 0,
                              currency: "EGP",
                            }).format(subOrder.commissionAmount)}
                          </Badge>
                        )}
                        {subOrder.status === "DELIVERY_FAILED" && !subOrder.reScheduledAt && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleRescheduleClick(subOrder.id)}
                            className="ml-auto"
                          >
                            <RefreshCw className="h-4 w-4 mr-2" />
                            Reschedule
                          </Button>
                        )}
                        {subOrder.status === "DELIVERY_FAILED" && subOrder.reScheduledAt && (
                          <Badge variant="outline" className="ml-auto bg-yellow-50 text-yellow-800 border-yellow-300">
                            Already Rescheduled Once
                          </Badge>
                        )}
                      </div>
                      
                      {subOrder.status === "DELIVERY_FAILED" && subOrder.deliveryFailureReason && (
                        <div className="bg-red-50 border border-red-200 rounded-md p-3 text-sm">
                          <p className="font-medium text-red-800 mb-1">Delivery Failure Reason:</p>
                          <p className="text-red-700">
                            {typeof subOrder.deliveryFailureReason === 'object' 
                              ? subOrder.deliveryFailureReason.reason || 'N/A'
                              : subOrder.deliveryFailureReason}
                          </p>
                          {typeof subOrder.deliveryFailureReason === 'object' && subOrder.deliveryFailureReason.notes && (
                            <p className="text-red-600 text-xs mt-1">
                              Notes: {subOrder.deliveryFailureReason.notes}
                            </p>
                          )}
                          {subOrder.deliveryFailedAt && (
                            <p className="text-red-600 text-xs mt-1">
                              Failed at: {new Date(subOrder.deliveryFailedAt).toLocaleString()}
                            </p>
                          )}
                        </div>
                      )}
                      
                      {subOrder.trader && (
                        <div className="flex items-center gap-2 text-sm">
                          <User className="h-4 w-4 text-muted-foreground" />
                          <span className="font-medium">{subOrder.trader.companyName || subOrder.trader.user?.name}</span>
                          {subOrder.trader.user?.email && (
                            <span className="text-muted-foreground text-xs">
                              ({subOrder.trader.user.email})
                            </span>
                          )}
                        </div>
                      )}

                      {subOrder.subOrderItems && subOrder.subOrderItems.length > 0 && (
                        <div className="text-sm">
                          <p className="text-muted-foreground mb-1">
                            <span className="font-medium">{subOrder.subOrderItems.length} item(s):</span>
                          </p>
                          <div className="space-y-1">
                            {subOrder.subOrderItems.map((soi: any, idx: number) => (
                              <div key={idx} className="text-xs text-muted-foreground pl-4">
                                • {soi.orderItem?.item?.name || "Unknown"} (Qty: {soi.orderItem?.quantity})
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                        <div>
                          <p className="text-muted-foreground">Total</p>
                          <p className="font-semibold">
                            {new Intl.NumberFormat("ar-EG", {
                              style: "currency", minimumFractionDigits: 0, maximumFractionDigits: 0,
                              currency: "EGP",
                            }).format(subOrder.total || 0)}
                          </p>
                        </div>
                        {subOrder.internalPrice && (
                          <div>
                            <p className="text-muted-foreground">Supplier Price</p>
                            <p className="font-semibold">
                              {new Intl.NumberFormat("ar-EG", {
                                style: "currency", minimumFractionDigits: 0, maximumFractionDigits: 0,
                                currency: "EGP",
                              }).format(subOrder.internalPrice)}
                            </p>
                          </div>
                        )}
                        {subOrder.adminMargin && (
                          <div>
                            <p className="text-muted-foreground">Platform Margin</p>
                            <p className="font-semibold text-purple-600">
                              {new Intl.NumberFormat("ar-EG", {
                                style: "currency", minimumFractionDigits: 0, maximumFractionDigits: 0,
                                currency: "EGP",
                              }).format(subOrder.adminMargin)}
                            </p>
                          </div>
                        )}
                        {subOrder.traderId && subOrder.shippingCost > 0 && (
                          <div>
                            <p className="text-muted-foreground">Shipping Cost</p>
                            <p className="font-semibold text-blue-600">
                              {new Intl.NumberFormat("ar-EG", {
                                style: "currency", minimumFractionDigits: 0, maximumFractionDigits: 0,
                                currency: "EGP",
                              }).format(subOrder.shippingCost)}
                            </p>
                          </div>
                        )}
                        {subOrder.assignedAt && (
                          <div>
                            <p className="text-muted-foreground">Assigned</p>
                            <p className="font-semibold">
                              {new Date(subOrder.assignedAt).toLocaleDateString()}
                            </p>
                          </div>
                        )}
                        {subOrder.deliveredAt && (
                          <div>
                            <p className="text-muted-foreground">Delivered</p>
                            <p className="font-semibold text-green-600">
                              {new Date(subOrder.deliveredAt).toLocaleDateString()}
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Financial Details */}
      {financialDetails && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <DollarSign className="h-5 w-5" />
              Financial Summary
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
              <div className="p-4 bg-muted/50 rounded-lg">
                <p className="text-sm text-muted-foreground mb-1">Order Total</p>
                <p className="text-xl font-bold">
                  {new Intl.NumberFormat("ar-EG", {
                    style: "currency", minimumFractionDigits: 0, maximumFractionDigits: 0,
                    currency: "EGP",
                  }).format(financialDetails.customerPayment || order.total || 0)}
                </p>
                <p className="text-xs text-muted-foreground mt-1">Customer payment</p>
              </div>
              <div className="p-4 bg-purple-50 rounded-lg">
                <p className="text-sm text-muted-foreground mb-1">Platform Commission</p>
                <p className="text-xl font-bold text-purple-600">
                  {new Intl.NumberFormat("ar-EG", {
                    style: "currency", minimumFractionDigits: 0, maximumFractionDigits: 0,
                    currency: "EGP",
                  }).format(financialDetails.platformCommission || totalCommission)}
                </p>
                <p className="text-xs text-muted-foreground mt-1">Total commission from all SubOrders</p>
              </div>
              <div className="p-4 bg-blue-50 rounded-lg">
                <p className="text-sm text-muted-foreground mb-1">SubOrders Value</p>
                <p className="text-xl font-bold text-blue-600">
                  {new Intl.NumberFormat("ar-EG", {
                    style: "currency", minimumFractionDigits: 0, maximumFractionDigits: 0,
                    currency: "EGP",
                  }).format(totalSubOrderValue)}
                </p>
                <p className="text-xs text-muted-foreground mt-1">Total SubOrder amounts</p>
              </div>
            </div>

            {financialDetails.traders && financialDetails.traders.length > 0 && (
              <div className="border-t pt-4">
                <p className="font-semibold mb-3">Trader Breakdown</p>
                <div className="space-y-3">
                  {financialDetails.traders.map((trader: any) => (
                    <div key={trader.traderId} className="border rounded-lg p-4">
                      <div className="flex items-center justify-between mb-3">
                        <div>
                          <p className="font-medium">{trader.traderName}</p>
                          <p className="text-xs text-muted-foreground">
                            {trader.subOrders?.length || 0} SubOrder(s)
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-xs text-muted-foreground">Total Value</p>
                          <p className="text-lg font-bold">
                            {new Intl.NumberFormat("ar-EG", {
                              style: "currency", minimumFractionDigits: 0, maximumFractionDigits: 0,
                              currency: "EGP",
                            }).format(
                              trader.subOrders?.reduce((sum: number, so: any) => 
                                sum + (so.subOrderTotal || 0), 0
                              ) || 0
                            )}
                          </p>
                        </div>
                      </div>
                      {trader.subOrders && trader.subOrders.length > 0 && (
                        <div className="space-y-2 mt-3 pt-3 border-t">
                          {trader.subOrders.map((so: any) => (
                            <div key={so.subOrderId} className="flex justify-between text-xs bg-muted/30 p-2 rounded">
                              <div className="flex-1">
                                <span className="font-medium">#{so.subOrderId.slice(0, 8)}</span>
                                <span className="text-muted-foreground ml-2">
                                  {so.subOrderTotal ? new Intl.NumberFormat("ar-EG", {
                                    style: "currency", minimumFractionDigits: 0, maximumFractionDigits: 0,
                                    currency: "EGP",
                                  }).format(so.subOrderTotal) : "N/A"}
                                </span>
                              </div>
                              {so.adminMargin && (
                                <span className="text-purple-600 font-medium">
                                  Commission: {new Intl.NumberFormat("ar-EG", {
                                    style: "currency", minimumFractionDigits: 0, maximumFractionDigits: 0,
                                    currency: "EGP",
                                  }).format(so.adminMargin)}
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Reschedule Dialog */}
      <Dialog open={rescheduleDialogOpen} onOpenChange={setRescheduleDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reschedule Failed Delivery</DialogTitle>
            <DialogDescription>
              Reschedule this delivery to retry. The SubOrder will be moved back to ASSIGNED status.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="reschedule-notes">Notes (Optional)</Label>
              <Textarea
                id="reschedule-notes"
                placeholder="Add any notes about the reschedule..."
                value={rescheduleNotes}
                onChange={(e) => setRescheduleNotes(e.target.value)}
                rows={4}
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setRescheduleDialogOpen(false);
                setRescheduleNotes("");
                setSelectedSubOrderId(null);
              }}
              disabled={rescheduling}
            >
              Cancel
            </Button>
            <Button
              onClick={handleReschedule}
              disabled={rescheduling}
            >
              {rescheduling ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Rescheduling...
                </>
              ) : (
                <>
                  <RefreshCw className="h-4 w-4 mr-2" />
                  Reschedule
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
