"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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

interface PendingAssignment {
  assignmentId: string;
  orderId: string;
  orderNumber: string;
  customer: {
    id: string;
    name: string;
    email: string;
  };
  item: {
    id: string;
    name: string;
  } | null;
  supplierScore: number;
  assignedAt: Date;
  timeoutAt: Date;
  remainingMinutes: number;
}

export default function PendingAssignmentsPage() {
  const [assignments, setAssignments] = useState<PendingAssignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  useEffect(() => {
    loadAssignments();

    // Refresh every minute to update remaining time
    const interval = setInterval(loadAssignments, 60000);
    return () => clearInterval(interval);
  }, []);

  const loadAssignments = async () => {
    try {
      const data = await apiClient.getPendingAssignments();
      setAssignments(data);
    } catch (error) {
      console.error("Error loading assignments:", error);
      toast.error("Failed to load pending assignments");
    } finally {
      setLoading(false);
    }
  };

  const handleAccept = async (assignmentId: string) => {
    setActionLoading(assignmentId);
    try {
      await apiClient.acceptAssignment(assignmentId);
      toast.success("Order assignment accepted successfully!");
      loadAssignments();
    } catch (error) {
      console.error("Error accepting assignment:", error);
      toast.error("Failed to accept assignment");
    } finally {
      setActionLoading(null);
    }
  };

  const handleReject = async (assignmentId: string) => {
    setActionLoading(assignmentId);
    try {
      await apiClient.rejectAssignment(assignmentId);
      toast.success(
        "Order assignment rejected. System will find next supplier."
      );
      loadAssignments();
    } catch (error) {
      console.error("Error rejecting assignment:", error);
      toast.error("Failed to reject assignment");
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

      {assignments.length === 0 ? (
        <Card className="border-2">
          <CardContent className="flex flex-col items-center justify-center py-12">
            <Package className="h-12 w-12 text-muted-foreground mb-4" />
            <p className="text-lg font-medium text-muted-foreground">
              No pending assignments
            </p>
            <p className="text-sm text-muted-foreground mt-2">
              New order assignments will appear here
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-6">
          {assignments.map((assignment) => (
            <Card
              key={assignment.assignmentId}
              className="border-2 shadow-lg hover:shadow-xl transition-shadow"
            >
              <CardHeader className="pb-4">
                <div className="flex items-start justify-between">
                  <div>
                    <CardTitle className="text-xl">
                      {assignment.item?.name || "Item"}
                    </CardTitle>
                    <p className="text-sm text-muted-foreground mt-1">
                      Order: {assignment.orderNumber}
                    </p>
                  </div>
                  <Badge
                    variant={
                      assignment.remainingMinutes > 10
                        ? "default"
                        : "destructive"
                    }
                    className="flex items-center gap-1"
                  >
                    <Clock className="h-3 w-3" />
                    {formatTime(assignment.remainingMinutes)}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="flex items-center gap-2">
                    <User className="h-4 w-4 text-muted-foreground" />
                    <div>
                      <p className="text-sm font-medium">
                        {assignment.customer.name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {assignment.customer.email}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Package className="h-4 w-4 text-muted-foreground" />
                    <div>
                      <p className="text-sm font-medium">
                        Score: {assignment.supplierScore}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Assigned:{" "}
                        {new Date(assignment.assignedAt).toLocaleString()}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-3 pt-4 border-t">
                  <Button
                    onClick={() => handleAccept(assignment.assignmentId)}
                    disabled={actionLoading === assignment.assignmentId}
                    className="flex-1 bg-green-600 hover:bg-green-700"
                  >
                    {actionLoading === assignment.assignmentId ? (
                      <Loader2 className="h-4 w-4 animate-spin mr-2" />
                    ) : (
                      <CheckCircle className="h-4 w-4 mr-2" />
                    )}
                    Accept Order
                  </Button>
                  <Button
                    onClick={() => handleReject(assignment.assignmentId)}
                    disabled={actionLoading === assignment.assignmentId}
                    variant="destructive"
                    className="flex-1"
                  >
                    {actionLoading === assignment.assignmentId ? (
                      <Loader2 className="h-4 w-4 animate-spin mr-2" />
                    ) : (
                      <XCircle className="h-4 w-4 mr-2" />
                    )}
                    Reject Order
                  </Button>
                </div>

                {assignment.remainingMinutes <= 10 &&
                  assignment.remainingMinutes > 0 && (
                    <div className="bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg p-3">
                      <p className="text-sm text-yellow-800 dark:text-yellow-200">
                        ⚠️ This assignment will expire soon. Please accept or
                        reject before timeout.
                      </p>
                    </div>
                  )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
