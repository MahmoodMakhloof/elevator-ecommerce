"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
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
import { Search, RefreshCw, Plus, Eye, CheckCircle, XCircle, Clock } from "lucide-react";
import { toast } from "react-hot-toast";
import Link from "next/link";

interface FinancialTransfer {
  id: string;
  direction: "PAYOUT" | "PAYIN";
  amount: number;
  currency: string;
  method: string;
  status: "PENDING_CONFIRMATION" | "CONFIRMED" | "REJECTED";
  initiatedBy: "ADMIN" | "TRADER";
  referenceNote?: string;
  attachmentUrl?: string;
  fromUser: {
    id: string;
    name: string;
    email: string;
  };
  toUser: {
    id: string;
    name: string;
    email: string;
  };
  trader?: {
    id: string;
    companyName: string;
  };
  confirmedAt?: string;
  rejectedAt?: string;
  createdAt: string;
}

export default function FinancialTransfersPage() {
  const router = useRouter();
  const [transfers, setTransfers] = useState<FinancialTransfer[]>([]);
  const [filteredTransfers, setFilteredTransfers] = useState<FinancialTransfer[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [directionFilter, setDirectionFilter] = useState("all");

  const loadTransfers = async () => {
    setLoading(true);
    try {
      const data = await apiClient.getPendingTransfers();
      setTransfers(data);
      setFilteredTransfers(data);
    } catch (error) {
      const err = error as { response?: { data?: { message?: string } } };
      toast.error(err?.response?.data?.message || "Failed to load transfers");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTransfers();
  }, []);

  useEffect(() => {
    let filtered = transfers;

    if (statusFilter !== "all") {
      filtered = filtered.filter((t) => t.status === statusFilter);
    }

    if (directionFilter !== "all") {
      filtered = filtered.filter((t) => t.direction === directionFilter);
    }

    if (searchQuery) {
      filtered = filtered.filter(
        (t) =>
          t.fromUser.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
          t.fromUser.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
          t.toUser.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
          t.toUser.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
          t.referenceNote?.toLowerCase().includes(searchQuery.toLowerCase())
      );
    }

    setFilteredTransfers(filtered);
  }, [searchQuery, statusFilter, directionFilter, transfers]);

  const getStatusBadge = (status: string) => {
    const config: Record<
      string,
      { label: string; variant: "default" | "secondary" | "destructive" | "outline"; icon: any }
    > = {
      PENDING_CONFIRMATION: {
        label: "Pending",
        variant: "secondary",
        icon: Clock,
      },
      CONFIRMED: {
        label: "Confirmed",
        variant: "default",
        icon: CheckCircle,
      },
      REJECTED: {
        label: "Rejected",
        variant: "destructive",
        icon: XCircle,
      },
    };

    const statusConfig = config[status] || config.PENDING_CONFIRMATION;
    const Icon = statusConfig.icon;

    return (
      <Badge variant={statusConfig.variant} className="flex items-center gap-1 w-fit">
        <Icon className="h-3 w-3" />
        {statusConfig.label}
      </Badge>
    );
  };

  const getDirectionBadge = (direction: string) => {
    if (direction === "PAYOUT") {
      return <Badge className="bg-blue-500">Platform → Trader</Badge>;
    }
    return <Badge className="bg-green-500">Trader → Platform</Badge>;
  };

  const getMethodBadge = (method: string) => {
    const methods: Record<string, string> = {
      BANK_TRANSFER: "Bank Transfer",
      CASH: "Cash",
      MOBILE_WALLET: "Mobile Wallet",
      OTHER: "Other",
    };
    return <Badge variant="outline">{methods[method] || method}</Badge>;
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold sm:text-3xl">Financial Transfers</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage two-way financial transfers between platform and traders
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="icon"
            onClick={loadTransfers}
            disabled={loading}
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </Button>
          <Button onClick={() => router.push("/dashboard/financial-transfers/new")}>
            <Plus className="h-4 w-4 mr-2" />
            New Transfer
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Transfer Filters</CardTitle>
          <CardDescription>Filter and search financial transfers</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col gap-4 md:flex-row md:items-center">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search by user name, email, or reference note..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9"
              />
            </div>
            <Select value={directionFilter} onValueChange={setDirectionFilter}>
              <SelectTrigger className="w-full md:w-[200px]">
                <SelectValue placeholder="Direction" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Directions</SelectItem>
                <SelectItem value="PAYOUT">Platform → Trader</SelectItem>
                <SelectItem value="PAYIN">Trader → Platform</SelectItem>
              </SelectContent>
            </Select>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-full md:w-[200px]">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Statuses</SelectItem>
                <SelectItem value="PENDING_CONFIRMATION">Pending</SelectItem>
                <SelectItem value="CONFIRMED">Confirmed</SelectItem>
                <SelectItem value="REJECTED">Rejected</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Transfers</CardTitle>
          <CardDescription>
            {filteredTransfers.length} transfer{filteredTransfers.length !== 1 ? "s" : ""} found
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center py-8">
              <RefreshCw className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : filteredTransfers.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              No transfers found
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>ID</TableHead>
                    <TableHead>Direction</TableHead>
                    <TableHead>From</TableHead>
                    <TableHead>To</TableHead>
                    <TableHead>Amount</TableHead>
                    <TableHead>Method</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Initiated By</TableHead>
                    <TableHead>Created</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredTransfers.map((transfer) => (
                    <TableRow key={transfer.id}>
                      <TableCell className="font-mono text-xs">
                        {transfer.id.substring(0, 8)}...
                      </TableCell>
                      <TableCell>{getDirectionBadge(transfer.direction)}</TableCell>
                      <TableCell>
                        <div>
                          <div className="font-medium">{transfer.fromUser.name}</div>
                          <div className="text-xs text-muted-foreground">
                            {transfer.fromUser.email}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div>
                          <div className="font-medium">{transfer.toUser.name}</div>
                          <div className="text-xs text-muted-foreground">
                            {transfer.toUser.email}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="font-semibold">
                        {formatCurrency(transfer.amount, transfer.currency)}
                      </TableCell>
                      <TableCell>{getMethodBadge(transfer.method)}</TableCell>
                      <TableCell>{getStatusBadge(transfer.status)}</TableCell>
                      <TableCell>
                        <Badge variant="outline">
                          {transfer.initiatedBy}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {new Date(transfer.createdAt).toLocaleDateString()}
                      </TableCell>
                      <TableCell>
                        <Link href={`/dashboard/financial-transfers/${transfer.id}`}>
                          <Button variant="ghost" size="sm">
                            <Eye className="h-4 w-4" />
                          </Button>
                        </Link>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

