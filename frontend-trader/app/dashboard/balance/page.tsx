"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { apiClient } from "@/lib/api/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Loader2, ArrowRight, DollarSign, Wallet, CheckCircle2, AlertCircle } from "lucide-react";
import { toast } from "react-hot-toast";
import { useI18n } from "@/lib/i18n";
import { CreditStatusBanner } from "@/components/dashboard/CreditStatusBanner";
import { cn } from "@/lib/utils";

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

interface UnpaidInvoice {
  id: string;
  invoiceNumber: string;
  totalCommission: number;
  dueDate: string;
  status: string;
}

interface BalanceInfo {
  /** Signed: positive = the trader owes the platform, negative = the platform owes the trader. */
  currentBalance: number;
  unpaidInvoices: UnpaidInvoice[];
  totalUnpaid: number;
}

interface LedgerEntry {
  id: string;
  entryType: string;
  amount: number;
  balanceAfter: number;
  description: string | null;
  createdAt: string;
}

/** Below half a pound a balance is rounding noise, not money owed either way. */
const SETTLED_EPSILON = 0.5;

export default function BalancePage() {
  const { t } = useI18n();
  const [commissionData, setCommissionData] = useState<CommissionSummary | null>(null);
  const [balanceInfo, setBalanceInfo] = useState<BalanceInfo | null>(null);
  const [entries, setEntries] = useState<LedgerEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      // The balance and activity explain the records; if they fail the page
      // still shows the records rather than an error.
      const [records, balance, ledger] = await Promise.all([
        apiClient.getMyCommissionRecords(),
        apiClient.getMyCommissionBalance().catch(() => null),
        apiClient.getMyLedgerEntries(50).catch(() => []),
      ]);
      setCommissionData(records);
      setBalanceInfo(balance);
      setEntries(Array.isArray(ledger) ? ledger : []);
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

  const formatDate = (date: Date | string | null) => {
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
      WAIVED: t.balance.waivedCommission,
    };
    return statusMap[status] || status;
  };

  const getEntryLabel = (entry: LedgerEntry) => {
    const labels: Record<string, string> = {
      ACCRUED: t.balance.entryAccrued,
      PAID: t.balance.entryPaid,
      DEPOSIT_PAYABLE: t.balance.entryDepositPayable,
      PAYOUT: t.balance.entryPayout,
      REVERSED: t.balance.entryReversed,
      WAIVED: t.balance.entryWaived,
    };
    return labels[entry.entryType] || entry.description || entry.entryType;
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

  const balance = Number(balanceInfo?.currentBalance ?? 0);
  const owesPlatform = balance > SETTLED_EPSILON;
  const owedByPlatform = balance < -SETTLED_EPSILON;
  const unpaidInvoices = balanceInfo?.unpaidInvoices ?? [];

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

      {/* Where the trader stands, in one colour-coded answer. The ledger balance
          is signed: positive means they owe the platform, negative means the
          platform owes them (e.g. a cabin deposit held for a factory that has
          delivered). */}
      {balanceInfo && (
        <Card
          className={cn(
            "border-2",
            owesPlatform && "border-red-300 bg-red-50 dark:bg-red-950/20",
            owedByPlatform && "border-green-300 bg-green-50 dark:bg-green-950/20",
            !owesPlatform && !owedByPlatform && "border-muted"
          )}
        >
          <CardContent className="flex flex-col gap-2 p-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              {owesPlatform ? (
                <AlertCircle className="h-8 w-8 text-red-600" />
              ) : owedByPlatform ? (
                <Wallet className="h-8 w-8 text-green-600" />
              ) : (
                <CheckCircle2 className="h-8 w-8 text-muted-foreground" />
              )}
              <div>
                <p className="text-sm text-muted-foreground">{t.balance.positionTitle}</p>
                <p
                  className={cn(
                    "text-lg font-semibold",
                    owesPlatform && "text-red-700",
                    owedByPlatform && "text-green-700"
                  )}
                >
                  {owesPlatform
                    ? t.balance.positionOwedToPlatform
                    : owedByPlatform
                      ? t.balance.positionOwedToYou
                      : t.balance.positionSettled}
                </p>
                {(owesPlatform || owedByPlatform) && (
                  <p className="text-xs text-muted-foreground">
                    {owesPlatform
                      ? t.balance.positionOwedToPlatformHint
                      : t.balance.positionOwedToYouHint}
                  </p>
                )}
              </div>
            </div>
            {(owesPlatform || owedByPlatform) && (
              <div
                className={cn(
                  "text-3xl font-bold",
                  owesPlatform ? "text-red-700" : "text-green-700"
                )}
              >
                {formatCurrency(Math.abs(balance))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {unpaidInvoices.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>{t.balance.unpaidInvoices}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead>
                  <tr className="border-b">
                    <th className="text-right p-3 font-semibold">{t.balance.invoiceNumber}</th>
                    <th className="text-right p-3 font-semibold">{t.balance.amount}</th>
                    <th className="text-right p-3 font-semibold">{t.balance.dueDate}</th>
                    <th className="text-right p-3 font-semibold">{t.common.status}</th>
                  </tr>
                </thead>
                <tbody>
                  {unpaidInvoices.map((invoice) => (
                    <tr key={invoice.id} className="border-b">
                      <td className="p-3 font-medium">{invoice.invoiceNumber}</td>
                      <td className="p-3">{formatCurrency(Number(invoice.totalCommission))}</td>
                      <td className="p-3">{formatDate(invoice.dueDate)}</td>
                      <td className="p-3">
                        <Badge
                          variant="outline"
                          className={cn(
                            invoice.status === "OVERDUE"
                              ? "border-red-400 bg-red-50 text-red-700"
                              : "border-amber-400 bg-amber-50 text-amber-700"
                          )}
                        >
                          {invoice.status === "OVERDUE"
                            ? t.balance.invoiceOverdue
                            : t.balance.invoiceIssued}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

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
            <CardTitle className="text-sm font-medium">{t.balance.waivedCommission}</CardTitle>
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

      {/* Account activity: every ledger movement, signed. Red raises what the
          trader owes; green lowers it or is money owed to them. */}
      <Card>
        <CardHeader>
          <CardTitle>{t.balance.ledgerTitle}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr className="border-b">
                  <th className="text-right p-3 font-semibold">{t.common.date}</th>
                  <th className="text-right p-3 font-semibold">{t.common.status}</th>
                  <th className="text-right p-3 font-semibold">{t.balance.amount}</th>
                  <th className="text-right p-3 font-semibold">{t.balance.ledgerBalanceAfter}</th>
                </tr>
              </thead>
              <tbody>
                {entries.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="text-center p-8 text-muted-foreground">
                      {t.balance.ledgerEmpty}
                    </td>
                  </tr>
                ) : (
                  entries.map((entry) => {
                    const amount = Number(entry.amount);
                    return (
                      <tr key={entry.id} className="border-b hover:bg-muted/50">
                        <td className="p-3">{formatDate(entry.createdAt)}</td>
                        <td className="p-3">{getEntryLabel(entry)}</td>
                        <td
                          className={cn(
                            "p-3 font-semibold",
                            amount > 0 ? "text-red-700" : "text-green-700"
                          )}
                          dir="ltr"
                        >
                          {amount > 0 ? "+" : "−"}
                          {formatCurrency(Math.abs(amount))}
                        </td>
                        <td className="p-3" dir="ltr">
                          {formatCurrency(Number(entry.balanceAfter))}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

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
                  <th className="text-right p-3 font-semibold">{t.balance.orderType}</th>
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
                        {record.cabinOrderId && (
                          <Link href={`/dashboard/cabin-orders/${record.cabinOrderId}`}>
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
