"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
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
import { Loader2, Wallet, CheckCircle2, XCircle, ExternalLink } from "lucide-react";
import { toast } from "react-hot-toast";
import { formatCurrency, formatDate } from "@/lib/utils";

const statusLabels: Record<string, string> = {
  PENDING: "بانتظار التحويل",
  RECEIPT_SUBMITTED: "بانتظار التأكيد",
  CONFIRMED: "مؤكَّد",
  REJECTED: "مرفوض",
  CANCELLED: "ملغي",
};

const statusColors: Record<string, string> = {
  PENDING: "bg-yellow-500",
  RECEIPT_SUBMITTED: "bg-blue-500",
  CONFIRMED: "bg-green-500",
  REJECTED: "bg-red-500",
  CANCELLED: "bg-gray-500",
};

const methodLabels: Record<string, string> = {
  BANK_TRANSFER: "تحويل بنكي",
  MOBILE_WALLET: "محفظة إلكترونية",
  CASH: "نقدي",
  OTHER: "أخرى",
};

export default function WalletTopupsPage() {
  const [topups, setTopups] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>("RECEIPT_SUBMITTED");
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const fetchTopups = async () => {
    try {
      setLoading(true);
      const data = await apiClient.getWalletTopups(statusFilter);
      setTopups(Array.isArray(data) ? data : data.data || []);
    } catch (error) {
      console.error("Error fetching wallet top-ups:", error);
      toast.error("فشل تحميل طلبات الشحن");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTopups();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter]);

  const handleConfirm = async (id: string) => {
    setActionLoading(id + "_confirm");
    try {
      await apiClient.confirmWalletTopup(id);
      toast.success("تم تأكيد الشحن بنجاح");
      fetchTopups();
    } catch (error: any) {
      const msg = error?.response?.data?.message || error?.message || "فشل تأكيد الشحن";
      toast.error(msg);
    } finally {
      setActionLoading(null);
    }
  };

  const handleReject = async (id: string) => {
    const reason = window.prompt("سبب الرفض:");
    if (!reason || !reason.trim()) return;
    setActionLoading(id + "_reject");
    try {
      await apiClient.rejectWalletTopup(id, reason.trim());
      toast.success("تم رفض طلب الشحن");
      fetchTopups();
    } catch (error: any) {
      const msg = error?.response?.data?.message || error?.message || "فشل رفض الشحن";
      toast.error(msg);
    } finally {
      setActionLoading(null);
    }
  };

  const canAction = (status: string) =>
    status === "RECEIPT_SUBMITTED" || status === "PENDING";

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
          <h1 className="text-3xl font-bold tracking-tight">محافظ العملاء</h1>
          <p className="text-muted-foreground mt-2">
            مراجعة طلبات شحن المحافظ وإدارتها
          </p>
        </div>
      </div>

      {/* Filter */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-4">
            <Wallet className="h-5 w-5 text-muted-foreground" />
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-[220px]">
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
        </CardHeader>
        <CardContent>
          {topups.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12">
              <Wallet className="h-12 w-12 text-muted-foreground mb-4" />
              <p className="text-lg font-medium text-muted-foreground">
                لا توجد طلبات شحن
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {topups.map((topup) => {
                const isConfirming = actionLoading === topup.id + "_confirm";
                const isRejecting = actionLoading === topup.id + "_reject";
                const busy = isConfirming || isRejecting;

                return (
                  <Card key={topup.id} className="hover:shadow-lg transition-shadow">
                    <CardHeader>
                      <div className="flex items-start justify-between">
                        <div>
                          <CardTitle className="text-xl">
                            {formatCurrency(topup.amount, "EGP")}
                          </CardTitle>
                          <p className="text-sm text-muted-foreground mt-1">
                            {methodLabels[topup.method] || topup.method}
                            {topup.referenceCode && (
                              <span className="ml-2 font-mono text-xs">
                                رقم المرجع: {topup.referenceCode}
                              </span>
                            )}
                          </p>
                        </div>
                        <Badge
                          className={statusColors[topup.status] || "bg-gray-500"}
                        >
                          {statusLabels[topup.status] || topup.status}
                        </Badge>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                        <div>
                          <p className="text-muted-foreground">العميل</p>
                          <Link
                            href={`/dashboard/wallet/${topup.wallet?.user?.id}`}
                            className="font-medium text-primary hover:underline"
                          >
                            {topup.wallet?.user?.name || "غير معروف"}
                          </Link>
                          <p className="text-xs text-muted-foreground">
                            {topup.wallet?.user?.email}
                          </p>
                        </div>
                        <div>
                          <p className="text-muted-foreground">تاريخ الطلب</p>
                          <p className="font-medium">
                            {formatDate(topup.createdAt)}
                          </p>
                        </div>
                        {topup.proofImageUrl && (
                          <div>
                            <p className="text-muted-foreground">إيصال التحويل</p>
                            <a
                              href={topup.proofImageUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-primary hover:underline text-sm font-medium"
                            >
                              عرض الإيصال
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          </div>
                        )}
                      </div>

                      {canAction(topup.status) && (
                        <div className="flex justify-end gap-2 pt-2">
                          <Button
                            variant="destructive"
                            size="sm"
                            disabled={busy}
                            onClick={() => handleReject(topup.id)}
                          >
                            {isRejecting ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <XCircle className="h-4 w-4 mr-1" />
                            )}
                            رفض
                          </Button>
                          <Button
                            size="sm"
                            disabled={busy}
                            onClick={() => handleConfirm(topup.id)}
                          >
                            {isConfirming ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <CheckCircle2 className="h-4 w-4 mr-1" />
                            )}
                            تأكيد
                          </Button>
                        </div>
                      )}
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
