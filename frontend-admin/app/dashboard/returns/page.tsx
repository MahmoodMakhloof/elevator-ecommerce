"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { apiClient } from "@/lib/api/client";
import { arabicErrorMessage, arabicLabel } from "@/lib/i18n";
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
import { Loader2, PackageX, Search, Filter, TrendingUp, ChevronRight, ChevronLeft } from "lucide-react";
import { toast } from "react-hot-toast";
import { formatCurrency, formatDate } from "@/lib/utils";

const PAGE_SIZE = 20;

const statusColors: Record<string, string> = {
  REQUESTED: "bg-orange-500",
  UNDER_REVIEW: "bg-blue-500",
  APPROVED: "bg-green-500",
  REJECTED: "bg-red-500",
  PROCESSING: "bg-purple-500",
  COMPLETED: "bg-green-600",
  CANCELLED: "bg-gray-500",
};

const STATUSES = ["REQUESTED", "UNDER_REVIEW", "APPROVED", "PROCESSING", "COMPLETED", "REJECTED", "CANCELLED"];

export default function ReturnsPage() {
  const [returns, setReturns] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [search, setSearch] = useState("");

  const fetchReturns = async () => {
    try {
      setLoading(true);
      const res = await apiClient.getAdminReturns({
        status: statusFilter === "all" ? undefined : statusFilter,
        page,
        limit: PAGE_SIZE,
      });
      setReturns(res.data || []);
      setTotal(res.total || 0);
    } catch (error: any) {
      console.error("Error fetching returns:", error);
      toast.error(arabicErrorMessage(error?.response?.data?.message, error?.response?.status) || "فشل تحميل المرتجعات");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReturns();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter, page]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const filteredReturns = returns.filter((r) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      r.returnNumber?.toLowerCase().includes(q) ||
      r.order?.orderNumber?.toLowerCase().includes(q) ||
      r.user?.name?.toLowerCase().includes(q) ||
      r.user?.email?.toLowerCase().includes(q) ||
      r.trader?.companyName?.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">المرتجعات</h1>
          <p className="text-muted-foreground mt-2">
            المورد يراجع الطلب ويستلم المنتجات، والإدارة تُكمل المرتجع وتسجل رد المبلغ للعميل
          </p>
        </div>
        <Button asChild>
          <Link href="/dashboard/returns/analytics">
            <TrendingUp className="me-2 h-4 w-4" />
            الإحصائيات
          </Link>
        </Button>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-col gap-3 md:flex-row md:items-center">
            <div className="flex-1 relative">
              <Search className="absolute start-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="بحث برقم المرتجع أو الطلب أو العميل أو المورد في هذه الصفحة..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="ps-10"
              />
            </div>
            <div className="flex items-center gap-2">
              <Filter className="h-4 w-4 text-muted-foreground" />
              <Select
                value={statusFilter}
                onValueChange={(v) => {
                  setStatusFilter(v);
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-[200px]">
                  <SelectValue placeholder="جميع الحالات" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">جميع الحالات</SelectItem>
                  {STATUSES.map((value) => (
                    <SelectItem key={value} value={value}>
                      {value === "PROCESSING" ? "بانتظار إكمال الإدارة" : arabicLabel(value)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center min-h-[300px]">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
          ) : filteredReturns.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12">
              <PackageX className="h-12 w-12 text-muted-foreground mb-4" />
              <p className="text-lg font-medium text-muted-foreground">لا توجد مرتجعات</p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredReturns.map((r) => (
                <Card key={r.id} className="hover:shadow-lg transition-shadow">
                  <CardHeader>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <CardTitle className="text-xl">{r.returnNumber}</CardTitle>
                        <p className="text-sm text-muted-foreground mt-1">
                          طلب: {r.order?.orderNumber || r.orderId?.slice(-6)}
                        </p>
                      </div>
                      <div className="flex flex-col items-end gap-1">
                        <Badge className={statusColors[r.status] || "bg-gray-500"}>{arabicLabel(r.status)}</Badge>
                        {r.status === "PROCESSING" && (
                          <span className="text-xs font-medium text-purple-600">يحتاج إكمال الإدارة</span>
                        )}
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-5 gap-4 text-sm">
                      <div>
                        <p className="text-muted-foreground">العميل</p>
                        <p className="font-medium">{r.user?.name || "غير معروف"}</p>
                        <p className="text-xs text-muted-foreground">{r.user?.email}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">المورد</p>
                        <p className="font-medium">{r.trader?.companyName || r.trader?.user?.name || "غير معروف"}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">النوع</p>
                        <p className="font-medium">{arabicLabel(r.returnType)}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">قيمة المرتجع (سعر العميل)</p>
                        <p className="font-medium">{formatCurrency(r.refundableAmount || 0)}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">تاريخ الطلب</p>
                        <p className="font-medium">{formatDate(r.requestedAt)}</p>
                      </div>
                    </div>
                    {r.reason && <p className="text-sm text-muted-foreground line-clamp-2">{r.reason}</p>}
                    <div className="flex justify-end">
                      <Button asChild variant="outline">
                        <Link href={`/dashboard/returns/${r.id}`}>عرض التفاصيل</Link>
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          {!loading && total > PAGE_SIZE && (
            <div className="flex items-center justify-between pt-6">
              <p className="text-sm text-muted-foreground">
                صفحة {page} من {totalPages} — إجمالي {total} مرتجع
              </p>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                  <ChevronRight className="h-4 w-4" />
                  السابق
                </Button>
                <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
                  التالي
                  <ChevronLeft className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
