"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { Order } from "@/lib/types";
import { apiClient } from "@/lib/api/client";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Loader2, Search, ShoppingBag } from "lucide-react";
import { toast } from "react-hot-toast";

const getStatusBadgeVariant = (status: string) => {
  switch (status) {
    case "DELIVERED":
      return "default" as const;
    case "SHIPPED":
      return "secondary" as const;
    case "CONFIRMED":
      return "outline" as const;
    case "CANCELLED":
      return "destructive" as const;
    case "PENDING":
    default:
      return "outline" as const;
  }
};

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

export default function OrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [assignmentMode, setAssignmentMode] = useState<"automatic" | "manual">("automatic");
  const [loadingMode, setLoadingMode] = useState(false);
  const [assignmentStrategy, setAssignmentStrategy] = useState<"best_per_item" | "most_availability">("best_per_item");
  const [loadingStrategy, setLoadingStrategy] = useState(false);

  useEffect(() => {
    loadOrders();
    loadAssignmentMode();
    loadAssignmentStrategy();
  }, []);

  const loadAssignmentMode = async () => {
    try {
      const settings = await apiClient.getSystemSettings();
      const ordersSettings = (settings as any)?.orders || [];
      const modeSetting = ordersSettings.find(
        (s: any) => s.key === "order_assignment_mode"
      );
      setAssignmentMode(modeSetting?.value || "automatic");
    } catch (error) {
      console.error("Error loading assignment mode:", error);
    }
  };

  const loadAssignmentStrategy = async () => {
    try {
      const settings = await apiClient.getSystemSettings();
      const ordersSettings = (settings as any)?.orders || [];
      const strategySetting = ordersSettings.find(
        (s: any) => s.key === "assignment_strategy"
      );
      setAssignmentStrategy(strategySetting?.value || "best_per_item");
    } catch (error) {
      console.error("Error loading assignment strategy:", error);
    }
  };

  const handleToggleAssignmentMode = async () => {
    const newMode = assignmentMode === "automatic" ? "manual" : "automatic";
    setLoadingMode(true);
    try {
      await apiClient.updateSystemSettings([
        { key: "order_assignment_mode", value: newMode },
      ]);
      setAssignmentMode(newMode);
      toast.success(
        `Assignment mode changed to ${newMode === "automatic" ? "Automatic" : "Manual"}`
      );
    } catch (error) {
      console.error("Error updating assignment mode:", error);
      toast.error("Failed to update assignment mode");
    } finally {
      setLoadingMode(false);
    }
  };

  const handleToggleAssignmentStrategy = async () => {
    const newStrategy = assignmentStrategy === "best_per_item" ? "most_availability" : "best_per_item";
    setLoadingStrategy(true);
    try {
      await apiClient.updateSystemSettings([
        { key: "assignment_strategy", value: newStrategy },
      ]);
      setAssignmentStrategy(newStrategy);
      toast.success(
        `Assignment strategy changed to ${newStrategy === "most_availability" ? "Most Availability" : "Best Per Item"}`
      );
    } catch (error) {
      console.error("Error updating assignment strategy:", error);
      toast.error("Failed to update assignment strategy");
    } finally {
      setLoadingStrategy(false);
    }
  };

  const loadOrders = async () => {
    setLoading(true);
    try {
      const data = await apiClient.getOrders();
      setOrders(data || []);
    } catch (error) {
      console.error("Error loading orders:", error);
      toast.error("Failed to load orders");
    } finally {
      setLoading(false);
    }
  };

  const filteredOrders = useMemo(() => {
    let filtered = [...orders];

    if (search) {
      const searchLower = search.toLowerCase();
      filtered = filtered.filter(
        (o) =>
          o.id.toLowerCase().includes(searchLower) ||
          o.user?.name.toLowerCase().includes(searchLower) ||
          o.user?.email.toLowerCase().includes(searchLower)
      );
    }

    if (statusFilter !== "all") {
      filtered = filtered.filter((o) => o.status === statusFilter);
    }

    return filtered;
  }, [orders, search, statusFilter]);

  const totalPages = Math.ceil(filteredOrders.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const paginatedOrders = filteredOrders.slice(startIndex, endIndex);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, statusFilter]);

  const handleStatusUpdate = async (orderId: string, newStatus: string) => {
    try {
      await apiClient.updateOrderStatus(orderId, newStatus);
      toast.success("Order status updated successfully");
      loadOrders();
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

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl md:text-4xl font-bold tracking-tight bg-gradient-to-r from-foreground to-foreground/70 bg-clip-text text-transparent">
            Orders Management
          </h1>
          <p className="text-muted-foreground text-base md:text-lg mt-2">
            Manage all orders on the platform
          </p>
        </div>
        <div className="flex gap-4">
          <Card className="border-2">
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div>
                  <p className="text-sm text-muted-foreground">Assignment Mode</p>
                  <p className="text-sm font-medium">
                    {assignmentMode === "automatic" ? "Automatic" : "Manual"}
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleToggleAssignmentMode}
                  disabled={loadingMode}
                >
                  {loadingMode ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    `Switch to ${assignmentMode === "automatic" ? "Manual" : "Automatic"}`
                  )}
                </Button>
              </div>
            </CardContent>
          </Card>
          <Card className="border-2">
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div>
                  <p className="text-sm text-muted-foreground">Assignment Strategy</p>
                  <p className="text-sm font-medium">
                    {assignmentStrategy === "most_availability" ? "Most Availability" : "Best Per Item"}
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleToggleAssignmentStrategy}
                  disabled={loadingStrategy}
                >
                  {loadingStrategy ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    `Switch to ${assignmentStrategy === "best_per_item" ? "Most Availability" : "Best Per Item"}`
                  )}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      <Card className="border-2 shadow-lg">
        <CardContent className="p-4">
          <div className="grid gap-4 md:grid-cols-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search orders..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger>
                <SelectValue placeholder="All Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="PENDING">Pending</SelectItem>
                <SelectItem value="CONFIRMED">Confirmed</SelectItem>
                <SelectItem value="PROCESSING">Processing</SelectItem>
                <SelectItem value="SHIPPED">Shipped</SelectItem>
                <SelectItem value="DELIVERED">Delivered</SelectItem>
                <SelectItem value="CANCELLED">Cancelled</SelectItem>
              </SelectContent>
            </Select>
            <div className="flex items-center gap-2">
              <label className="text-sm text-muted-foreground">
                Items per page:
              </label>
              <select
                value={itemsPerPage}
                onChange={(e) => {
                  setItemsPerPage(Number(e.target.value));
                  setCurrentPage(1);
                }}
                className="rounded-md border border-input bg-background px-3 py-1 text-sm"
              >
                <option value="10">10</option>
                <option value="20">20</option>
                <option value="50">50</option>
              </select>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="text-sm text-muted-foreground">
        Showing {startIndex + 1}-{Math.min(endIndex, filteredOrders.length)} of{" "}
        {filteredOrders.length} orders
      </div>

      {filteredOrders.length === 0 ? (
        <Card className="border-2 shadow-lg">
          <CardContent className="flex flex-col items-center justify-center py-16">
            <ShoppingBag className="h-16 w-16 text-muted-foreground/50 mb-4" />
            <p className="text-lg text-muted-foreground">No orders found</p>
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="grid gap-4">
            {paginatedOrders.map((order) => (
              <Card
                key={order.id}
                className="border-2 hover:shadow-lg transition-all duration-300"
              >
                <CardContent className="p-6">
                  <div className="flex flex-col gap-4">
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <div className="flex items-center gap-3 mb-2">
                          <h3 className="font-semibold text-lg">
                            Order #{order.id.slice(0, 8)}
                          </h3>
                          <Badge className={getStatusClassName(order.status)}>
                            {order.status}
                          </Badge>
                        </div>
                        <p className="text-sm text-muted-foreground">
                          {order.user?.name} • {order.user?.email}
                        </p>
                        <p className="text-sm text-muted-foreground">
                          {new Date(order.createdAt).toLocaleDateString()}
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <Select
                          value={order.status}
                          onValueChange={(value) =>
                            handleStatusUpdate(order.id, value)
                          }
                        >
                          <SelectTrigger className="w-[140px]">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="PENDING">Pending</SelectItem>
                            <SelectItem value="CONFIRMED">Confirmed</SelectItem>
                            <SelectItem value="PROCESSING">
                              Processing
                            </SelectItem>
                            <SelectItem value="SHIPPED">Shipped</SelectItem>
                            <SelectItem value="DELIVERED">Delivered</SelectItem>
                            <SelectItem value="CANCELLED">Cancelled</SelectItem>
                          </SelectContent>
                        </Select>
                        <Button variant="outline" size="sm" asChild>
                          <Link href={`/dashboard/orders/${order.id}`}>
                            View Details
                          </Link>
                        </Button>
                      </div>
                    </div>

                    {/* Order Items */}
                    {((order as any).orderItems && (order as any).orderItems.length > 0) ||
                    (order.items && order.items.length > 0) ? (
                      <div className="border-t pt-4">
                        <h4 className="text-sm font-medium mb-3">
                          Order Items:
                        </h4>
                        <div className="space-y-2">
                          {((order as any).orderItems || order.items || []).map((item: any) => (
                            <div
                              key={item.id}
                              className="flex items-center justify-between text-sm bg-muted/50 p-2 rounded"
                            >
                              <div className="flex-1">
                                <p className="font-medium">
                                  {item.item?.name ||
                                    item.product?.name ||
                                    "Unknown Item"}
                                </p>
                                <p className="text-xs text-muted-foreground">
                                  Quantity: {item.quantity}
                                </p>
                              </div>
                              <div className="text-right">
                                <p className="font-medium">
                                  {new Intl.NumberFormat("ar-EG", {
                                    style: "currency",
                                    currency: "EGP",
                                  }).format(item.price || 0)}
                                </p>
                                <p className="text-xs text-muted-foreground">
                                  Subtotal:{" "}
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
                      </div>
                    ) : null}

                    {/* Order Total */}
                    <div className="border-t pt-3 flex items-center justify-between">
                      <span className="font-semibold">Total:</span>
                      <span className="font-bold text-primary text-lg">
                        {new Intl.NumberFormat("ar-EG", {
                          style: "currency",
                          currency: "EGP",
                        }).format(order.total || 0)}
                      </span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 mt-6">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
              >
                Previous
              </Button>
              <div className="flex items-center gap-1">
                {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                  let pageNum;
                  if (totalPages <= 5) {
                    pageNum = i + 1;
                  } else if (currentPage <= 3) {
                    pageNum = i + 1;
                  } else if (currentPage >= totalPages - 2) {
                    pageNum = totalPages - 4 + i;
                  } else {
                    pageNum = currentPage - 2 + i;
                  }
                  return (
                    <Button
                      key={pageNum}
                      variant={currentPage === pageNum ? "default" : "outline"}
                      size="sm"
                      onClick={() => setCurrentPage(pageNum)}
                      className="min-w-[40px]"
                    >
                      {pageNum}
                    </Button>
                  );
                })}
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  setCurrentPage((p) => Math.min(totalPages, p + 1))
                }
                disabled={currentPage === totalPages}
              >
                Next
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
