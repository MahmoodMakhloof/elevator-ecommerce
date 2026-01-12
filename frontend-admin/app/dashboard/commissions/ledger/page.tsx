"use client";

import { useState, useEffect } from "react";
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
import { formatCurrency } from "@/lib/utils";
import { Loader2, Calendar, TrendingUp, TrendingDown, DollarSign } from "lucide-react";
import { toast } from "react-hot-toast";
import { TraderProfile } from "@/lib/types";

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

export default function TraderLedgerPage() {
  const [traders, setTraders] = useState<TraderProfile[]>([]);
  const [selectedTraderId, setSelectedTraderId] = useState<string>("");
  const [ledgers, setLedgers] = useState<TraderLedger[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingTraders, setLoadingTraders] = useState(true);
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth());

  useEffect(() => {
    loadTraders();
  }, []);

  useEffect(() => {
    if (selectedTraderId) {
      loadLedgerHistory();
    } else {
      setLedgers([]);
    }
  }, [selectedTraderId]);

  const loadTraders = async () => {
    setLoadingTraders(true);
    try {
      const data = await apiClient.getTraders();
      setTraders(data || []);
    } catch (error) {
      console.error("Error loading traders:", error);
      toast.error("Failed to load traders");
    } finally {
      setLoadingTraders(false);
    }
  };

  const loadLedgerHistory = async () => {
    if (!selectedTraderId) return;

    setLoading(true);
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
      setLoading(false);
    }
  };

  const selectedTrader = traders.find((t) => t.id === selectedTraderId);

  const months = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
  ];

  const years = Array.from({ length: 5 }, (_, i) => new Date().getFullYear() - i);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold sm:text-3xl">Trader Commission Ledger</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          View commission ledger for traders
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Filters</CardTitle>
          <CardDescription>Select trader and period</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col gap-4 md:flex-row md:items-end">
            <div className="flex-1 space-y-2">
              <label className="text-sm font-medium">Trader</label>
              <Select
                value={selectedTraderId}
                onValueChange={setSelectedTraderId}
                disabled={loadingTraders}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select trader" />
                </SelectTrigger>
                <SelectContent>
                  {traders.map((trader) => (
                    <SelectItem key={trader.id} value={trader.id}>
                      {trader.companyName || trader.user?.name || trader.id}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Year</label>
              <Select
                value={selectedYear.toString()}
                onValueChange={(value) => setSelectedYear(parseInt(value))}
              >
                <SelectTrigger className="w-[150px]">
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
              <label className="text-sm font-medium">Month</label>
              <Select
                value={selectedMonth.toString()}
                onValueChange={(value) => setSelectedMonth(parseInt(value))}
              >
                <SelectTrigger className="w-[150px]">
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
            <Button onClick={loadLedgerHistory} disabled={!selectedTraderId || loading}>
              {loading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Loading...
                </>
              ) : (
                "Load Ledger"
              )}
            </Button>
          </div>
        </CardContent>
      </Card>

      {selectedTrader && (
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
            {loading ? (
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
                    {ledgers.map((ledger) => (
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
    </div>
  );
}
