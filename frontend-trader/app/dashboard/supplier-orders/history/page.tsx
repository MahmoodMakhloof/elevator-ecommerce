"use client";

import { useState, useEffect } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { apiClient } from "@/lib/api/client";
import { toast } from "react-hot-toast";
import {
  Loader2,
  Package,
  CheckCircle,
  XCircle,
  Clock,
  History,
} from "lucide-react";
import Link from "next/link";
import { useI18n } from "@/lib/i18n";

interface Assignment {
  id: string;
  orderId: string;
  orderNumber: string;
  itemId: string;
  itemName: string;
  quantity: number;
  supplierScore: number;
  attemptOrder: number;
  status: string;
  assignedAt: string;
  respondedAt?: string;
  timeoutAt: string;
  customerName?: string;
}

export default function AssignmentHistoryPage() {
  const { t, locale } = useI18n();
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("all");
  const [pagination, setPagination] = useState({ page: 1, total: 0 });

  const statusOptions = [
    { value: "all", label: t.orders.all },
    { value: "ACCEPTED", label: t.orders.status.accepted },
    { value: "REJECTED", label: t.orders.status.rejected },
    { value: "TIMEOUT", label: t.orders.status.timeout },
  ];

  const fetchHistory = async () => {
    try {
      setLoading(true);
      const data = await apiClient.getAssignmentHistory({
        page: pagination.page,
        limit: 10,
        status: statusFilter === "all" ? undefined : statusFilter,
      });
      setAssignments(data.assignments || []);
      setPagination((prev) => ({ ...prev, total: data.total || 0 }));
    } catch (error) {
      console.error("Error fetching assignment history:", error);
      toast.error(t.common.error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHistory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pagination.page, statusFilter]);

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "ACCEPTED":
        return (
          <Badge
            variant="default"
            className="bg-green-600 flex items-center gap-1"
          >
            <CheckCircle className="h-3 w-3" />
            {t.orders.status.accepted}
          </Badge>
        );
      case "REJECTED":
        return (
          <Badge variant="destructive" className="flex items-center gap-1">
            <XCircle className="h-3 w-3" />
            {t.orders.status.rejected}
          </Badge>
        );
      case "TIMEOUT":
        return (
          <Badge variant="secondary" className="flex items-center gap-1">
            <Clock className="h-3 w-3" />
            {t.orders.status.timeout}
          </Badge>
        );
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">
            {t.orders.assignmentHistory}
          </h1>
          <p className="text-muted-foreground mt-2">
            {t.orders.noOrdersDescription}
          </p>
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-[180px]">
            <SelectValue placeholder={t.common.filter} />
          </SelectTrigger>
          <SelectContent>
            {statusOptions.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {assignments.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <History className="h-12 w-12 text-muted-foreground mb-4" />
            <p className="text-lg font-medium text-muted-foreground">
              {t.orders.noAssignmentsHistory}
            </p>
            <p className="text-sm text-muted-foreground mt-2">
              {t.orders.noOrdersDescription}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {assignments.map((assignment) => (
            <Card key={assignment.id}>
              <CardHeader>
                <div className="flex items-start justify-between">
                  <div className="space-y-1">
                    <CardTitle className="flex items-center gap-2">
                      <Package className="h-5 w-5" />
                      {assignment.itemName}
                      {assignment.attemptOrder > 1 && (
                        <Badge variant="outline">
                          {t.orders.attempt} #{assignment.attemptOrder}
                        </Badge>
                      )}
                    </CardTitle>
                    <CardDescription>
                      {t.orders.orderNumber} #{assignment.orderNumber} • {t.projects.quantity}:{" "}
                      {assignment.quantity}
                      {assignment.customerName &&
                        ` • ${t.orders.customerName}: ${assignment.customerName}`}
                    </CardDescription>
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    {getStatusBadge(assignment.status)}
                    <div className="text-xs text-muted-foreground">
                      {t.orders.score}: {assignment.supplierScore.toFixed(1)}
                    </div>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                  <div>
                    <span className="text-muted-foreground">{t.orders.assignedAt}:</span>
                    <p className="font-medium">
                      {new Date(assignment.assignedAt).toLocaleString(locale === 'ar' ? 'ar-EG' : 'en-US')}
                    </p>
                  </div>
                  {assignment.respondedAt && (
                    <div>
                      <span className="text-muted-foreground">
                        {t.orders.respondedAt}:
                      </span>
                      <p className="font-medium">
                        {new Date(assignment.respondedAt).toLocaleString(locale === 'ar' ? 'ar-EG' : 'en-US')}
                      </p>
                    </div>
                  )}
                  <div className="flex items-center justify-between col-span-1 md:col-start-3">
                    <div>
                      <span className="text-muted-foreground">{t.orders.timeoutWas}:</span>
                      <p className="font-medium">
                        {new Date(assignment.timeoutAt).toLocaleString(locale === 'ar' ? 'ar-EG' : 'en-US')}
                      </p>
                    </div>
                    {assignment.status === "ACCEPTED" && (
                      <Link href={`/dashboard/orders/${assignment.orderId}`}>
                        <Button variant="ghost" size="sm" className="text-primary truncate">
                          {t.common.view}
                        </Button>
                      </Link>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {pagination.total > 10 && (
        <div className="flex justify-center gap-2">
          <Button
            variant="outline"
            onClick={() =>
              setPagination((prev) => ({ ...prev, page: prev.page - 1 }))
            }
            disabled={pagination.page === 1}
          >
            {t.common.previous}
          </Button>
          <Button
            variant="outline"
            onClick={() =>
              setPagination((prev) => ({ ...prev, page: prev.page + 1 }))
            }
            disabled={pagination.page * 10 >= pagination.total}
          >
            {t.common.next}
          </Button>
        </div>
      )}
    </div>
  );
}
