"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { apiClient } from "@/lib/api/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { Loader2, PackageX, Search, Filter, TrendingUp } from "lucide-react";
import { toast } from "react-hot-toast";
import { formatDate } from "@/lib/utils";

const statusColors: Record<string, string> = {
  REQUESTED: "bg-orange-500",
  UNDER_REVIEW: "bg-blue-500",
  APPROVED: "bg-green-500",
  REJECTED: "bg-red-500",
  PROCESSING: "bg-purple-500",
  COMPLETED: "bg-green-600",
  CANCELLED: "bg-gray-500",
  PARTIALLY_APPROVED: "bg-green-400",
  PARTIALLY_REJECTED: "bg-red-400",
  PARTIALLY_COMPLETED: "bg-green-500",
};

const statusLabels: Record<string, string> = {
  REQUESTED: "مطلوب",
  UNDER_REVIEW: "قيد المراجعة",
  APPROVED: "موافق عليه",
  REJECTED: "مرفوض",
  PROCESSING: "قيد المعالجة",
  COMPLETED: "مكتمل",
  CANCELLED: "ملغي",
  PARTIALLY_APPROVED: "موافق عليه جزئياً",
  PARTIALLY_REJECTED: "مرفوض جزئياً",
  PARTIALLY_COMPLETED: "مكتمل جزئياً",
};

export default function ReturnsPage() {
  const [returns, setReturns] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [search, setSearch] = useState("");

  const fetchReturns = async () => {
    try {
      setLoading(true);
      const data = await apiClient.getAllReturns({
        status: statusFilter === "all" ? undefined : statusFilter,
      });
      setReturns(Array.isArray(data) ? data : data.data || []);
    } catch (error) {
      console.error("Error fetching returns:", error);
      toast.error("فشل تحميل المرتجعات");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReturns();
  }, [statusFilter]);

  const filteredReturns = returns.filter((r) => {
    if (!search) return true;
    const searchLower = search.toLowerCase();
    return (
      r.returnNumber.toLowerCase().includes(searchLower) ||
      r.order?.orderNumber?.toLowerCase().includes(searchLower) ||
      r.user?.name?.toLowerCase().includes(searchLower) ||
      r.user?.email?.toLowerCase().includes(searchLower)
    );
  });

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
          <h1 className="text-3xl font-bold tracking-tight">المرتجعات</h1>
          <p className="text-muted-foreground mt-2">
            إدارة جميع طلبات المرتجعات والاستبدالات
          </p>
        </div>
        <Button asChild>
          <Link href="/dashboard/returns/analytics">
            <TrendingUp className="me-2 h-4 w-4" />
            الإحصائيات
          </Link>
        </Button>
      </div>

      {/* Filters */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-4">
            <div className="flex-1 relative">
              <Search className="absolute start-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="بحث برقم المرتجع، الطلب، أو العميل..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="ps-10"
              />
            </div>
            <div className="flex items-center gap-2">
              <Filter className="h-4 w-4 text-muted-foreground" />
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-[180px]">
                  <SelectValue placeholder="جميع الحالات" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">جميع الحالات</SelectItem>
                  {Object.entries(statusLabels).map(([value, label]) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {filteredReturns.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12">
              <PackageX className="h-12 w-12 text-muted-foreground mb-4" />
              <p className="text-lg font-medium text-muted-foreground">
                لا توجد مرتجعات
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredReturns.map((returnRequest) => {
                const displayStatus = returnRequest.aggregateStatus || returnRequest.status;
                const isSplit = returnRequest.splitCount && returnRequest.splitCount > 1;
                
                return (
                  <Card key={returnRequest.id} className="hover:shadow-lg transition-shadow">
                    <CardHeader>
                      <div className="flex items-start justify-between">
                        <div>
                          <div className="flex items-center gap-2">
                            <CardTitle className="text-xl">
                              {returnRequest.returnNumber}
                            </CardTitle>
                            {isSplit && (
                              <Badge variant="outline" className="text-xs">
                                {returnRequest.splitCount} مورد
                              </Badge>
                            )}
                          </div>
                          <p className="text-sm text-muted-foreground mt-1">
                            طلب: {returnRequest.order?.orderNumber || returnRequest.orderId.slice(-6)}
                          </p>
                        </div>
                        <Badge className={statusColors[displayStatus] || "bg-gray-500"}>
                          {statusLabels[displayStatus] || displayStatus}
                        </Badge>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-sm">
                        <div>
                          <p className="text-muted-foreground">العميل</p>
                          <p className="font-medium">{returnRequest.user?.name || "غير معروف"}</p>
                          <p className="text-xs text-muted-foreground">{returnRequest.user?.email}</p>
                        </div>
                        <div>
                          <p className="text-muted-foreground">المورد</p>
                          <p className="font-medium">
                            {isSplit ? `${returnRequest.splitCount} مورد(ين)` : (returnRequest.trader?.user?.name || returnRequest.trader?.companyName || "غير معروف")}
                          </p>
                          {isSplit && returnRequest.splitReturns && (
                            <div className="text-xs text-muted-foreground mt-1">
                              {returnRequest.splitReturns.map((split: any, idx: number) => (
                                <p key={split.id}>
                                  • {split.traderName}: {statusLabels[split.status] || split.status}
                                </p>
                              ))}
                            </div>
                          )}
                        </div>
                        <div>
                          <p className="text-muted-foreground">النوع</p>
                          <p className="font-medium">
                            {returnRequest.returnType === "EXCHANGE" ? "استبدال" : "إرجاع"}
                          </p>
                        </div>
                        <div>
                          <p className="text-muted-foreground">التاريخ</p>
                          <p className="font-medium">{formatDate(returnRequest.requestedAt)}</p>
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
                            عرض التفاصيل
                          </Link>
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

