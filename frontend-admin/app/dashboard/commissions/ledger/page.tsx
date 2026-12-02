"use client";

import { useState, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  BookText,
  CheckCircle2,
  Download,
  FileText,
  Loader2,
  TrendingDown,
  TrendingUp,
  UserRound,
  Wallet,
} from "lucide-react";
import { toast } from "react-hot-toast";

import { apiClient } from "@/lib/api/client";
import { ADMIN_LOCALE, apiErrorText, arabicSystemText } from "@/lib/i18n";
import { formatMoney, formatNumber } from "@/lib/format/format";
import { TraderProfile } from "@/lib/types";
import { CommissionOrderReferenceInline } from "@/components/commissions/CommissionOrderReference";
import {
  LedgerVerificationPanel,
  type LedgerVerificationResult,
} from "@/components/commissions/LedgerVerificationPanel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DateText,
  EmptyState,
  ErrorState,
  LoadingState,
  Money,
  PageHeader,
  Pagination,
  ResponsiveTable,
  Section,
  StatCard,
} from "@/components/admin";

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
  details: { subOrderCount?: number; invoiceNumbers?: string[] } | null;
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

const months = [
  "يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو",
  "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر",
];

/** Years print without digit grouping ("٢٠٢٦", not "٢٬٠٢٦"). */
const formatYear = (year: number) => year.toLocaleString(ADMIN_LOCALE, { useGrouping: false });

/**
 * The ledger amount's sign comes from the entry type (accrued +, paid −), as
 * before; the stored amount is shown as an absolute value.
 */
function typedAmount(entry: LedgerEntry): number {
  return entry.entryType === "ACCRUED" ? Math.abs(entry.amount) : -Math.abs(entry.amount);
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
  const [balanceError, setBalanceError] = useState<unknown>(null);
  const [entriesError, setEntriesError] = useState<unknown>(null);
  const [exporting, setExporting] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [verificationResult, setVerificationResult] = useState<LedgerVerificationResult | null>(null);
  const [reconcilingAll, setReconcilingAll] = useState(false);
  const [startDate, setStartDate] = useState<string>("");
  const [endDate, setEndDate] = useState<string>("");

  // For summary view
  const [ledgers, setLedgers] = useState<TraderLedger[]>([]);
  const [loadingSummary, setLoadingSummary] = useState(false);
  const [summaryError, setSummaryError] = useState<unknown>(null);
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth());

  const [loadingTraders, setLoadingTraders] = useState(true);
  const [tradersError, setTradersError] = useState<unknown>(null);

  useEffect(() => {
    loadTraders();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    // A verification result belongs to the trader it was run for.
    setVerificationResult(null);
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedTraderId, viewMode]);

  const loadTraders = async () => {
    setLoadingTraders(true);
    setTradersError(null);
    try {
      const data = await apiClient.getTraders();
      setTraders(data || []);
      if (traderIdParam && data?.find((t: TraderProfile) => t.id === traderIdParam)) {
        setSelectedTraderId(traderIdParam);
      }
    } catch (error) {
      console.error("Error loading traders:", error);
      setTradersError(error);
      toast.error("تعذّر تحميل التجار");
    } finally {
      setLoadingTraders(false);
    }
  };

  const loadBalance = async () => {
    if (!selectedTraderId) return;
    setLoadingBalance(true);
    setBalanceError(null);
    try {
      const data = await apiClient.getTraderCommissionBalance(selectedTraderId);
      setBalance(data);
    } catch (error) {
      console.error("Error loading balance:", error);
      setBalanceError(error);
      toast.error("تعذّر تحميل رصيد التاجر");
    } finally {
      setLoadingBalance(false);
    }
  };

  const loadLedgerEntries = async (page: number) => {
    if (!selectedTraderId) return;
    setLoadingEntries(true);
    setEntriesError(null);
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
      setEntriesError(error);
      toast.error("تعذّر تحميل قيود دفتر العمولات");
    } finally {
      setLoadingEntries(false);
    }
  };

  const loadLedgerHistory = async () => {
    if (!selectedTraderId) return;

    setLoadingSummary(true);
    setSummaryError(null);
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
    } catch (error) {
      console.error("Error loading ledger:", error);
      setSummaryError(error);
      toast.error(`تعذّر تحميل دفتر العمولات: ${apiErrorText(error)}`);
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
      const a = document.createElement("a");
      a.href = url;
      a.download = `ledger-entries-${selectedTraderId}-${new Date().toISOString().split("T")[0]}.csv`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
      toast.success("تم تصدير القيود بنجاح");
    } catch (error) {
      console.error("Error exporting ledger:", error);
      toast.error(`تعذّر تصدير القيود: ${apiErrorText(error)}`);
    } finally {
      setExporting(false);
    }
  };

  const handleVerifyBalance = async () => {
    if (!selectedTraderId) return;

    setVerifying(true);
    try {
      const result: LedgerVerificationResult = await apiClient.verifyLedgerBalance(selectedTraderId);
      setVerificationResult(result);
      if (result.integrity) {
        toast.success("تم التحقق من رصيد دفتر العمولات بنجاح");
      } else {
        toast.error(`تعذّر التحقق من الرصيد. الفرق: ${formatMoney(result.discrepancy, { decimals: 2 })}`);
      }
    } catch (error) {
      console.error("Error verifying balance:", error);
      toast.error(`تعذّر التحقق من رصيد دفتر العمولات: ${apiErrorText(error)}`);
    } finally {
      setVerifying(false);
    }
  };

  // Every trader: balance recomputed from the ledger vs the stored balance (read-only).
  const handleReconcileAll = async () => {
    setReconcilingAll(true);
    try {
      const result = await apiClient.reconcileAllTraderLedgers();
      const bad = result?.inconsistent?.length ?? 0;
      if (bad === 0) {
        toast.success(`أرصدة ${formatNumber(result?.traders ?? 0)} تاجر مطابقة لدفتر العمولات`);
      } else {
        toast.error(`يوجد تباين لدى ${formatNumber(bad)} من ${formatNumber(result?.traders ?? 0)} تاجر. راجع كل تاجر بزر التحقق.`);
      }
    } catch (error) {
      console.error("Error reconciling ledgers:", error);
      toast.error(`تعذّرت مطابقة الأرصدة: ${apiErrorText(error)}`);
    } finally {
      setReconcilingAll(false);
    }
  };

  const selectedTrader = traders.find((t) => t.id === selectedTraderId);
  const years = Array.from({ length: 5 }, (_, i) => new Date().getFullYear() - i);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="دفتر العمولات"
        description="عرض تاريخ دفتر العمولات والقيود الفردية"
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={handleReconcileAll} disabled={reconcilingAll}>
              {reconcilingAll ? (
                <Loader2 className="animate-spin" aria-hidden="true" />
              ) : (
                <CheckCircle2 aria-hidden="true" />
              )}
              مطابقة أرصدة كل التجار
            </Button>
            <Button variant="outline" asChild>
              <Link href="/dashboard/traders">
                <ArrowLeft className="rtl:rotate-180" aria-hidden="true" />
                العودة إلى التجار
              </Link>
            </Button>
          </div>
        }
      />

      {tradersError && traders.length === 0 ? (
        <ErrorState error={tradersError} title="تعذّر تحميل التجار" onRetry={loadTraders} />
      ) : (
        <Section title="التصفية" description="اختر التاجر وطريقة العرض">
          <div className="flex flex-col gap-4 md:flex-row md:flex-wrap md:items-end">
            <div className="flex min-w-0 flex-1 flex-col gap-1.5 md:min-w-[14rem]">
              <Label htmlFor="trader">التاجر</Label>
              <Select value={selectedTraderId} onValueChange={setSelectedTraderId} disabled={loadingTraders}>
                <SelectTrigger id="trader" className="w-full">
                  <SelectValue placeholder={loadingTraders ? "جارٍ تحميل التجار…" : "اختر تاجرًا"} />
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
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="view-mode">طريقة العرض</Label>
              <Select value={viewMode} onValueChange={(value) => setViewMode(value as "entries" | "summary")}>
                <SelectTrigger id="view-mode" className="w-full md:w-[180px]">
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
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="year">السنة</Label>
                  <Select value={selectedYear.toString()} onValueChange={(value) => setSelectedYear(parseInt(value))}>
                    <SelectTrigger id="year" className="w-full md:w-[150px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {years.map((year) => (
                        <SelectItem key={year} value={year.toString()}>
                          {formatYear(year)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="month">الشهر</Label>
                  <Select value={selectedMonth.toString()} onValueChange={(value) => setSelectedMonth(parseInt(value))}>
                    <SelectTrigger id="month" className="w-full md:w-[150px]">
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
                      <Loader2 className="animate-spin" aria-hidden="true" />
                      جارٍ التحميل...
                    </>
                  ) : (
                    "تحميل دفتر العمولات"
                  )}
                </Button>
              </>
            )}
          </div>
        </Section>
      )}

      {selectedTraderId && viewMode === "entries" && (
        <>
          {/* Trader Balance */}
          {loadingBalance ? (
            <LoadingState variant="cards" count={3} />
          ) : balanceError && !balance ? (
            <ErrorState compact error={balanceError} title="تعذّر تحميل رصيد التاجر" onRetry={loadBalance} />
          ) : balance ? (
            <Section title="رصيد التاجر" description={balance.trader.companyName} icon={<Wallet />}>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <StatCard
                  label="الرصيد الحالي"
                  value={<Money amount={balance.currentBalance} />}
                  tone={balance.currentBalance >= 0 ? "success" : "danger"}
                  emphasis
                />
                <StatCard
                  label="آخر فترة في الدفتر"
                  value={<span className="text-lg">{balance.lastLedgerPeriod || "غير متاح"}</span>}
                  hint={
                    <>
                      الرصيد الختامي: <Money amount={balance.lastLedgerClosingBalance} />
                    </>
                  }
                />
                <StatCard
                  label="الفواتير غير المدفوعة"
                  value={<span className="text-lg">{formatNumber(balance.unpaidInvoices.length)} فواتير</span>}
                  hint={
                    <>
                      الإجمالي: <Money amount={balance.totalUnpaid} />
                    </>
                  }
                  icon={<FileText />}
                />
              </div>
            </Section>
          ) : null}

          {/* Ledger Entries */}
          <Section
            title="قيود دفتر العمولات"
            description="جميع معاملات العمولة (المستحقة +، المدفوعة -)"
            icon={<BookText />}
            actions={
              <>
                <Button variant="outline" size="sm" onClick={handleVerifyBalance} disabled={verifying}>
                  {verifying ? (
                    <>
                      <Loader2 className="animate-spin" aria-hidden="true" />
                      جارٍ التحقق...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 aria-hidden="true" />
                      التحقق من الرصيد
                    </>
                  )}
                </Button>
                <Button variant="outline" size="sm" onClick={handleExport} disabled={exporting}>
                  {exporting ? (
                    <>
                      <Loader2 className="animate-spin" aria-hidden="true" />
                      جارٍ التصدير...
                    </>
                  ) : (
                    <>
                      <Download aria-hidden="true" />
                      تصدير CSV
                    </>
                  )}
                </Button>
              </>
            }
            contentClassName="flex flex-col gap-4"
          >
            {/* Date range for the CSV export */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="flex flex-1 flex-col gap-1.5">
                <Label htmlFor="startDate">تاريخ البداية (اختياري)</Label>
                <Input id="startDate" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
              </div>
              <div className="flex flex-1 flex-col gap-1.5">
                <Label htmlFor="endDate">تاريخ النهاية (اختياري)</Label>
                <Input id="endDate" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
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

            {verificationResult && <LedgerVerificationPanel result={verificationResult} />}

            {loadingEntries ? (
              <LoadingState variant="table" />
            ) : entriesError ? (
              <ErrorState compact error={entriesError} onRetry={() => loadLedgerEntries(entriesPage)} />
            ) : (
              <>
                <ResponsiveTable
                  data={ledgerEntries}
                  getRowKey={(e) => e.id}
                  empty={<EmptyState compact icon={<BookText />} title="لا توجد قيود لهذا التاجر" description="تظهر القيود هنا عند استحقاق العمولة أو سدادها." />}
                  columns={[
                    {
                      key: "date",
                      header: "التاريخ",
                      cell: (e) => <DateText value={e.createdAt} withTime className="font-medium" />,
                      mobile: "subtitle",
                    },
                    {
                      key: "type",
                      header: "النوع",
                      cell: (e) =>
                        e.entryType === "ACCRUED" ? (
                          <Badge variant="success">
                            <TrendingUp aria-hidden="true" />
                            مستحقة
                          </Badge>
                        ) : (
                          <Badge variant="danger">
                            <TrendingDown aria-hidden="true" />
                            مدفوعة
                          </Badge>
                        ),
                      mobile: "badge",
                    },
                    {
                      key: "description",
                      header: "الوصف",
                      cell: (e) => (
                        <div className="flex flex-col gap-1">
                          <p className="text-sm">{arabicSystemText(e.description)}</p>
                          {e.commissionRecord && (
                            <p className="text-xs text-muted-foreground">
                              <CommissionOrderReferenceInline commissionRecord={e.commissionRecord} />
                            </p>
                          )}
                          {e.invoice && (
                            <p className="text-xs text-muted-foreground">
                              الفاتورة: <bdi dir="ltr">{e.invoice.invoiceNumber}</bdi>
                            </p>
                          )}
                        </div>
                      ),
                      mobile: "title",
                    },
                    {
                      key: "amount",
                      header: "المبلغ",
                      cell: (e) => (
                        <Money
                          amount={typedAmount(e)}
                          signed
                          className={`font-semibold ${e.entryType === "ACCRUED" ? "text-success" : "text-destructive"}`}
                        />
                      ),
                      className: "text-end",
                    },
                    {
                      key: "before",
                      header: "الرصيد قبل",
                      cell: (e) => <Money amount={e.balanceBefore} className="text-muted-foreground" />,
                      className: "text-end",
                    },
                    {
                      key: "after",
                      header: "الرصيد بعد",
                      cell: (e) => <Money amount={e.balanceAfter} className="font-semibold" />,
                      className: "text-end",
                    },
                  ]}
                />
                <Pagination
                  page={entriesPage}
                  pageSize={entriesLimit}
                  total={totalEntries}
                  onPageChange={(p) => {
                    if (!loadingEntries) void loadLedgerEntries(p);
                  }}
                />
              </>
            )}
          </Section>
        </>
      )}

      {selectedTraderId && viewMode === "summary" && selectedTrader && (
        <Section
          title={`دفتر العمولات الخاص بـ ${selectedTrader.companyName || selectedTrader.user?.name}`}
          description="تاريخ دفتر العمولات"
          icon={<BookText />}
        >
          {loadingSummary ? (
            <LoadingState variant="table" count={3} />
          ) : summaryError ? (
            <ErrorState compact error={summaryError} onRetry={loadLedgerHistory} />
          ) : (
            <ResponsiveTable
              data={ledgers}
              getRowKey={(l) => l.id}
              empty={<EmptyState compact icon={<BookText />} title="لا توجد قيود" description="لا توجد قيود لهذا التاجر في الفترة المختارة." />}
              columns={[
                {
                  key: "period",
                  header: "الفترة",
                  cell: (l) => <span className="font-medium">{l.periodLabel}</span>,
                  mobile: "title",
                },
                {
                  key: "opening",
                  header: "الرصيد الافتتاحي",
                  cell: (l) => <Money amount={l.openingBalance} />,
                  className: "text-end",
                },
                {
                  key: "accrued",
                  header: (
                    <span className="inline-flex items-center gap-1 text-success">
                      <TrendingUp className="size-4" aria-hidden="true" />
                      العمولات المستحقة (+)
                    </span>
                  ),
                  cell: (l) => <Money amount={l.commissionAccrued} signed className="font-semibold text-success" />,
                  className: "text-end",
                },
                {
                  key: "paid",
                  header: (
                    <span className="inline-flex items-center gap-1 text-destructive">
                      <TrendingDown className="size-4" aria-hidden="true" />
                      العمولات المدفوعة (-)
                    </span>
                  ),
                  cell: (l) => <Money amount={-l.commissionPaid} signed className="font-semibold text-destructive" />,
                  className: "text-end",
                },
                {
                  key: "closing",
                  header: "الرصيد الختامي",
                  cell: (l) => <Money amount={l.closingBalance} className="font-bold" />,
                  className: "text-end",
                },
                {
                  key: "details",
                  header: "التفاصيل",
                  cell: (l) =>
                    l.details?.subOrderCount ? (
                      <div className="text-sm text-muted-foreground">
                        <div>{formatNumber(l.details.subOrderCount)} الطلبات الفرعية</div>
                        {(l.details.invoiceNumbers?.length ?? 0) > 0 && (
                          <div>{formatNumber(l.details.invoiceNumbers?.length)} الفواتير</div>
                        )}
                      </div>
                    ) : (
                      <span className="text-muted-foreground">-</span>
                    ),
                },
              ]}
            />
          )}
        </Section>
      )}

      {!selectedTraderId && !(tradersError && traders.length === 0) && (
        <EmptyState icon={<UserRound />} title="اختر تاجرًا" description="يرجى اختيار تاجر لعرض قيوده ورصيده." />
      )}
    </div>
  );
}
