"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { apiClient } from "@/lib/api/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Loader2, ArrowRight, DollarSign } from "lucide-react";
import { toast } from "react-hot-toast";
import { useI18n } from "@/lib/i18n";
import { CreditStatusBanner } from "@/components/dashboard/CreditStatusBanner";

interface CommissionRecord {
  id: string;
  subOrderId: string | null;
  projectOrderId: string | null;
  cabinOrderId: string | null;
  orderId: string | null;
  supplierPrice: number;
  sellingPrice: number;
  margin: number;
  status: string;
  accruedAt: Date;
  subOrder?: {
    id: string;
    orderId: string;
    total: number;
    deliveredAt: Date | null;
  } | null;
  projectOrder?: {
    id: string;
    orderNumber: string;
    total: number;
    deliveredAt: Date | null;
  } | null;
  cabinOrder?: {
    id: string;
    orderNumber: string;
    total: number;
    deliveredAt: Date | null;
  } | null;
}

interface CommissionSummary {
  totalAccrued: number;
  totalInvoiced: number;
  totalPaid: number;
  totalWaived: number;
  countAccrued: number;
  countInvoiced: number;
  countPaid: number;
  countWaived: number;
  records: CommissionRecord[];
}

export default function BalancePage() {
  const { t } = useI18n();
  const [commissionData, setCommissionData] = useState<CommissionSummary | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const data = await apiClient.getMyCommissionRecords();
      setCommissionData(data);
    } catch (error: any) {
      console.error("Error loading commission data:", error);
      toast.error(error?.response?.data?.message || t.common.error);
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("ar-EG", {
      style: "currency",
      currency: "EGP",
      minimumFractionDigits: 0, maximumFractionDigits: 0,
    }).format(amount);
  };

  const formatDate = (date: Date | null) => {
    if (!date) return "-";
    return new Date(date).toLocaleDateString("ar-EG", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  };

  const getOrderType = (record: CommissionRecord) => {
    if (record.subOrderId) return "SubOrder";
    if (record.projectOrderId) return "ProjectOrder";
    if (record.cabinOrderId) return "CabinOrder";
    return "Unknown";
  };

  const getOrderNumber = (record: CommissionRecord) => {
    if (record.subOrder) {
      return record.subOrder.orderId || record.subOrder.id.substring(0, 8);
    }
    if (record.projectOrder) {
      return record.projectOrder.orderNumber;
    }
    if (record.cabinOrder) {
      return record.cabinOrder.orderNumber;
    }
    return record.orderId || "-";
  };

  const getDeliveryDate = (record: CommissionRecord) => {
    if (record.subOrder?.deliveredAt) {
      return formatDate(record.subOrder.deliveredAt);
    }
    if (record.projectOrder?.deliveredAt) {
      return formatDate(record.projectOrder.deliveredAt);
    }
    if (record.cabinOrder?.deliveredAt) {
      return formatDate(record.cabinOrder.deliveredAt);
    }
    return formatDate(record.accruedAt);
  };

  const getStatusBadgeVariant = (status: string) => {
    switch (status) {
      case "ACCRUED":
        return "default";
      case "INVOICED":
        return "secondary";
      case "PAID":
        return "outline";
      case "WAIVED":
        return "destructive";
      default:
        return "default";
    }
  };

  const getStatusLabel = (status: string) => {
    const statusMap: Record<string, string> = {
      ACCRUED: t.balance.accruedCommission,
      INVOICED: t.balance.invoicedCommission,
      PAID: t.balance.paidCommission,
      WAIVED: t.orders.status.cancelled,
    };
    return statusMap[status] || status;
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!commissionData) {
    return (
      <div className="container mx-auto py-6">
        <Card>
          <CardContent className="pt-6">
            <p className="text-center text-muted-foreground">{t.common.error}</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="container mx-auto py-6 space-y-6">
      {/* Credit usage / block status */}
      <CreditStatusBanner />

      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link href="/dashboard">
            <Button variant="ghost" size="sm" className="flex items-center gap-2">
              <ArrowRight className="h-4 w-4" />
              {t.common.back}
            </Button>
          </Link>
          <h1 className="text-3xl font-bold">{t.balance.title}</h1>
        </div>
      </div>

      {/* Commission Summary */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{t.balance.accruedCommission}</CardTitle>
            <DollarSign className="h-4 w-4 text-yellow-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-yellow-600">
              {formatCurrency(commissionData.totalAccrued)}
            </div>
            <p className="text-xs text-muted-foreground">
              {commissionData.countAccrued} {t.common.items}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{t.balance.invoicedCommission}</CardTitle>
            <DollarSign className="h-4 w-4 text-blue-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-blue-600">
              {formatCurrency(commissionData.totalInvoiced)}
            </div>
            <p className="text-xs text-muted-foreground">
              {commissionData.countInvoiced} {t.common.items}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{t.balance.paidCommission}</CardTitle>
            <DollarSign className="h-4 w-4 text-green-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">
              {formatCurrency(commissionData.totalPaid)}
            </div>
            <p className="text-xs text-muted-foreground">
              {commissionData.countPaid} {t.common.items}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{t.orders.status.cancelled}</CardTitle>
            <DollarSign className="h-4 w-4 text-gray-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-gray-600">
              {formatCurrency(commissionData.totalWaived)}
            </div>
            <p className="text-xs text-muted-foreground">
              {commissionData.countWaived} {t.common.items}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Commission Records */}
      <Card>
        <CardHeader>
          <CardTitle>{t.balance.title}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr className="border-b">
                  <th className="text-right p-3 font-semibold">{t.orders.orderNumber}</th>
                  <th className="text-right p-3 font-semibold">{t.orders.orderNumber}</th>
                  <th className="text-right p-3 font-semibold">{t.common.date}</th>
                  <th className="text-right p-3 font-semibold">{t.balance.commissionOwed}</th>
                  <th className="text-right p-3 font-semibold">{t.common.status}</th>
                  <th className="text-right p-3 font-semibold">{t.common.actions}</th>
                </tr>
              </thead>
              <tbody>
                {commissionData.records.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="text-center p-8 text-muted-foreground">
                      {t.orders.noOrders}
                    </td>
                  </tr>
                ) : (
                  commissionData.records.map((record) => (
                    <tr key={record.id} className="border-b hover:bg-muted/50">
                      <td className="p-3">
                        <Badge variant="outline">
                          {getOrderType(record)}
                        </Badge>
                      </td>
                      <td className="p-3">{getOrderNumber(record)}</td>
                      <td className="p-3">{getDeliveryDate(record)}</td>
                      <td className="p-3">
                        <Badge variant="outline" className="bg-red-50 text-red-700">
                          {formatCurrency(record.margin)}
                        </Badge>
                      </td>
                      <td className="p-3">
                        <Badge variant={getStatusBadgeVariant(record.status)}>
                          {getStatusLabel(record.status)}
                        </Badge>
                      </td>
                      <td className="p-3">
                        {record.subOrderId && (
                          <Link href={`/dashboard/sub-orders/${record.subOrderId}`}>
                            <Button variant="outline" size="sm">
                              {t.common.view}
                            </Button>
                          </Link>
                        )}
                        {record.projectOrderId && (
                          <Link href={`/dashboard/project-orders/${record.projectOrderId}`}>
                            <Button variant="outline" size="sm">
                              {t.common.view}
                            </Button>
                          </Link>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
