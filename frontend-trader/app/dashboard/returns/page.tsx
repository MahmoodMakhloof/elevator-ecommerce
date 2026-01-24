"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiClient } from "@/lib/api/client";
import { toast } from "react-hot-toast";
import { Loader2, PackageX, User, Calendar, Filter } from "lucide-react";
import Link from "next/link";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useI18n } from "@/lib/i18n";

const statusColors: Record<string, string> = {
  REQUESTED: "bg-orange-500",
  UNDER_REVIEW: "bg-blue-500",
  APPROVED: "bg-green-500",
  REJECTED: "bg-red-500",
  PROCESSING: "bg-purple-500",
  COMPLETED: "bg-green-600",
  CANCELLED: "bg-gray-500",
};

export default function ReturnsPage() {
  const { t, locale } = useI18n();
  const [returns, setReturns] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>("all");

  const getStatusLabel = (status: string) => {
    const statusMap: Record<string, string> = {
      'REQUESTED': t.returns.status.pending,
      'UNDER_REVIEW': t.returns.status.pending,
      'APPROVED': t.returns.status.approved,
      'REJECTED': t.returns.status.rejected,
      'PROCESSING': t.returns.status.received,
      'COMPLETED': t.returns.status.refunded,
      'CANCELLED': t.common.cancel,
    };
    return statusMap[status] || status;
  };

  const fetchReturns = async () => {
    try {
      setLoading(true);
      const data = await apiClient.getTraderReturns(statusFilter === "all" ? undefined : statusFilter);
      setReturns(Array.isArray(data) ? data : data.data || []);
    } catch (error) {
      console.error("Error fetching returns:", error);
      toast.error(t.returns.loadError || t.common.error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReturns();
  }, [statusFilter]);

  const stats = {
    total: returns.length,
    requested: returns.filter((r) => r.status === "REQUESTED").length,
    approved: returns.filter((r) => r.status === "APPROVED").length,
    completed: returns.filter((r) => r.status === "COMPLETED").length,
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
      <div>
        <h1 className="text-3xl font-bold tracking-tight">{t.returns.title}</h1>
        <p className="text-muted-foreground mt-2">
          {t.returns.manageReturns || t.returns.myReturns}
        </p>
      </div>

      {/* Stats Cards */}
      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              {t.returns.totalReturns || t.returns.title}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.total}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              {t.returns.newRequests || t.returns.status.pending}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-orange-500">{stats.requested}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              {t.returns.status.approved}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-500">{stats.approved}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              {t.returns.completed || t.returns.status.refunded}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">{stats.completed}</div>
          </CardContent>
        </Card>
      </div>

      {/* Filter */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>{t.returns.returnsList || t.returns.myReturns}</CardTitle>
            <div className="flex items-center gap-2">
              <Filter className="h-4 w-4 text-muted-foreground" />
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-[180px]">
                  <SelectValue placeholder={t.returns.allStatuses || t.common.filter} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t.returns.allStatuses || t.common.filter}</SelectItem>
                  <SelectItem value="REQUESTED">{t.returns.status.pending}</SelectItem>
                  <SelectItem value="UNDER_REVIEW">{t.returns.status.pending}</SelectItem>
                  <SelectItem value="APPROVED">{t.returns.status.approved}</SelectItem>
                  <SelectItem value="REJECTED">{t.returns.status.rejected}</SelectItem>
                  <SelectItem value="PROCESSING">{t.returns.status.received}</SelectItem>
                  <SelectItem value="COMPLETED">{t.returns.status.refunded}</SelectItem>
                  <SelectItem value="CANCELLED">{t.common.cancel}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {returns.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12">
              <PackageX className="h-12 w-12 text-muted-foreground mb-4" />
              <p className="text-lg font-medium text-muted-foreground">
                {t.returns.noReturns}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {returns.map((returnRequest) => (
                <Card key={returnRequest.id} className="hover:shadow-lg transition-shadow">
                  <CardHeader>
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="flex items-center gap-2">
                          <CardTitle className="text-xl">
                            {returnRequest.returnNumber}
                          </CardTitle>
                          {returnRequest.returnGroupId && (
                            <Badge variant="outline" className="text-xs">
                              {t.returns.splitOrder || (locale === 'ar' ? 'جزء من طلب مقسّم' : 'Part of split order')}
                            </Badge>
                          )}
                        </div>
                        <p className="text-sm text-muted-foreground mt-1">
                          {returnRequest.subOrder 
                            ? `${t.orders.subOrder || (locale === 'ar' ? 'طلب فرعي' : 'Sub Order')}: ${returnRequest.subOrder.subOrderNumber || returnRequest.subOrder.id.slice(-6)}`
                            : `${t.orders.order || (locale === 'ar' ? 'طلب' : 'Order')}: ${returnRequest.order?.orderNumber || returnRequest.orderId.slice(-6)}`}
                        </p>
                      </div>
                      <Badge className={statusColors[returnRequest.status]}>
                        {getStatusLabel(returnRequest.status)}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div className="flex items-center gap-2">
                        <User className="h-4 w-4 text-muted-foreground" />
                        <div>
                          <p className="text-sm font-medium">
                            {returnRequest.user?.name || (locale === 'ar' ? 'عميل' : 'Customer')}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {returnRequest.user?.email || returnRequest.user?.phone}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <PackageX className="h-4 w-4 text-muted-foreground" />
                        <div>
                          <p className="text-sm font-medium">
                            {returnRequest.returnItems?.length || 0} {t.common.items}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {returnRequest.returnType === "EXCHANGE" 
                              ? (locale === 'ar' ? 'استبدال' : 'Exchange')
                              : (locale === 'ar' ? 'إرجاع' : 'Return')}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Calendar className="h-4 w-4 text-muted-foreground" />
                        <div>
                          <p className="text-sm font-medium">
                            {new Date(returnRequest.requestedAt).toLocaleDateString(locale === 'ar' ? 'ar-EG' : 'en-US')}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {t.returns.requestDate || t.common.date}
                          </p>
                        </div>
                      </div>
                    </div>
                    {returnRequest.reason && (
                      <p className="text-sm text-muted-foreground line-clamp-2">
                        {returnRequest.reason}
                      </p>
                    )}
                    <div className="flex justify-end">
                      <Button asChild variant="outline">
                        <Link href={`/dashboard/returns/${returnRequest.id}`}>
                          {t.returns.viewDetails || t.common.view}
                        </Link>
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}