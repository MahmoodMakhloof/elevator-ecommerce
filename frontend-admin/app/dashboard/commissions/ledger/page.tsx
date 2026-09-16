"use client";

import { arabicSystemText } from "@/lib/i18n";

import { useState, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { apiClient } from "@/lib/api/client";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { CommissionOrderReferenceInline } from "@/components/commissions/CommissionOrderReference";
import { Label } from "@/components/ui/label";
import { formatCurrency } from "@/lib/utils";
import { Loader2, Calendar, TrendingUp, TrendingDown, DollarSign, ArrowLeft, Download, CheckCircle2, AlertCircle } from "lucide-react";
import { toast } from "react-hot-toast";
import { TraderProfile } from "@/lib/types";
import Link from "next/link";

interface LedgerEntry {
  id: string;
  entryType: "ACCRUED" | "PAID";
  amount: number;
  balanceBefore: number;
  balanceAfter: number;
  description?: string;
  createdAt: string;
  commissionRecord?: {
    id: string;
    subOrderId: string;
    commissionAmount: number;
    baseAmount: number;
    subOrder?: {
      id: string;
      orderId: string;
    };
  };
  invoice?: {
    id: string;
    invoiceNumber: string;
    totalCommission: number;
  };
}

interface TraderLedger {
  id: string;
  periodStart: string;
  periodEnd: string;
  periodLabel: string;
  openingBalance: number;
  commissionAccrued: number;
  commissionPaid: number;
  closingBalance: number;
  details: any;
  trader: {
    id: string;
    companyName: string | null;
  };
}

interface TraderBalance {
  trader: {
    id: string;
    companyName: string;
    commissionBalance: number;
  };
  currentBalance: number;
  lastLedgerPeriod?: string;
  lastLedgerClosingBalance: number;
  unpaidInvoices: Array<{
    id: string;
    invoiceNumber: string;
    totalCommission: number;
    dueDate: string;
    status: string;
  }>;
  totalUnpaid: number;
}

export default function TraderLedgerPage() {
  const searchParams = useSearchParams();
  const traderIdParam = searchParams.get("traderId");
  
  const [traders, setTraders] = useState<TraderProfile[]>([]);
  const [selectedTraderId, setSelectedTraderId] = useState<string>(traderIdParam || "");
  const [viewMode, setViewMode] = useState<"entries" | "summary">("entries"); // "entries" or "summary"
  
  // For entries view
  const [balance, setBalance] = useState<TraderBalance | null>(null);
  const [ledgerEntries, setLedgerEntries] = useState<LedgerEntry[]>([]);
  const [entriesPage, setEntriesPage] = useState(1);
  const [entriesLimit] = useState(50);
  const [totalEntries, setTotalEntries] = useState(0);
  const [loadingBalance, setLoadingBalance] = useState(false);
  const [loadingEntries, setLoadingEntries] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [verificationResult, setVerificationResult] = useState<any>(null);
  const [startDate, setStartDate] = useState<string>("");
  const [endDate, setEndDate] = useState<string>("");
  
  // For summary view
  const [ledgers, setLedgers] = useState<TraderLedger[]>([]);
  const [loadingSummary, setLoadingSummary] = useState(false);
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth());
  
  const [loadingTraders, setLoadingTraders] = useState(true);

  useEffect(() => {
    loadTraders();
  }, []);

  useEffect(() => {
    if (selectedTraderId) {
      if (viewMode === "entries") {
        loadBalance();
        loadLedgerEntries(1);
      } else {
        loadLedgerHistory();
      }
    } else {
      setLedgers([]);
      setLedgerEntries([]);
      setBalance(null);
    }
  }, [selectedTraderId, viewMode]);

  const loadTraders = async () => {
    setLoadingTraders(true);
    try {
      const data = await apiClient.getTraders();
      setTraders(data || []);
      if (traderIdParam && data?.find((t: TraderProfile) => t.id === traderIdParam)) {
        setSelectedTraderId(traderIdParam);
      }
    } catch (error) {
      console.error("Error loading traders:", error);
      toast.error("تعذر تحميل التجار");
    } finally {
      setLoadingTraders(false);
    }
  };

  const loadBalance = async () => {
    if (!selectedTraderId) return;
    setLoadingBalance(true);
    try {
      const data = await apiClient.getTraderCommissionBalance(selectedTraderId);
      setBalance(data);
    } catch (error) {
      console.error("Error loading balance:", error);
      toast.error("تعذر تحميل رصيد التاجر");
    } finally {
      setLoadingBalance(false);
    }
  };

  const loadLedgerEntries = async (page: number) => {
    if (!selectedTraderId) return;
    setLoadingEntries(true);
    try {
      const data = await apiClient.getTraderLedgerEntries(selectedTraderId, {
        page,
        limit: entriesLimit,
      });
      
      if (data.entries) {
        setLedgerEntries(data.entries);
        setTotalEntries(data.total || 0);
        setEntriesPage(page);
      } else {
        // Handle non-paginated response
        setLedgerEntries(Array.isArray(data) ? data : []);
        setTotalEntries(Array.isArray(data) ? data.length : 0);
      }
    } catch (error) {
      console.error("Error loading ledger entries:", error);
      toast.error("تعذر تحميل قيود دفتر العمولات");
    } finally {
      setLoadingEntries(false);
    }
  };

  const loadLedgerHistory = async () => {
    if (!selectedTraderId) return;

    setLoadingSummary(true);
    try {
      const data = await apiClient.getTraderLedger(selectedTraderId, {
        year: selectedYear,
        month: selectedMonth,
      });
      // Handle both single ledger and array of ledgers
      if (Array.isArray(data)) {
        setLedgers(data);
      } else {
        setLedgers([data]);
      }
    } catch (error: any) {
      console.error("Error loading ledger:", error);
      toast.error(error?.response?.data?.message || "تعذر تحميل دفتر العمولات");
      setLedgers([]);
    } finally {
      setLoadingSummary(false);
    }
  };

  const handleExport = async () => {
    if (!selectedTraderId) return;

    setExporting(true);
    try {
      const blob = await apiClient.exportLedgerEntries(selectedTraderId, startDate || undefined, endDate || undefined);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ledger-entries-${selectedTraderId}-${new Date().toISOString().split('T')[0]}.csv`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
      toast.success("تم تصدير القيود بنجاح");
    } catch (error: any) {
      console.error("Error exporting ledger:", error);
      toast.error(error?.response?.data?.message || "تعذر تصدير القيود");
    } finally {
      setExporting(false);
    }
  };

  const handleVerifyBalance = async () => {
    if (!selectedTraderId) return;

    setVerifying(true);
    try {
      const result = await apiClient.verifyLedgerBalance(selectedTraderId);
      setVerificationResult(result);
      if (result.integrity) {
        toast.success("تم التحقق من رصيد دفتر العمولات بنجاح");
      } else {
        toast.error(`فشل التحقق من الرصيد. الفرق: ${formatCurrency(result.discrepancy)}`);
      }
    } catch (error: any) {
      console.error("Error verifying balance:", error);
      toast.error(error?.response?.data?.message || "تعذر التحقق من رصيد دفتر العمولات");
    } finally {
      setVerifying(false);
    }
  };

  const selectedTrader = traders.find((t) => t.id === selectedTraderId);

  const months = [
    "يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو",
    "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"
  ];

  const years = Array.from({ length: 5 }, (_, i) => new Date().getFullYear() - i);

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString("ar-EG", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const totalPages = Math.ceil(totalEntries / entriesLimit);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold sm:text-3xl">دفتر العمولات</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            عرض تاريخ دفتر العمولات والقيود الفردية
          </p>
        </div>
        <Link href="/dashboard/traders">
          <Button variant="outline" className="gap-2">
            <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
            العودة إلى التجار
          </Button>
        </Link>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>التصفية</CardTitle>
          <CardDescription>اختر التاجر وطريقة العرض</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-4 md:flex-row md:items-end">
              <div className="flex-1 space-y-2">
                <Label htmlFor="trader">التاجر</Label>
                <Select
                  value={selectedTraderId}
                  onValueChange={setSelectedTraderId}
                  disabled={loadingTraders}
                >
                  <SelectTrigger id="trader">
                    <SelectValue placeholder="اختر تاجرًا" />
                  </SelectTrigger>
                  <SelectContent>
                    {traders.map((trader: TraderProfile) => (
                      <SelectItem key={trader.id} value={trader.id}>
                        {trader.companyName || trader.user?.name || trader.id}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="view-mode">طريقة العرض</Label>
                <Select
                  value={viewMode}
                  onValueChange={(value) => setViewMode(value as "entries" | "summary")}
                >
                  <SelectTrigger id="view-mode" className="w-[180px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="entries">القيود الفردية</SelectItem>
                    <SelectItem value="summary">الملخص الشهري</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {viewMode === "summary" && (
                <>
                  <div className="space-y-2">
                    <Label htmlFor="year">السنة</Label>
                    <Select
                      value={selectedYear.toString()}
                      onValueChange={(value) => setSelectedYear(parseInt(value))}
                    >
                      <SelectTrigger id="year" className="w-[150px]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {years.map((year) => (
                          <SelectItem key={year} value={year.toString()}>
                            {year}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="month">الشهر</Label>
                    <Select
                      value={selectedMonth.toString()}
                      onValueChange={(value) => setSelectedMonth(parseInt(value))}
                    >
                      <SelectTrigger id="month" className="w-[150px]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {months.map((month, index) => (
                          <SelectItem key={index} value={index.toString()}>
                            {month}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <Button onClick={loadLedgerHistory} disabled={!selectedTraderId || loadingSummary}>
                    {loadingSummary ? (
                      <>
                        <Loader2 className="me-2 h-4 w-4 animate-spin" />
                        جارٍ التحميل...
                      </>
                    ) : (
                      "تحميل دفتر العمولات"
                    )}
                  </Button>
                </>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {selectedTraderId && viewMode === "entries" && (
        <>
          {/* Trader Balance */}
          {loadingBalance ? (
            <Card>
              <CardContent className="py-8">
                <div className="flex items-center justify-center gap-2">
                  <Loader2 className="h-6 w-6 animate-spin" />
                  <span>جارٍ تحميل الرصيد...</span>
                </div>
              </CardContent>
            </Card>
          ) : balance ? (
            <Card>
              <CardHeader>
                <CardTitle>رصيد التاجر</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <h3 className="text-xl font-semibold mb-2">{balance.trader.companyName}</h3>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="space-y-1">
                    <p className="text-sm text-muted-foreground">الرصيد الحالي</p>
                    <p className={`text-2xl font-bold ${balance.currentBalance >= 0 ? "text-green-600" : "text-red-600"}`}>
                      {formatCurrency(balance.currentBalance)}
                    </p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm text-muted-foreground">آخر فترة في الدفتر</p>
                    <p className="text-lg font-semibold">
                      {balance.lastLedgerPeriod || "غير متاح"}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      الرصيد الختامي: {formatCurrency(balance.lastLedgerClosingBalance)}
                    </p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm text-muted-foreground">الفواتير غير المدفوعة</p>
                    <p className="text-lg font-semibold">
                      {balance.unpaidInvoices.length} فواتير
                    </p>
                    <p className="text-sm text-muted-foreground">
                      الإجمالي: {formatCurrency(balance.totalUnpaid)}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          ) : null}

          {/* Ledger Entries */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle>قيود دفتر العمولات</CardTitle>
                  <CardDescription>
                    جميع معاملات العمولة (المستحقة +، المدفوعة -)
                  </CardDescription>
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleVerifyBalance}
                    disabled={verifying}
                  >
                    {verifying ? (
                      <>
                        <Loader2 className="me-2 h-4 w-4 animate-spin" />
                        جارٍ التحقق...
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="me-2 h-4 w-4" />
                        التحقق من الرصيد
                      </>
                    )}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleExport}
                    disabled={exporting}
                  >
                    {exporting ? (
                      <>
                        <Loader2 className="me-2 h-4 w-4 animate-spin" />
                        جارٍ التصدير...
                      </>
                    ) : (
                      <>
                        <Download className="me-2 h-4 w-4" />
                        تصدير CSV
                      </>
                    )}
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {/* Date Range Filters */}
              <div className="mb-4 flex gap-4 items-end">
                <div className="flex-1 space-y-2">
                  <Label htmlFor="startDate">تاريخ البداية (اختياري)</Label>
                  <Input
                    id="startDate"
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                  />
                </div>
                <div className="flex-1 space-y-2">
                  <Label htmlFor="endDate">تاريخ النهاية (اختياري)</Label>
                  <Input
                    id="endDate"
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                  />
                </div>
                <Button
                  variant="outline"
                  onClick={() => {
                    setStartDate("");
                    setEndDate("");
                  }}
                >
                  مسح
                </Button>
              </div>

              {/* Verification Result */}
              {verificationResult && (
                <div className={`mb-4 p-4 rounded-lg border ${
                  verificationResult.integrity
                    ? "bg-green-50 border-green-200"
                    : "bg-red-50 border-red-200"
                }`}>
                  <div className="flex items-center gap-2 mb-2">
                    {verificationResult.integrity ? (
                      <CheckCircle2 className="h-5 w-5 text-green-600" />
                    ) : (
                      <AlertCircle className="h-5 w-5 text-red-600" />
                    )}
                    <h4 className={`font-semibold ${
                      verificationResult.integrity ? "text-green-900" : "text-red-900"
                    }`}>
                      التحقق من الرصيد {verificationResult.integrity ? "ناجح" : "فشل"}
                    </h4>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                    <div>
                      <p className="text-muted-foreground">الرصيد المسجل</p>
                      <p className="font-semibold">{formatCurrency(verificationResult.storedBalance)}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">الرصيد المحسوب</p>
                      <p className="font-semibold">{formatCurrency(verificationResult.calculatedBalance)}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">الفرق</p>
                      <p className={`font-semibold ${
                        Math.abs(verificationResult.discrepancy) > 0.01 ? "text-red-600" : "text-green-600"
                      }`}>
                        {formatCurrency(verificationResult.discrepancy)}
                      </p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">إجمالي القيود</p>
                      <p className="font-semibold">{verificationResult.totalEntries}</p>
                    </div>
                  </div>
                  {verificationResult.discrepancies && verificationResult.discrepancies.length > 0 && (
                    <div className="mt-2">
                      <p className="text-sm font-semibold text-red-900">تم العثور على {verificationResult.discrepancies.length} فروق:</p>
                      <ul className="list-disc list-inside text-sm text-red-800 mt-1">
                        {verificationResult.discrepancies.slice(0, 5).map((d: any, idx: number) => (
                          <li key={idx}>
                            القيد {d.entryId.slice(0, 8)}: المتوقع {formatCurrency(d.expectedBalanceAfter)}، الفعلي {formatCurrency(d.actualBalanceAfter)}
                            (الفرق: {formatCurrency(d.difference)})
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
              {loadingEntries ? (
                <div className="flex items-center justify-center py-8 gap-2">
                  <Loader2 className="h-6 w-6 animate-spin" />
                  <span>جارٍ تحميل القيود...</span>
                </div>
              ) : ledgerEntries.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  لا توجد قيود لهذا التاجر.
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="rounded-md border overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>التاريخ</TableHead>
                          <TableHead>النوع</TableHead>
                          <TableHead>الوصف</TableHead>
                          <TableHead className="text-end">المبلغ</TableHead>
                          <TableHead className="text-end">الرصيد قبل</TableHead>
                          <TableHead className="text-end">الرصيد بعد</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {ledgerEntries.map((entry: LedgerEntry) => (
                          <TableRow key={entry.id}>
                            <TableCell className="font-medium">
                              {formatDate(entry.createdAt)}
                            </TableCell>
                            <TableCell>
                              {entry.entryType === "ACCRUED" ? (
                                <Badge variant="default" className="bg-green-500">
                                  <TrendingUp className="h-3 w-3 me-1" />
                                  مستحقة
                                </Badge>
                              ) : (
                                <Badge variant="destructive">
                                  <TrendingDown className="h-3 w-3 me-1" />
                                  مدفوعة
                                </Badge>
                              )}
                            </TableCell>
                            <TableCell>
                              <div className="space-y-1">
                                <p className="text-sm">{arabicSystemText(entry.description)}</p>
                                {entry.commissionRecord && (
                                  <p className="text-xs text-muted-foreground">
                                    <CommissionOrderReferenceInline commissionRecord={entry.commissionRecord} />
                                  </p>
                                )}
                                {entry.invoice && (
                                  <p className="text-xs text-muted-foreground">
                                    الفاتورة: {entry.invoice.invoiceNumber}
                                  </p>
                                )}
                              </div>
                            </TableCell>
                            <TableCell className={`text-end font-semibold ${entry.entryType === "ACCRUED" ? "text-green-600" : "text-red-600"}`}>
                              {entry.entryType === "ACCRUED" ? "+" : "-"}
                              {formatCurrency(Math.abs(entry.amount))}
                            </TableCell>
                            <TableCell className="text-end text-muted-foreground">
                              {formatCurrency(entry.balanceBefore)}
                            </TableCell>
                            <TableCell className="text-end font-semibold">
                              {formatCurrency(entry.balanceAfter)}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>

                  {/* Pagination */}
                  {totalPages > 1 && (
                    <div className="flex items-center justify-between">
                      <p className="text-sm text-muted-foreground">
                        عرض {(entriesPage - 1) * entriesLimit + 1} إلى{" "}
                        {Math.min(entriesPage * entriesLimit, totalEntries)} من {totalEntries} قيود
                      </p>
                      <div className="flex gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => loadLedgerEntries(entriesPage - 1)}
                          disabled={entriesPage === 1 || loadingEntries}
                        >
                          السابق
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => loadLedgerEntries(entriesPage + 1)}
                          disabled={entriesPage >= totalPages || loadingEntries}
                        >
                          التالي
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}

      {selectedTraderId && viewMode === "summary" && selectedTrader && (
        <Card>
          <CardHeader>
            <CardTitle>
              دفتر العمولات الخاص بـ {selectedTrader.companyName || selectedTrader.user?.name}
            </CardTitle>
            <CardDescription>
              تاريخ دفتر العمولات
            </CardDescription>
          </CardHeader>
          <CardContent>
            {loadingSummary ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
              </div>
            ) : ledgers.length === 0 ? (
              <div className="flex items-center justify-center py-8 text-muted-foreground">
                لا توجد قيود
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>الفترة</TableHead>
                      <TableHead>الرصيد الافتتاحي</TableHead>
                      <TableHead className="text-green-600">
                        <div className="flex items-center gap-1">
                          <TrendingUp className="h-4 w-4" />
                          العمولات المستحقة (+)
                        </div>
                      </TableHead>
                      <TableHead className="text-red-600">
                        <div className="flex items-center gap-1">
                          <TrendingDown className="h-4 w-4" />
                          العمولات المدفوعة (-)
                        </div>
                      </TableHead>
                      <TableHead>الرصيد الختامي</TableHead>
                      <TableHead>التفاصيل</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {ledgers.map((ledger: TraderLedger) => (
                      <TableRow key={ledger.id}>
                        <TableCell className="font-medium">
                          {ledger.periodLabel}
                        </TableCell>
                        <TableCell>
                          {formatCurrency(ledger.openingBalance)}
                        </TableCell>
                        <TableCell className="text-green-600 font-semibold">
                          +{formatCurrency(ledger.commissionAccrued)}
                        </TableCell>
                        <TableCell className="text-red-600 font-semibold">
                          -{formatCurrency(ledger.commissionPaid)}
                        </TableCell>
                        <TableCell className="font-bold">
                          {formatCurrency(ledger.closingBalance)}
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {ledger.details?.subOrderCount ? (
                            <div>
                              <div>{ledger.details.subOrderCount} الطلبات الفرعية</div>
                              {ledger.details.invoiceNumbers?.length > 0 && (
                                <div>{ledger.details.invoiceNumbers.length} الفواتير</div>
                              )}
                            </div>
                          ) : (
                            "-"
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {!selectedTraderId && (
        <Card>
          <CardContent className="py-8">
            <div className="text-center text-muted-foreground">
              يرجى اختيار تاجر لعرض قيوده ورصيده.
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
