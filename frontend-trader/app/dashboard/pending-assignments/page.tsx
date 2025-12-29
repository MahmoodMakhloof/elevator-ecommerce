"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import {
  Loader2,
  Clock,
  Package,
  User,
  CheckCircle,
  XCircle,
} from "lucide-react";
import { toast } from "react-hot-toast";
import { apiClient } from "@/lib/api/client";

interface PendingSubOrder {
  assignmentId: string; // SubOrder ID (for backward compatibility)
  subOrderId: string;
  orderId: string;
  orderNumber: string;
  customer: {
    id: string;
    name: string;
    email: string;
  };
  items: Array<{
    id: string;
    name: string;
    quantity: number;
  }>;
  item: {
    id: string;
    name: string;
  } | null; // First item (for backward compatibility)
  total: number;
  assignedAt: Date | string;
  timeoutAt: Date | string;
  remainingMinutes: number;
}

export default function PendingAssignmentsPage() {
  const [subOrders, setSubOrders] = useState<PendingSubOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [rejectDialogOpen, setRejectDialogOpen] = useState(false);
  const [selectedSubOrderId, setSelectedSubOrderId] = useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");

  useEffect(() => {
    loadAssignments();

    // Refresh every minute to update remaining time
    const interval = setInterval(loadAssignments, 60000);
    return () => clearInterval(interval);
  }, []);

  const loadAssignments = async () => {
    try {
      const data = await apiClient.getPendingSubOrders();
      setSubOrders(data);
    } catch (error) {
      console.error("Error loading SubOrders:", error);
      toast.error("Failed to load pending SubOrders");
    } finally {
      setLoading(false);
    }
  };

  const handleAccept = async (subOrderId: string) => {
    setActionLoading(subOrderId);
    try {
      await apiClient.acceptSubOrder(subOrderId);
      toast.success("SubOrder accepted successfully!");
      loadAssignments();
    } catch (error: any) {
      console.error("Error accepting SubOrder:", error);
      toast.error(error.response?.data?.message || "Failed to accept SubOrder");
    } finally {
      setActionLoading(null);
    }
  };

  const handleRejectClick = (subOrderId: string) => {
    setSelectedSubOrderId(subOrderId);
    setRejectDialogOpen(true);
  };

  const handleRejectConfirm = async () => {
    if (!selectedSubOrderId || !rejectionReason.trim()) {
      toast.error("Please provide a rejection reason");
      return;
    }

    setActionLoading(selectedSubOrderId);
    try {
      await apiClient.rejectSubOrder(selectedSubOrderId, rejectionReason.trim());
      toast.success("SubOrder rejected. System will find next trader if in automatic mode.");
      setRejectDialogOpen(false);
      setRejectionReason("");
      setSelectedSubOrderId(null);
      loadAssignments();
    } catch (error: any) {
      console.error("Error rejecting SubOrder:", error);
      toast.error(error.response?.data?.message || "Failed to reject SubOrder");
    } finally {
      setActionLoading(null);
    }
  };

  const formatTime = (minutes: number) => {
    if (minutes <= 0) return "Expired";
    if (minutes < 60) return `${minutes}m`;
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return `${hours}h ${mins}m`;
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
      <div>
        <h1 className="text-3xl md:text-4xl font-bold tracking-tight bg-gradient-to-r from-foreground to-foreground/70 bg-clip-text text-transparent">
          Pending Order Assignments
        </h1>
        <p className="text-muted-foreground text-base md:text-lg mt-2">
          Review and accept or reject order assignments
        </p>
      </div>

      {subOrders.length === 0 ? (
        <Card className="border-2">
          <CardContent className="flex flex-col items-center justify-center py-12">
            <Package className="h-12 w-12 text-muted-foreground mb-4" />
            <p className="text-lg font-medium text-muted-foreground">
              No pending SubOrders
            </p>
            <p className="text-sm text-muted-foreground mt-2">
              New SubOrder assignments will appear here
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-6">
          {subOrders.map((subOrder) => (
            <Card
              key={subOrder.subOrderId}
              className="border-2 shadow-lg hover:shadow-xl transition-shadow"
            >
              <CardHeader className="pb-4">
                <div className="flex items-start justify-between">
                  <div>
                    <CardTitle className="text-xl">
                      SubOrder #{subOrder.subOrderId.slice(0, 8)}
                    </CardTitle>
                    <p className="text-sm text-muted-foreground mt-1">
                      Order: {subOrder.orderNumber} | Total: {subOrder.total.toFixed(2)} EGP
                    </p>
                  </div>
                  <Badge
                    variant={
                      subOrder.remainingMinutes > 10
                        ? "default"
                        : "destructive"
                    }
                    className="flex items-center gap-1"
                  >
                    <Clock className="h-3 w-3" />
                    {formatTime(subOrder.remainingMinutes)}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="flex items-center gap-2">
                    <User className="h-4 w-4 text-muted-foreground" />
                    <div>
                      <p className="text-sm font-medium">
                        {subOrder.customer.name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {subOrder.customer.email}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Package className="h-4 w-4 text-muted-foreground" />
                    <div>
                      <p className="text-sm font-medium">
                        {subOrder.items.length} Item{subOrder.items.length > 1 ? 's' : ''}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Assigned:{" "}
                        {new Date(subOrder.assignedAt).toLocaleString()}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Items List */}
                <div className="border rounded-lg p-3 bg-muted/50">
                  <p className="text-sm font-medium mb-2">Items in this SubOrder:</p>
                  <ul className="space-y-1">
                    {subOrder.items.map((item, idx) => (
                      <li key={idx} className="text-sm text-muted-foreground flex justify-between">
                        <span>{item.name}</span>
                        <span className="font-medium">Qty: {item.quantity}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="flex flex-col sm:flex-row gap-3 pt-4 border-t">
                  <Button
                    onClick={() => handleAccept(subOrder.subOrderId)}
                    disabled={actionLoading === subOrder.subOrderId}
                    className="flex-1 bg-green-600 hover:bg-green-700"
                  >
                    {actionLoading === subOrder.subOrderId ? (
                      <Loader2 className="h-4 w-4 animate-spin mr-2" />
                    ) : (
                      <CheckCircle className="h-4 w-4 mr-2" />
                    )}
                    Accept SubOrder
                  </Button>
                  <Button
                    onClick={() => handleRejectClick(subOrder.subOrderId)}
                    disabled={actionLoading === subOrder.subOrderId}
                    variant="destructive"
                    className="flex-1"
                  >
                    {actionLoading === subOrder.subOrderId ? (
                      <Loader2 className="h-4 w-4 animate-spin mr-2" />
                    ) : (
                      <XCircle className="h-4 w-4 mr-2" />
                    )}
                    Reject SubOrder
                  </Button>
                </div>

                {subOrder.remainingMinutes <= 10 &&
                  subOrder.remainingMinutes > 0 && (
                    <div className="bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg p-3">
                      <p className="text-sm text-yellow-800 dark:text-yellow-200">
                        ⚠️ This SubOrder will expire soon. Please accept or reject before timeout.
                      </p>
                    </div>
                  )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Rejection Reason Dialog */}
      <Modal
        open={rejectDialogOpen}
        onClose={() => {
          setRejectDialogOpen(false);
          setRejectionReason("");
          setSelectedSubOrderId(null);
        }}
        title="Reject SubOrder"
        size="md"
      >
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Please provide a reason for rejecting this SubOrder. This reason is required.
          </p>
          <div>
            <label className="block text-sm font-medium mb-2">
              Rejection Reason <span className="text-red-500">*</span>
            </label>
            <textarea
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              placeholder="Enter reason for rejection (minimum 10 characters)..."
              className="w-full min-h-[100px] px-3 py-2 border rounded-md resize-none focus:outline-none focus:ring-2 focus:ring-ring"
              rows={4}
            />
            {rejectionReason.length > 0 && rejectionReason.length < 10 && (
              <p className="text-xs text-red-500 mt-1">
                Reason must be at least 10 characters
              </p>
            )}
          </div>
          <div className="flex gap-3 justify-end">
            <Button
              variant="outline"
              onClick={() => {
                setRejectDialogOpen(false);
                setRejectionReason("");
                setSelectedSubOrderId(null);
              }}
            >
              Cancel
            </Button>
            <Button
              onClick={handleRejectConfirm}
              disabled={!rejectionReason.trim() || rejectionReason.trim().length < 10 || actionLoading === selectedSubOrderId}
              variant="destructive"
            >
              {actionLoading === selectedSubOrderId ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  Rejecting...
                </>
              ) : (
                "Reject SubOrder"
              )}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
