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
import { 
  Loader2, 
  ArrowLeft, 
  UserPlus, 
  Package, 
  AlertTriangle, 
  DollarSign,
  CheckCircle2,
  XCircle,
  Clock,
  Truck,
  User
} from "lucide-react";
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
    
    const subOrder = subOrders.find((so: any) => so.id === selectedSubOrderId);
    if (!subOrder) return;
    
    if (subOrder.status === "ACCEPTED") {
      toast.error("Cannot change assignment after trader has accepted it");
      setAssignDialogOpen(false);
      setSelectedSubOrderId(null);
      return;
    }
    
    if (subOrder.status === "ASSIGNED" && subOrder.traderId && showWarning) {
      setPendingAssignmentChange({ subOrderId: selectedSubOrderId, traderId });
      setWarningDialogOpen(true);
      setSelectedTraderId(traderId);
      return;
    }
    
    try {
      await apiClient.assignSubOrder(selectedSubOrderId, traderId);
      toast.success("Trader assigned successfully");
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
      toast.success("Trader assigned successfully");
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
      toast.success("Order status updated");
      loadOrder();
    } catch (error: any) {
      const message = error.response?.data?.message || error.message || "Failed to update order";
      toast.error(message);
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "ACCEPTED":
      case "DELIVERED":
        return <CheckCircle2 className="h-4 w-4 text-green-600" />;
      case "REJECTED":
      case "CANCELLED":
        return <XCircle className="h-4 w-4 text-red-600" />;
      case "ASSIGNED":
      case "CONFIRMED":
        return <Clock className="h-4 w-4 text-blue-600" />;
      case "SHIPPED":
        return <Truck className="h-4 w-4 text-orange-600" />;
      default:
        return <Package className="h-4 w-4 text-gray-600" />;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "ACCEPTED":
      case "DELIVERED":
        return "bg-green-100 text-green-800 border-green-300";
      case "REJECTED":
      case "CANCELLED":
        return "bg-red-100 text-red-800 border-red-300";
      case "ASSIGNED":
      case "CONFIRMED":
        return "bg-blue-100 text-blue-800 border-blue-300";
      case "SHIPPED":
        return "bg-orange-100 text-orange-800 border-orange-300";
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
  const acceptedSubOrders = subOrders.filter((so: any) => so.status === "ACCEPTED");
  const rejectedSubOrders = subOrders.filter((so: any) => so.status === "REJECTED");
  const pendingSubOrders = subOrders.filter((so: any) => 
    ["CONFIRMED", "ASSIGNED"].includes(so.status)
  );

  // Get rejected traders
  const rejectedTraders = new Set<string>();
  subOrders.forEach((so: any) => {
    if (so.assignmentHistory) {
      so.assignmentHistory.forEach((hist: any) => {
        if (hist.status === "REJECTED" && hist.trader?.id) {
          rejectedTraders.add(hist.trader.id);
        }
      });
    }
  });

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
            <h1 className="text-2xl font-bold">Order #{order.id.slice(0, 8)}</h1>
            <p className="text-sm text-muted-foreground">
              {new Date(order.createdAt).toLocaleDateString()}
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
                    style: "currency",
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
                <p className="text-sm text-muted-foreground">Accepted</p>
                <p className="text-2xl font-bold text-green-600">{acceptedSubOrders.length}</p>
              </div>
              <CheckCircle2 className="h-8 w-8 text-green-600" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Pending</p>
                <p className="text-2xl font-bold text-blue-600">{pendingSubOrders.length}</p>
              </div>
              <Clock className="h-8 w-8 text-blue-600" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Rejected</p>
                <p className="text-2xl font-bold text-red-600">{rejectedSubOrders.length}</p>
              </div>
              <XCircle className="h-8 w-8 text-red-600" />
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
              Customer
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div>
              <p className="text-sm text-muted-foreground">Name</p>
              <p className="font-medium">{order.user?.name}</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Email</p>
              <p className="font-medium text-sm">{order.user?.email}</p>
            </div>
            {order.shippingAddress && (
              <div>
                <p className="text-sm text-muted-foreground">Phone</p>
                <p className="font-medium">{order.shippingAddress.phone || "N/A"}</p>
              </div>
            )}
            <div>
              <p className="text-sm text-muted-foreground">Payment Status</p>
              <Badge variant={order.paymentStatus === "PAID" ? "default" : "secondary"}>
                {order.paymentStatus}
              </Badge>
            </div>
          </CardContent>
        </Card>

        {/* Order Items Summary */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Package className="h-5 w-5" />
              Items ({((order as any).orderItems || []).length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {((order as any).orderItems || []).slice(0, 3).map((item: any) => {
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
                          style: "currency",
                          currency: "EGP",
                        }).format(item.price || 0)}
                      </p>
                      {subOrderWithItem && (
                        <div className="flex items-center gap-1 mt-1">
                          {getStatusIcon(subOrderWithItem.status)}
                          <span className="text-xs text-muted-foreground">
                            {subOrderWithItem.trader?.user?.name || "Unassigned"}
                          </span>
                        </div>
                      )}
                    </div>
                    <p className="text-sm font-bold">
                      {new Intl.NumberFormat("ar-EG", {
                        style: "currency",
                        currency: "EGP",
                      }).format(item.subtotal || item.price * item.quantity || 0)}
                    </p>
                  </div>
                );
              })}
              {((order as any).orderItems || []).length > 3 && (
                <p className="text-xs text-muted-foreground text-center pt-2">
                  +{((order as any).orderItems || []).length - 3} more items
                </p>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Warnings */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5" />
              Status
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {rejectedTraders.size > 0 && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-lg">
                <p className="text-sm font-medium text-red-800">
                  {rejectedTraders.size} Trader(s) Rejected
                </p>
                <p className="text-xs text-red-600 mt-1">
                  Excluded from future assignments
                </p>
              </div>
            )}
            {pendingSubOrders.length > 0 && (
              <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg">
                <p className="text-sm font-medium text-blue-800">
                  {pendingSubOrders.length} Pending Assignment
                </p>
                <p className="text-xs text-blue-600 mt-1">
                  Waiting for trader assignment
                </p>
              </div>
            )}
            {acceptedSubOrders.length === subOrders.length && subOrders.length > 0 && (
              <div className="p-3 bg-green-50 border border-green-200 rounded-lg">
                <p className="text-sm font-medium text-green-800">
                  All SubOrders Accepted
                </p>
                <p className="text-xs text-green-600 mt-1">
                  Order is processing
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* SubOrders - Simplified */}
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
              <p className="text-muted-foreground">No SubOrders yet</p>
            </div>
          ) : (
            <div className="space-y-3">
              {subOrders.map((subOrder: any) => (
                <div
                  key={subOrder.id}
                  className="border rounded-lg p-4 hover:bg-muted/50 transition-colors"
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1 space-y-2">
                      <div className="flex items-center gap-2">
                        <span className="font-medium">#{subOrder.id.slice(0, 8)}</span>
                        <Badge className={getStatusColor(subOrder.status)}>
                          <span className="flex items-center gap-1">
                            {getStatusIcon(subOrder.status)}
                            {subOrder.status}
                          </span>
                        </Badge>
                      </div>
                      
                      {subOrder.trader && (
                        <div className="flex items-center gap-2 text-sm">
                          <User className="h-4 w-4 text-muted-foreground" />
                          <span className="font-medium">{subOrder.trader.user?.name}</span>
                          <span className="text-muted-foreground">
                            ({subOrder.trader.user?.email})
                          </span>
                        </div>
                      )}

                      {subOrder.subOrderItems && subOrder.subOrderItems.length > 0 && (
                        <div className="text-sm text-muted-foreground">
                          <span className="font-medium">{subOrder.subOrderItems.length} item(s):</span>{" "}
                          {subOrder.subOrderItems
                            .map((soi: any) => `${soi.orderItem?.item?.name} (Qty: ${soi.orderItem?.quantity})`)
                            .join(", ")}
                        </div>
                      )}

                      <div className="flex items-center gap-4 text-xs text-muted-foreground">
                        <span>Total: {new Intl.NumberFormat("ar-EG", {
                          style: "currency",
                          currency: "EGP",
                        }).format(subOrder.total)}</span>
                        {subOrder.assignedAt && (
                          <span>Assigned: {new Date(subOrder.assignedAt).toLocaleDateString()}</span>
                        )}
                        {subOrder.rejectedAt && (
                          <span className="text-red-600">
                            Rejected: {new Date(subOrder.rejectedAt).toLocaleDateString()}
                          </span>
                        )}
                      </div>

                      {subOrder.rejectionReason && (
                        <div className="p-2 bg-red-50 border border-red-200 rounded text-xs text-red-700">
                          <span className="font-medium">Reason:</span> {subOrder.rejectionReason}
                        </div>
                      )}
                    </div>

                    {(subOrder.status === "CONFIRMED" || 
                      (subOrder.status === "ASSIGNED" && subOrder.traderId)) && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleOpenAssignDialog(subOrder.id)}
                      >
                        <UserPlus className="h-4 w-4 mr-2" />
                        {subOrder.traderId ? "Change" : "Assign"}
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Financial Details - Simplified */}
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
                <p className="text-sm text-muted-foreground mb-1">Customer Payment</p>
                <p className="text-xl font-bold">
                  {new Intl.NumberFormat("ar-EG", {
                    style: "currency",
                    currency: "EGP",
                  }).format(financialDetails.customerPayment)}
                </p>
              </div>
              <div className="p-4 bg-green-50 rounded-lg">
                <p className="text-sm text-muted-foreground mb-1">Deposit Received</p>
                <p className="text-xl font-bold text-green-600">
                  {new Intl.NumberFormat("ar-EG", {
                    style: "currency",
                    currency: "EGP",
                  }).format(financialDetails.depositReceived)}
                </p>
              </div>
              <div className="p-4 bg-blue-50 rounded-lg">
                <p className="text-sm text-muted-foreground mb-1">Platform Commission</p>
                <p className="text-xl font-bold text-blue-600">
                  {new Intl.NumberFormat("ar-EG", {
                    style: "currency",
                    currency: "EGP",
                  }).format(financialDetails.platformCommission)}
                </p>
              </div>
            </div>

            {financialDetails.traders && financialDetails.traders.length > 0 && (
              <div className="border-t pt-4">
                <p className="font-semibold mb-3">Trader Breakdown</p>
                <div className="space-y-3">
                  {financialDetails.traders.map((trader: any) => (
                    <div key={trader.traderId} className="border rounded-lg p-3">
                      <div className="flex items-center justify-between mb-2">
                        <div>
                          <p className="font-medium">{trader.traderName}</p>
                          <p className="text-xs text-muted-foreground">
                            {trader.subOrders.length} SubOrder(s)
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-xs text-muted-foreground">Payable (Deposit)</p>
                          <p className="text-lg font-bold text-green-600">
                            {new Intl.NumberFormat("ar-EG", {
                              style: "currency",
                              currency: "EGP",
                            }).format(trader.payable ?? trader.depositShare ?? 0)}
                          </p>
                        </div>
                      </div>
                      {trader.subOrders && trader.subOrders.length > 0 && (
                        <div className="space-y-1 mt-2 pt-2 border-t">
                          {trader.subOrders.map((so: any) => (
                            <div key={so.subOrderId} className="flex justify-between text-xs">
                              <span className="text-muted-foreground">
                                #{so.subOrderId.slice(0, 8)}
                              </span>
                              <span className="font-medium">
                                {new Intl.NumberFormat("ar-EG", {
                                  style: "currency",
                                  currency: "EGP",
                                }).format(so.subOrderTotal)} (Deposit: {new Intl.NumberFormat("ar-EG", {
                                  style: "currency",
                                  currency: "EGP",
                                }).format(so.depositShare ?? 0)} | Commission: {new Intl.NumberFormat("ar-EG", {
                                  style: "currency",
                                  currency: "EGP",
                                }).format(so.adminMargin)})
                              </span>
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

      {/* Assign Trader Dialog */}
      <Dialog open={assignDialogOpen} onOpenChange={setAssignDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Assign Trader</DialogTitle>
            <DialogDescription>
              Select a trader to assign to this SubOrder
            </DialogDescription>
          </DialogHeader>
          {loadingTraders ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin" />
            </div>
          ) : availableTraders.length === 0 ? (
            <p className="text-center py-8 text-muted-foreground">
              No available traders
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

      {/* Warning Dialog */}
      <AlertDialog open={warningDialogOpen} onOpenChange={setWarningDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-amber-500" />
              Change Assignment?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This will replace the current trader assignment. Are you sure?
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
