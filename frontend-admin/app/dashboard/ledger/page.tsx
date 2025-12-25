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
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatCurrency } from "@/lib/utils";
import { Search, RefreshCw, BookOpen } from "lucide-react";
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

export default function LedgerPage() {
  const [entries, setEntries] = useState<LedgerEntry[]>([]);
  const [summary, setSummary] = useState<LedgerSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [entryTypeFilter, setEntryTypeFilter] = useState("all");
  const [directionFilter, setDirectionFilter] = useState("all");

  const loadLedgerEntries = async () => {
    setLoading(true);
    try {
      const params: any = { limit: 100 };
      if (entryTypeFilter !== "all") {
        params.entryType = entryTypeFilter;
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
  }, [entryTypeFilter]);

  const filteredEntries = entries.filter((entry) => {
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

  const getEntryTypeBadge = (entryType: string) => {
    const colors: Record<string, string> = {
      PAYMENT_RECEIVED: "bg-green-500",
      DEPOSIT_PAID: "bg-blue-500",
      COMMISSION_DEDUCTED: "bg-orange-500",
      REFUND: "bg-red-500",
    };
    return colors[entryType] || "bg-gray-500";
  };

  const getDirectionBadge = (direction: string) => {
    if (direction === "IN") {
      return <Badge className="bg-green-500">Credit</Badge>;
    }
    return <Badge className="bg-red-500">Debit</Badge>;
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <RefreshCw className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl md:text-4xl font-bold tracking-tight bg-gradient-to-r from-foreground to-foreground/70 bg-clip-text text-transparent flex items-center gap-2">
          <BookOpen className="h-8 w-8" />
          Ledger
        </h1>
        <p className="text-muted-foreground text-base md:text-lg mt-2">
          Financial transaction audit trail and balance tracking
        </p>
      </div>

      {/* Summary Cards */}
      {summary && (
        <div className="grid gap-4 md:grid-cols-4">
          <Card className="border-2">
            <CardHeader className="pb-2">
              <CardDescription>Total Credits</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-green-600">
                {formatCurrency(summary.totalCredits)}
              </div>
            </CardContent>
          </Card>

          <Card className="border-2">
            <CardHeader className="pb-2">
              <CardDescription>Total Debits</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-red-600">
                {formatCurrency(summary.totalDebits)}
              </div>
            </CardContent>
          </Card>

          <Card className="border-2">
            <CardHeader className="pb-2">
              <CardDescription>Net Balance</CardDescription>
            </CardHeader>
            <CardContent>
              <div
                className={`text-2xl font-bold ${
                  summary.netBalance >= 0 ? "text-green-600" : "text-red-600"
                }`}
              >
                {formatCurrency(summary.netBalance)}
              </div>
            </CardContent>
          </Card>

          <Card className="border-2">
            <CardHeader className="pb-2">
              <CardDescription>Total Entries</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {summary.totalEntries.toLocaleString()}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Filters */}
      <Card className="border-2 shadow-lg">
        <CardHeader>
          <CardTitle>Filters</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 md:grid-cols-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search by description, user, order..."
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
                <SelectItem value="COMMISSION_DEDUCTED">Commission Deducted</SelectItem>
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
          </div>
        </CardContent>
      </Card>

      {/* Ledger Entries Table */}
      <Card className="border-2 shadow-lg">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Ledger Entries</CardTitle>
              <CardDescription>
                Showing {filteredEntries.length} of {entries.length} entries
              </CardDescription>
            </div>
            <Button onClick={loadLedgerEntries} variant="outline" size="sm">
              <RefreshCw className="h-4 w-4 mr-2" />
              Refresh
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead>Direction</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Balance Before</TableHead>
                  <TableHead>Balance After</TableHead>
                  <TableHead>User</TableHead>
                  <TableHead>Order</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredEntries.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={9} className="text-center py-8 text-muted-foreground">
                      No ledger entries found
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredEntries.map((entry) => (
                    <TableRow key={entry.id}>
                      <TableCell>
                        {new Date(entry.createdAt).toLocaleString()}
                      </TableCell>
                      <TableCell>
                        <Badge className={getEntryTypeBadge(entry.entryType)}>
                          {entry.entryType.replace(/_/g, " ")}
                        </Badge>
                      </TableCell>
                      <TableCell className="max-w-xs truncate">
                        {entry.description}
                      </TableCell>
                      <TableCell>{getDirectionBadge(entry.direction)}</TableCell>
                      <TableCell
                        className={
                          entry.direction === "IN"
                            ? "text-green-600 font-semibold"
                            : "text-red-600 font-semibold"
                        }
                      >
                        {entry.direction === "IN" ? "+" : "-"}
                        {formatCurrency(entry.amount)}
                      </TableCell>
                      <TableCell>{formatCurrency(entry.balanceBefore)}</TableCell>
                      <TableCell className="font-semibold">
                        {formatCurrency(entry.balanceAfter)}
                      </TableCell>
                      <TableCell>
                        {entry.user ? (
                          <div className="text-sm">
                            <div className="font-medium">{entry.user.name}</div>
                            <div className="text-muted-foreground text-xs">
                              {entry.user.email}
                            </div>
                          </div>
                        ) : (
                          <span className="text-muted-foreground">-</span>
                        )}
                      </TableCell>
                      <TableCell>
                        {entry.order ? (
                          <div className="text-sm">
                            <div className="font-medium">{entry.order.orderNumber}</div>
                            <div className="text-muted-foreground text-xs">
                              {formatCurrency(entry.order.total)}
                            </div>
                          </div>
                        ) : (
                          <span className="text-muted-foreground">-</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

