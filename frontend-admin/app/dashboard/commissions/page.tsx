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
import { Label } from "@/components/ui/label";
import { formatCurrency } from "@/lib/utils";
import { Loader2, Search, Filter, TrendingUp, FileText, RefreshCw } from "lucide-react";
import { toast } from "react-hot-toast";
import { TraderProfile } from "@/lib/types";
import Link from "next/link";

interface CommissionRecord {
  id: string;
  subOrderId: string;
  traderId: string;
  orderId?: string;
  supplierPrice: number; // Price supplier sells to platform
  sellingPrice: number; // Price sold to customer
  margin: number; // Platform commission/margin
  status: "ACCRUED" | "INVOICED" | "PAID" | "WAIVED";
  invoiceId?: string;
  accruedAt: string;
  invoicedAt?: string | null;
  paidAt?: string | null;
  subOrder?: {
    id: string;
    orderId: string;
    total: number;
    deliveredAt?: string | null;
  };
  trader?: {
    id: string;
    companyName: string | null;
    companySlug?: string | null;
  };
  invoice?: {
    id: string;
    invoiceNumber: string;
    status?: string;
  };
}

export default function CommissionsPage() {
  const [loading, setLoading] = useState(true);
  const [records, setRecords] = useState<CommissionRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [limit] = useState(50);
  
  // Filters
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [traderIdFilter, setTraderIdFilter] = useState<string>("all");
  const [traders, setTraders] = useState<TraderProfile[]>([]);

  useEffect(() => {
    loadTraders();
    loadCommissionRecords();
  }, [page, statusFilter, traderIdFilter]);

  const loadTraders = async () => {
    try {
      const data = await apiClient.getTraders();
      setTraders(data || []);
    } catch (error) {
      console.error("Error loading traders:", error);
    }
  };

  const loadCommissionRecords = async () => {
    setLoading(true);
    try {
      const params: any = {
        page,
        limit,
      };

      if (statusFilter !== "all") {
        params.status = statusFilter;
      }

      if (traderIdFilter !== "all") {
        params.traderId = traderIdFilter;
      }

      const data = await apiClient.getCommissionRecords(params);
      
      if (data.records) {
        setRecords(data.records);
        setTotal(data.total || 0);
      } else {
        setRecords(Array.isArray(data) ? data : []);
        setTotal(Array.isArray(data) ? data.length : 0);
      }
    } catch (error: any) {
      console.error("Error loading commission records:", error);
      toast.error(error?.response?.data?.message || "Failed to load commission records");
    } finally {
      setLoading(false);
    }
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const getStatusBadge = (status: string) => {
    const variants: Record<string, any> = {
      ACCRUED: { variant: "default", className: "bg-blue-500", label: "ACCRUED" },
      INVOICED: { variant: "default", className: "bg-yellow-500", label: "INVOICED" },
      PAID: { variant: "default", className: "bg-green-500", label: "PAID" },
      WAIVED: { variant: "destructive", className: "", label: "WAIVED" },
    };

    const config = variants[status] || variants.ACCRUED;
    return (
      <Badge variant={config.variant} className={config.className}>
        {config.label}
      </Badge>
    );
  };

  const filteredRecords = records.filter((record) => {
    if (search) {
      const searchLower = search.toLowerCase();
      return (
        record.subOrderId.toLowerCase().includes(searchLower) ||
        record.orderId?.toLowerCase().includes(searchLower) ||
        record.trader?.companyName?.toLowerCase().includes(searchLower) ||
        record.invoice?.invoiceNumber?.toLowerCase().includes(searchLower)
      );
    }
    return true;
  });

  const totalPages = Math.ceil(total / limit);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold sm:text-3xl">Commission Records</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            View and manage all commission records
          </p>
        </div>
        <div className="flex gap-2">
          <Button 
            variant="outline" 
            className="gap-2"
            onClick={loadCommissionRecords}
            disabled={loading}
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
            Refresh
          </Button>
          <Link href="/dashboard/commissions/ledger">
            <Button variant="outline" className="gap-2">
              <TrendingUp className="h-4 w-4" />
              View Ledger
            </Button>
          </Link>
        </div>
      </div>

      {/* Filters */}
      <Card>
        <CardHeader>
          <CardTitle>Filters</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col gap-4 md:flex-row md:items-end">
            <div className="flex-1 space-y-2">
              <Label htmlFor="search">Search</Label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="search"
                  placeholder="Search by SubOrder, Order, Trader, or Invoice..."
                  value={search}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSearch(e.target.value)}
                  className="pl-9"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="status">Status</Label>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger id="status" className="w-[180px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="ACCRUED">Accrued</SelectItem>
                  <SelectItem value="INVOICED">Invoiced</SelectItem>
                  <SelectItem value="PAID">Paid</SelectItem>
                  <SelectItem value="WAIVED">Waived</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="trader">Trader</Label>
              <Select value={traderIdFilter} onValueChange={setTraderIdFilter}>
                <SelectTrigger id="trader" className="w-[200px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Traders</SelectItem>
                  {traders.map((trader: TraderProfile) => (
                    <SelectItem key={trader.id} value={trader.id}>
                      {trader.companyName || trader.user?.name || trader.id}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Commission Records Table */}
      <Card>
        <CardHeader>
          <CardTitle>Commission Records</CardTitle>
          <CardDescription>
            Showing {filteredRecords.length} of {total} records
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center py-8 gap-2">
              <Loader2 className="h-6 w-6 animate-spin" />
              <span>Loading records...</span>
            </div>
          ) : filteredRecords.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              No commission records found.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="rounded-md border overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead>Trader</TableHead>
                      <TableHead>SubOrder</TableHead>
                      <TableHead>Selling Price</TableHead>
                      <TableHead>Rate</TableHead>
                      <TableHead>Commission</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Invoice</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredRecords.map((record) => (
                      <TableRow key={record.id}>
                        <TableCell className="font-medium">
                          {formatDate(record.accruedAt)}
                        </TableCell>
                        <TableCell>
                          <div className="space-y-1">
                            <p className="font-medium">
                              {record.trader?.companyName || "N/A"}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {record.traderId.slice(0, 8)}...
                            </p>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="space-y-1">
                            <p className="font-medium">
                              {record.subOrderId.slice(0, 8)}...
                            </p>
                            {record.orderId && (
                              <p className="text-xs text-muted-foreground">
                                Order: {record.orderId.slice(0, 8)}...
                              </p>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          {formatCurrency(record.sellingPrice)}
                        </TableCell>
                        <TableCell>
                          {record.sellingPrice > 0 
                            ? ((record.margin / record.sellingPrice) * 100).toFixed(2)
                            : "0.00"}%
                        </TableCell>
                        <TableCell className="font-semibold">
                          {formatCurrency(record.margin)}
                        </TableCell>
                        <TableCell>
                          {getStatusBadge(record.status)}
                        </TableCell>
                        <TableCell>
                          {record.invoice ? (
                            <Link
                              href={`/dashboard/invoices?invoiceId=${record.invoice.id}`}
                              className="text-primary hover:underline text-sm"
                            >
                              {record.invoice.invoiceNumber}
                            </Link>
                          ) : (
                            <span className="text-muted-foreground text-sm">-</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="flex gap-2">
                            {record.orderId && (
                              <Link href={`/dashboard/orders/${record.orderId}`}>
                                <Button variant="ghost" size="sm">
                                  View Order
                                </Button>
                              </Link>
                            )}
                          </div>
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
                    Showing {(page - 1) * limit + 1} to{" "}
                    {Math.min(page * limit, total)} of {total} records
                  </p>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPage(page - 1)}
                      disabled={page === 1 || loading}
                    >
                      Previous
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPage(page + 1)}
                      disabled={page >= totalPages || loading}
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
    </div>
  );
}
