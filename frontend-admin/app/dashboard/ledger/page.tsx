"use client";

import { useState, useEffect, useMemo } from "react";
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
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCurrency } from "@/lib/utils";
import {
  Search,
  RefreshCw,
  BookOpen,
  ArrowUpCircle,
  ArrowDownCircle,
  TrendingUp,
  TrendingDown,
  FileText,
  Download,
  Filter,
  X,
  Calendar,
  CreditCard,
  Wallet,
  Users,
  Package,
  CheckCircle2,
  XCircle,
  Clock,
  DollarSign,
  ArrowUpRight,
  ArrowDownRight,
  Sparkles,
} from "lucide-react";
import { toast } from "react-hot-toast";

interface LedgerEntry {
  id: string;
  entryType: string;
  description: string;
  amount: number;
  currency: string;
  direction: string;
  balanceBefore: number;
  balanceAfter: number;
  createdAt: string;
  financialTransferId?: string;
  financialTransfer?: {
    id: string;
    direction: string;
    status: string;
  };
  user?: {
    id: string;
    name: string;
    email: string;
  };
  order?: {
    id: string;
    orderNumber: string;
    total: number;
  };
  payment?: {
    id: string;
    status: string;
    amount: number;
  };
}

interface LedgerSummary {
  totalCredits: number;
  totalDebits: number;
  netBalance: number;
  totalEntries: number;
}

const ENTRY_TYPE_CONFIG: Record<
  string,
  { label: string; icon: any; color: string; bgColor: string }
> = {
  PAYMENT_RECEIVED: {
    label: "Payment Received",
    icon: CheckCircle2,
    color: "text-green-700",
    bgColor: "bg-green-100 dark:bg-green-900/30",
  },
  DEPOSIT_PAID: {
    label: "Deposit Paid",
    icon: Wallet,
    color: "text-blue-700",
    bgColor: "bg-blue-100 dark:bg-blue-900/30",
  },
  COMMISSION_RECEIVED: {
    label: "Commission Received",
    icon: TrendingUp,
    color: "text-emerald-700",
    bgColor: "bg-emerald-100 dark:bg-emerald-900/30",
  },
  TRADER_PAYOUT: {
    label: "Trader Payout",
    icon: ArrowUpRight,
    color: "text-purple-700",
    bgColor: "bg-purple-100 dark:bg-purple-900/30",
  },
  COMMISSION_PAID: {
    label: "Commission Paid",
    icon: TrendingDown,
    color: "text-amber-700",
    bgColor: "bg-amber-100 dark:bg-amber-900/30",
  },
  PAYIN: {
    label: "Pay-in (Trader → Platform)",
    icon: ArrowDownCircle,
    color: "text-sky-700",
    bgColor: "bg-sky-100 dark:bg-sky-900/30",
  },
  PAYOUT: {
    label: "Payout (Platform → Trader)",
    icon: ArrowUpCircle,
    color: "text-purple-700",
    bgColor: "bg-purple-100 dark:bg-purple-900/30",
  },
  REFUND: {
    label: "Refund",
    icon: ArrowDownRight,
    color: "text-red-700",
    bgColor: "bg-red-100 dark:bg-red-900/30",
  },
};

export default function LedgerPage() {
  const [entries, setEntries] = useState<LedgerEntry[]>([]);
  const [summary, setSummary] = useState<LedgerSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [entryTypeFilter, setEntryTypeFilter] = useState("all");
  const [directionFilter, setDirectionFilter] = useState("all");
  const [timeRange, setTimeRange] = useState("30");

  const loadLedgerEntries = async () => {
    setLoading(true);
    try {
      const params: any = { limit: 200 };
      if (entryTypeFilter !== "all") {
        params.entryType = entryTypeFilter;
      }

      // Calculate date range
      if (timeRange !== "all") {
        const days = parseInt(timeRange);
        const startDate = new Date();
        startDate.setDate(startDate.getDate() - days);
        params.startDate = startDate.toISOString().split("T")[0];
      }

      const data = await apiClient.getLedgerEntries(params);
      setEntries(data.entries || []);
      setSummary(data.summary || null);
    } catch (error) {
      console.error("Error loading ledger entries:", error);
      toast.error("Failed to load ledger entries");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLedgerEntries();
  }, [entryTypeFilter, timeRange]);

  const filteredEntries = useMemo(() => {
    // Group entries by financialTransferId to identify duplicates
    const transferGroups = new Map<string, LedgerEntry[]>();
    entries.forEach((entry) => {
      if (entry.financialTransferId) {
        if (!transferGroups.has(entry.financialTransferId)) {
          transferGroups.set(entry.financialTransferId, []);
        }
        transferGroups.get(entry.financialTransferId)!.push(entry);
      }
    });

    // Filter entries: For PAYIN transfers, show only the platform entry (IN direction)
    // For other entries, show all
    return entries.filter((entry) => {
      // If this entry is part of a PAYIN transfer group
      if (entry.financialTransferId && entry.financialTransfer?.direction === "PAYIN") {
        const group = transferGroups.get(entry.financialTransferId);
        if (group && group.length === 2) {
          // This is a two-entry transfer, only show the platform entry (IN direction)
          if (entry.direction !== "IN") {
            return false; // Hide trader entry (OUT)
          }
        }
      }

      if (searchQuery) {
        const searchLower = searchQuery.toLowerCase();
        return (
          entry.description.toLowerCase().includes(searchLower) ||
          entry.entryType.toLowerCase().includes(searchLower) ||
          entry.user?.name.toLowerCase().includes(searchLower) ||
          entry.user?.email.toLowerCase().includes(searchLower) ||
          entry.order?.orderNumber.toLowerCase().includes(searchLower)
        );
      }
      if (directionFilter !== "all") {
        if (directionFilter !== entry.direction) {
          return false;
        }
      }
      return true;
    });
  }, [entries, searchQuery, directionFilter]);

  const getEntryTypeConfig = (entryType: string) => {
    return (
      ENTRY_TYPE_CONFIG[entryType] || {
        label: entryType.replace(/_/g, " ").toLowerCase().replace(/\b\w/g, (l) => l.toUpperCase()),
        icon: FileText,
        color: "text-gray-700",
        bgColor: "bg-gray-100 dark:bg-gray-900/30",
      }
    );
  };

  const exportToCSV = () => {
    const headers = [
      "Date",
      "Time",
      "Type",
      "Description",
      "Direction",
      "Amount",
      "Balance Before",
      "Balance After",
      "User",
      "Order",
    ];

    const rows = filteredEntries.map((entry: LedgerEntry) => {
      const date = new Date(entry.createdAt);
      const config = getEntryTypeConfig(entry.entryType);
      return [
        date.toLocaleDateString(),
        date.toLocaleTimeString(),
        config.label,
        entry.description,
        entry.direction,
        entry.amount.toString(),
        entry.balanceBefore.toString(),
        entry.balanceAfter.toString(),
        entry.user?.name || "",
        entry.order?.orderNumber || "",
      ];
    });

    const csvContent = [headers, ...rows]
      .map((row: string[]) => row.map((cell: string) => `"${cell}"`).join(","))
      .join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", `ledger-export-${new Date().toISOString().split("T")[0]}.csv`);
    link.style.visibility = "hidden";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    toast.success("Ledger exported successfully");
  };

  const hasActiveFilters =
    searchQuery || entryTypeFilter !== "all" || directionFilter !== "all" || timeRange !== "30";

  const clearFilters = () => {
    setSearchQuery("");
    setEntryTypeFilter("all");
    setDirectionFilter("all");
    setTimeRange("30");
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div>
          <Skeleton className="h-10 w-64 mb-2" />
          <Skeleton className="h-6 w-96" />
        </div>
        <div className="grid gap-4 md:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <Card key={i} className="border-2">
              <CardHeader className="pb-2">
                <Skeleton className="h-4 w-32" />
              </CardHeader>
              <CardContent>
                <Skeleton className="h-8 w-24" />
              </CardContent>
            </Card>
          ))}
        </div>
        <Card>
          <CardContent className="p-6">
            <Skeleton className="h-64 w-full" />
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl md:text-4xl font-bold tracking-tight bg-gradient-to-r from-foreground to-foreground/70 bg-clip-text text-transparent flex items-center gap-3">
            <div className="p-2 rounded-lg bg-primary/10">
              <BookOpen className="h-8 w-8 text-primary" />
            </div>
            Financial Ledger
          </h1>
          <p className="text-muted-foreground text-base md:text-lg mt-2">
            Complete audit trail and financial transaction tracking
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            onClick={exportToCSV}
            variant="outline"
            size="sm"
            className="gap-2"
            disabled={filteredEntries.length === 0}
          >
            <Download className="h-4 w-4" />
            Export CSV
          </Button>
          <Button onClick={loadLedgerEntries} variant="outline" size="sm" className="gap-2">
            <RefreshCw className="h-4 w-4" />
            Refresh
          </Button>
        </div>
      </div>

      {/* Summary Cards */}
      {summary && (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <Card className="border-2 hover:border-green-500/50 transition-all duration-300 shadow-md hover:shadow-xl hover:scale-[1.02] bg-gradient-to-br from-green-50/50 to-white dark:from-green-950/10 dark:to-background">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Total Credits
              </CardTitle>
              <div className="p-2 rounded-lg bg-green-500/10">
                <ArrowUpCircle className="h-5 w-5 text-green-600" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-green-600">
                {formatCurrency(summary.totalCredits)}
              </div>
              <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
                <TrendingUp className="h-3 w-3" />
                Money in
              </p>
            </CardContent>
          </Card>

          <Card className="border-2 hover:border-red-500/50 transition-all duration-300 shadow-md hover:shadow-xl hover:scale-[1.02] bg-gradient-to-br from-red-50/50 to-white dark:from-red-950/10 dark:to-background">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Total Debits
              </CardTitle>
              <div className="p-2 rounded-lg bg-red-500/10">
                <ArrowDownCircle className="h-5 w-5 text-red-600" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-red-600">
                {formatCurrency(summary.totalDebits)}
              </div>
              <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
                <TrendingDown className="h-3 w-3" />
                Money out
              </p>
            </CardContent>
          </Card>

          <Card
            className={`border-2 transition-all duration-300 shadow-md hover:shadow-xl hover:scale-[1.02] bg-gradient-to-br ${
              summary.netBalance >= 0
                ? "hover:border-green-500/50 from-green-50/50 to-white dark:from-green-950/10 dark:to-background"
                : "hover:border-red-500/50 from-red-50/50 to-white dark:from-red-950/10 dark:to-background"
            }`}
          >
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Net Balance
              </CardTitle>
              <div
                className={`p-2 rounded-lg ${
                  summary.netBalance >= 0 ? "bg-green-500/10" : "bg-red-500/10"
                }`}
              >
                <DollarSign
                  className={`h-5 w-5 ${
                    summary.netBalance >= 0 ? "text-green-600" : "text-red-600"
                  }`}
                />
              </div>
            </CardHeader>
            <CardContent>
              <div
                className={`text-3xl font-bold ${
                  summary.netBalance >= 0 ? "text-green-600" : "text-red-600"
                }`}
              >
                {formatCurrency(summary.netBalance)}
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                Platform balance = Payments + Deposits + Commissions - Trader Payouts
              </p>
            </CardContent>
          </Card>

          <Card className="border-2 hover:border-primary/50 transition-all duration-300 shadow-md hover:shadow-xl hover:scale-[1.02] bg-gradient-to-br from-primary/5 to-white dark:from-primary/10 dark:to-background">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Total Entries
              </CardTitle>
              <div className="p-2 rounded-lg bg-primary/10">
                <FileText className="h-5 w-5 text-primary" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-primary">
                {summary.totalEntries.toLocaleString()}
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                {filteredEntries.length} shown
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Filters */}
      <Card className="border-2 shadow-lg">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Filter className="h-5 w-5 text-muted-foreground" />
              <CardTitle>Filters & Search</CardTitle>
            </div>
            {hasActiveFilters && (
              <Button variant="ghost" size="sm" onClick={clearFilters} className="gap-2">
                <X className="h-4 w-4" />
                Clear All
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search transactions..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10"
              />
            </div>

            <Select value={entryTypeFilter} onValueChange={setEntryTypeFilter}>
              <SelectTrigger>
                <SelectValue placeholder="Entry Type" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Types</SelectItem>
                <SelectItem value="PAYMENT_RECEIVED">Payment Received</SelectItem>
                <SelectItem value="DEPOSIT_PAID">Deposit Paid</SelectItem>
                <SelectItem value="COMMISSION_RECEIVED">Commission Received</SelectItem>
                <SelectItem value="COMMISSION_PAID">Commission Paid</SelectItem>
                <SelectItem value="TRADER_PAYOUT">Trader Payout</SelectItem>
                <SelectItem value="PAYIN">Pay-in (Trader → Platform)</SelectItem>
                <SelectItem value="PAYOUT">Payout (Platform → Trader)</SelectItem>
                <SelectItem value="REFUND">Refund</SelectItem>
              </SelectContent>
            </Select>

            <Select value={directionFilter} onValueChange={setDirectionFilter}>
              <SelectTrigger>
                <SelectValue placeholder="Direction" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Directions</SelectItem>
                <SelectItem value="IN">Credit (IN)</SelectItem>
                <SelectItem value="OUT">Debit (OUT)</SelectItem>
              </SelectContent>
            </Select>

            <Select value={timeRange} onValueChange={setTimeRange}>
              <SelectTrigger>
                <Calendar className="mr-2 h-4 w-4" />
                <SelectValue placeholder="Time Range" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="7">Last 7 days</SelectItem>
                <SelectItem value="14">Last 14 days</SelectItem>
                <SelectItem value="30">Last 30 days</SelectItem>
                <SelectItem value="60">Last 60 days</SelectItem>
                <SelectItem value="90">Last 90 days</SelectItem>
                <SelectItem value="all">All Time</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Ledger Entries Table */}
      <Card className="border-2 shadow-lg">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-primary" />
                Transaction History
              </CardTitle>
              <CardDescription className="mt-1">
                Showing <span className="font-semibold">{filteredEntries.length}</span> of{" "}
                <span className="font-semibold">{entries.length}</span> entries
                {hasActiveFilters && (
                  <span className="ml-2 text-xs px-2 py-1 bg-primary/10 text-primary rounded-full">
                    filtered
                  </span>
                )}
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50">
                  <TableHead className="min-w-[140px]">Date & Time</TableHead>
                  <TableHead className="min-w-[140px]">Type</TableHead>
                  <TableHead className="min-w-[240px]">Description</TableHead>
                  <TableHead className="min-w-[100px] text-center">Direction</TableHead>
                  <TableHead className="text-right min-w-[130px]">Amount</TableHead>
                  <TableHead className="text-right min-w-[130px]">Balance Before</TableHead>
                  <TableHead className="text-right min-w-[130px]">Balance After</TableHead>
                  <TableHead className="min-w-[160px]">User</TableHead>
                  <TableHead className="min-w-[140px]">Order</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredEntries.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={9} className="text-center py-16">
                      <div className="flex flex-col items-center gap-4">
                        <div className="p-4 rounded-full bg-muted">
                          <BookOpen className="h-12 w-12 text-muted-foreground/50" />
                        </div>
                        <div>
                          <p className="font-semibold text-lg">No ledger entries found</p>
                          {hasActiveFilters ? (
                            <p className="text-sm text-muted-foreground mt-1">
                              Try adjusting your filters or search terms
                            </p>
                          ) : (
                            <p className="text-sm text-muted-foreground mt-1">
                              No transactions recorded yet
                            </p>
                          )}
                        </div>
                        {hasActiveFilters && (
                          <Button variant="outline" size="sm" onClick={clearFilters}>
                            Clear Filters
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredEntries.map((entry, index) => {
                    const config = getEntryTypeConfig(entry.entryType);
                    const Icon = config.icon;
                    const date = new Date(entry.createdAt);
                    const isEven = index % 2 === 0;

                    return (
                      <TableRow
                        key={entry.id}
                        className={`hover:bg-muted/70 transition-colors ${
                          isEven ? "bg-background" : "bg-muted/20"
                        }`}
                      >
                        <TableCell className="font-mono text-xs">
                          <div className="font-medium">
                            {date.toLocaleDateString("en-GB", {
                              day: "2-digit",
                              month: "short",
                              year: "numeric",
                            })}
                          </div>
                          <div className="text-muted-foreground">
                            {date.toLocaleTimeString("en-GB", {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge
                            className={`${config.bgColor} ${config.color} border-0 font-medium px-3 py-1 flex items-center gap-1.5 w-fit`}
                          >
                            <Icon className="h-3.5 w-3.5" />
                            {config.label}
                          </Badge>
                        </TableCell>
                        <TableCell className="max-w-xs">
                          <div
                            className="truncate font-medium"
                            title={entry.description}
                          >
                            {entry.description}
                          </div>
                        </TableCell>
                        <TableCell className="text-center">
                          {entry.direction === "IN" ? (
                            <Badge className="bg-green-600 hover:bg-green-700 text-white border-0">
                              <ArrowUpCircle className="h-3 w-3 mr-1" />
                              Credit
                            </Badge>
                          ) : (
                            <Badge className="bg-red-600 hover:bg-red-700 text-white border-0">
                              <ArrowDownCircle className="h-3 w-3 mr-1" />
                              Debit
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell
                          className={`text-right font-bold text-lg ${
                            entry.direction === "IN"
                              ? "text-green-600 dark:text-green-500"
                              : "text-red-600 dark:text-red-500"
                          }`}
                        >
                          <div className="flex items-center justify-end gap-1">
                            {entry.direction === "IN" ? (
                              <ArrowUpCircle className="h-4 w-4" />
                            ) : (
                              <ArrowDownCircle className="h-4 w-4" />
                            )}
                            <span>
                              {entry.direction === "IN" ? "+" : "-"}
                              {formatCurrency(entry.amount)}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell className="text-right text-muted-foreground font-mono text-sm">
                          {formatCurrency(entry.balanceBefore)}
                        </TableCell>
                        <TableCell className="text-right font-bold text-primary font-mono">
                          {formatCurrency(entry.balanceAfter)}
                        </TableCell>
                        <TableCell>
                          {entry.user ? (
                            <div className="flex items-center gap-2">
                              <div className="p-1.5 rounded-full bg-primary/10">
                                <Users className="h-3 w-3 text-primary" />
                              </div>
                              <div className="min-w-0">
                                <div className="font-medium text-sm truncate">
                                  {entry.user.name}
                                </div>
                                <div className="text-muted-foreground text-xs truncate">
                                  {entry.user.email}
                                </div>
                              </div>
                            </div>
                          ) : (
                            <span className="text-muted-foreground text-sm">-</span>
                          )}
                        </TableCell>
                        <TableCell>
                          {entry.order ? (
                            <div className="flex items-center gap-2">
                              <div className="p-1.5 rounded-full bg-blue-500/10">
                                <Package className="h-3 w-3 text-blue-600" />
                              </div>
                              <div className="min-w-0">
                                <div className="font-medium font-mono text-sm">
                                  {entry.order.orderNumber}
                                </div>
                                <div className="text-muted-foreground text-xs">
                                  {formatCurrency(entry.order.total)}
                                </div>
                              </div>
                            </div>
                          ) : (
                            <span className="text-muted-foreground text-sm">-</span>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}