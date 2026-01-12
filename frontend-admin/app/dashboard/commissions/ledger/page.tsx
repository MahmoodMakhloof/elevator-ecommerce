"use client";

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
      toast.error("Failed to load traders");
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
      toast.error("Failed to load trader balance");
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
      toast.error("Failed to load ledger entries");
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
      toast.error(error?.response?.data?.message || "Failed to load ledger");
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
      toast.success("Ledger entries exported successfully");
    } catch (error: any) {
      console.error("Error exporting ledger:", error);
      toast.error(error?.response?.data?.message || "Failed to export ledger entries");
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
        toast.success("Ledger balance verification passed");
      } else {
        toast.error(`Ledger balance verification failed. Discrepancy: ${formatCurrency(result.discrepancy)}`);
      }
    } catch (error: any) {
      console.error("Error verifying balance:", error);
      toast.error(error?.response?.data?.message || "Failed to verify ledger balance");
    } finally {
      setVerifying(false);
    }
  };

  const selectedTrader = traders.find((t) => t.id === selectedTraderId);

  const months = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
  ];

  const years = Array.from({ length: 5 }, (_, i) => new Date().getFullYear() - i);

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString("en-US", {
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
          <h1 className="text-2xl font-bold sm:text-3xl">Commission Ledger</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            View commission ledger history and individual entries
          </p>
        </div>
        <Link href="/dashboard/traders">
          <Button variant="outline" className="gap-2">
            <ArrowLeft className="h-4 w-4" />
            Back to Traders
          </Button>
        </Link>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Filters</CardTitle>
          <CardDescription>Select trader and view mode</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-4 md:flex-row md:items-end">
              <div className="flex-1 space-y-2">
                <Label htmlFor="trader">Trader</Label>
                <Select
                  value={selectedTraderId}
                  onValueChange={setSelectedTraderId}
                  disabled={loadingTraders}
                >
                  <SelectTrigger id="trader">
                    <SelectValue placeholder="Select trader" />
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
                <Label htmlFor="view-mode">View Mode</Label>
                <Select
                  value={viewMode}
                  onValueChange={(value) => setViewMode(value as "entries" | "summary")}
                >
                  <SelectTrigger id="view-mode" className="w-[180px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="entries">Individual Entries</SelectItem>
                    <SelectItem value="summary">Monthly Summary</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {viewMode === "summary" && (
                <>
                  <div className="space-y-2">
                    <Label htmlFor="year">Year</Label>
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
                    <Label htmlFor="month">Month</Label>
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
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Loading...
                      </>
                    ) : (
                      "Load Ledger"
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
                  <span>Loading balance...</span>
                </div>
              </CardContent>
            </Card>
          ) : balance ? (
            <Card>
              <CardHeader>
                <CardTitle>Trader Balance</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <h3 className="text-xl font-semibold mb-2">{balance.trader.companyName}</h3>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="space-y-1">
                    <p className="text-sm text-muted-foreground">Current Balance</p>
                    <p className={`text-2xl font-bold ${balance.currentBalance >= 0 ? "text-green-600" : "text-red-600"}`}>
                      {formatCurrency(balance.currentBalance)}
                    </p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm text-muted-foreground">Last Ledger Period</p>
                    <p className="text-lg font-semibold">
                      {balance.lastLedgerPeriod || "N/A"}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      Closing Balance: {formatCurrency(balance.lastLedgerClosingBalance)}
                    </p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm text-muted-foreground">Unpaid Invoices</p>
                    <p className="text-lg font-semibold">
                      {balance.unpaidInvoices.length} invoices
                    </p>
                    <p className="text-sm text-muted-foreground">
                      Total: {formatCurrency(balance.totalUnpaid)}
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
                  <CardTitle>Ledger Entries</CardTitle>
                  <CardDescription>
                    All commission transactions (Accrued +, Paid -)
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
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Verifying...
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="mr-2 h-4 w-4" />
                        Verify Balance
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
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Exporting...
                      </>
                    ) : (
                      <>
                        <Download className="mr-2 h-4 w-4" />
                        Export CSV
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
                  <Label htmlFor="startDate">Start Date (Optional)</Label>
                  <Input
                    id="startDate"
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                  />
                </div>
                <div className="flex-1 space-y-2">
                  <Label htmlFor="endDate">End Date (Optional)</Label>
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
                  Clear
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
                      Balance Verification {verificationResult.integrity ? "Passed" : "Failed"}
                    </h4>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                    <div>
                      <p className="text-muted-foreground">Stored Balance</p>
                      <p className="font-semibold">{formatCurrency(verificationResult.storedBalance)}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Calculated Balance</p>
                      <p className="font-semibold">{formatCurrency(verificationResult.calculatedBalance)}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Discrepancy</p>
                      <p className={`font-semibold ${
                        Math.abs(verificationResult.discrepancy) > 0.01 ? "text-red-600" : "text-green-600"
                      }`}>
                        {formatCurrency(verificationResult.discrepancy)}
                      </p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Total Entries</p>
                      <p className="font-semibold">{verificationResult.totalEntries}</p>
                    </div>
                  </div>
                  {verificationResult.discrepancies && verificationResult.discrepancies.length > 0 && (
                    <div className="mt-2">
                      <p className="text-sm font-semibold text-red-900">Found {verificationResult.discrepancies.length} discrepancies:</p>
                      <ul className="list-disc list-inside text-sm text-red-800 mt-1">
                        {verificationResult.discrepancies.slice(0, 5).map((d: any, idx: number) => (
                          <li key={idx}>
                            Entry {d.entryId.slice(0, 8)}: Expected {formatCurrency(d.expectedBalanceAfter)}, 
                            Actual {formatCurrency(d.actualBalanceAfter)} 
                            (Diff: {formatCurrency(d.difference)})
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
                  <span>Loading entries...</span>
                </div>
              ) : ledgerEntries.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  No ledger entries found for this trader.
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="rounded-md border overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Date</TableHead>
                          <TableHead>Type</TableHead>
                          <TableHead>Description</TableHead>
                          <TableHead className="text-right">Amount</TableHead>
                          <TableHead className="text-right">Balance Before</TableHead>
                          <TableHead className="text-right">Balance After</TableHead>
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
                                  <TrendingUp className="h-3 w-3 mr-1" />
                                  ACCRUED
                                </Badge>
                              ) : (
                                <Badge variant="destructive">
                                  <TrendingDown className="h-3 w-3 mr-1" />
                                  PAID
                                </Badge>
                              )}
                            </TableCell>
                            <TableCell>
                              <div className="space-y-1">
                                <p className="text-sm">{entry.description}</p>
                                {entry.commissionRecord && (
                                  <p className="text-xs text-muted-foreground">
                                    SubOrder: {entry.commissionRecord.subOrderId.slice(0, 8)}...
                                    {entry.commissionRecord.subOrder?.orderId && (
                                      <> | Order: {entry.commissionRecord.subOrder.orderId.slice(0, 8)}...</>
                                    )}
                                  </p>
                                )}
                                {entry.invoice && (
                                  <p className="text-xs text-muted-foreground">
                                    Invoice: {entry.invoice.invoiceNumber}
                                  </p>
                                )}
                              </div>
                            </TableCell>
                            <TableCell className={`text-right font-semibold ${entry.entryType === "ACCRUED" ? "text-green-600" : "text-red-600"}`}>
                              {entry.entryType === "ACCRUED" ? "+" : "-"}
                              {formatCurrency(Math.abs(entry.amount))}
                            </TableCell>
                            <TableCell className="text-right text-muted-foreground">
                              {formatCurrency(entry.balanceBefore)}
                            </TableCell>
                            <TableCell className="text-right font-semibold">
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
                        Showing {(entriesPage - 1) * entriesLimit + 1} to{" "}
                        {Math.min(entriesPage * entriesLimit, totalEntries)} of {totalEntries} entries
                      </p>
                      <div className="flex gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => loadLedgerEntries(entriesPage - 1)}
                          disabled={entriesPage === 1 || loadingEntries}
                        >
                          Previous
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => loadLedgerEntries(entriesPage + 1)}
                          disabled={entriesPage >= totalPages || loadingEntries}
                        >
                          Next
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
              Ledger for {selectedTrader.companyName || selectedTrader.user?.name}
            </CardTitle>
            <CardDescription>
              Commission ledger history
            </CardDescription>
          </CardHeader>
          <CardContent>
            {loadingSummary ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
              </div>
            ) : ledgers.length === 0 ? (
              <div className="flex items-center justify-center py-8 text-muted-foreground">
                No ledger entries found
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Period</TableHead>
                      <TableHead>Opening Balance</TableHead>
                      <TableHead className="text-green-600">
                        <div className="flex items-center gap-1">
                          <TrendingUp className="h-4 w-4" />
                          Commission Accrued (+)
                        </div>
                      </TableHead>
                      <TableHead className="text-red-600">
                        <div className="flex items-center gap-1">
                          <TrendingDown className="h-4 w-4" />
                          Commission Paid (-)
                        </div>
                      </TableHead>
                      <TableHead>Closing Balance</TableHead>
                      <TableHead>Details</TableHead>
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
                              <div>{ledger.details.subOrderCount} SubOrders</div>
                              {ledger.details.invoiceNumbers?.length > 0 && (
                                <div>{ledger.details.invoiceNumbers.length} Invoices</div>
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
              Please select a trader to view their ledger entries and balance.
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
