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
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
  DollarSign,
  TrendingDown,
  TrendingUp,
  Plus,
  CheckCircle2,
  XCircle,
  Clock,
  Upload,
  Image as ImageIcon,
  Eye,
  Download,
} from "lucide-react";
import { toast } from "react-hot-toast";

interface TraderBalance {
  traderId: string;
  trader: {
    id: string;
    companyName: string | null;
    user: {
      name: string;
      email: string;
    } | null;
  };
  payable: number;
  receivable: number;
  netBalance: number;
  subOrdersCount: number;
}

interface Payout {
  id: string;
  amount: number;
  status: string;
  receiptImage?: string;
  notes?: string;
  createdAt: string;
  confirmedAt?: string;
  trader?: {
    id: string;
    companyName: string;
    user: {
      name: string;
      email: string;
    };
  };
}

export default function PayoutsPage() {
  const [traders, setTraders] = useState<TraderBalance[]>([]);
  const [payouts, setPayouts] = useState<Payout[]>([]);
  const [loading, setLoading] = useState(true);
  const [payoutsLoading, setPayoutsLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [selectedTrader, setSelectedTrader] = useState<string | null>(null);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [createAmount, setCreateAmount] = useState("");
  const [createNotes, setCreateNotes] = useState("");
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const [tradersData, payoutsData] = await Promise.all([
        apiClient.getTradersBalances(),
        apiClient.getPendingPayouts(),
      ]);
      setTraders(tradersData);
      setPayouts(payoutsData);
    } catch (error: any) {
      console.error("Error loading data:", error);
      toast.error(error?.response?.data?.message || "فشل تحميل البيانات");
    } finally {
      setLoading(false);
    }
  };

  const loadPayouts = async () => {
    setPayoutsLoading(true);
    try {
      const data = await apiClient.getPendingPayouts();
      setPayouts(data);
    } catch (error: any) {
      console.error("Error loading payouts:", error);
      toast.error(error?.response?.data?.message || "فشل تحميل الدفعات");
    } finally {
      setPayoutsLoading(false);
    }
  };

  const handleCreatePayout = async () => {
    if (!selectedTrader || !createAmount) {
      toast.error("يرجى اختيار التاجر وإدخال المبلغ");
      return;
    }

    const amount = parseFloat(createAmount);
    if (isNaN(amount) || amount <= 0) {
      toast.error("يرجى إدخال مبلغ صحيح");
      return;
    }

    setUploading(true);
    try {
      let receiptImageUrl: string | undefined;

      // Upload receipt image if provided
      if (receiptFile) {
        try {
          const uploadResult = await apiClient.uploadImage(receiptFile);
          receiptImageUrl = uploadResult.url;
        } catch (uploadError: any) {
          console.error("Error uploading receipt:", uploadError);
          toast.error("فشل رفع صورة الفاتورة");
          setUploading(false);
          return;
        }
      }

      // Create payout
      await apiClient.createPayout(selectedTrader, {
        amount,
        receiptImage: receiptImageUrl,
        notes: createNotes || undefined,
      });

      toast.success("تم إنشاء الدفع بنجاح");
      setCreateDialogOpen(false);
      setSelectedTrader(null);
      setCreateAmount("");
      setCreateNotes("");
      setReceiptFile(null);
      loadPayouts();
      loadData();
    } catch (error: any) {
      console.error("Error creating payout:", error);
      toast.error(error?.response?.data?.message || "فشل إنشاء الدفع");
    } finally {
      setUploading(false);
    }
  };

  const filteredPayouts = payouts.filter((payout) => {
    if (statusFilter !== "all" && payout.status !== statusFilter) {
      return false;
    }
    if (search) {
      const searchTerm = search.toLowerCase();
      const traderName = payout.trader?.user?.name?.toLowerCase() || "";
      const companyName = payout.trader?.companyName?.toLowerCase() || "";
      return traderName.includes(searchTerm) || companyName.includes(searchTerm);
    }
    return true;
  });

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "COMPLETED":
      case "PAID":
        return (
          <Badge className="bg-green-100 text-green-800">
            <CheckCircle2 className="h-3 w-3 mr-1" />
            مكتمل
          </Badge>
        );
      case "PENDING_CONFIRMATION":
        return (
          <Badge className="bg-yellow-100 text-yellow-800">
            <Clock className="h-3 w-3 mr-1" />
            في انتظار التأكيد
          </Badge>
        );
      case "PENDING":
        return (
          <Badge className="bg-blue-100 text-blue-800">
            <Clock className="h-3 w-3 mr-1" />
            معلق
          </Badge>
        );
      case "FAILED":
        return (
          <Badge className="bg-red-100 text-red-800">
            <XCircle className="h-3 w-3 mr-1" />
            فشل
          </Badge>
        );
      default:
        return <Badge>{status}</Badge>;
    }
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("ar-EG", {
      style: "currency",
      currency: "EGP",
      minimumFractionDigits: 2,
    }).format(amount);
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-64" />
        <div className="grid gap-4 md:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <Card key={i}>
              <CardHeader>
                <Skeleton className="h-4 w-32" />
              </CardHeader>
              <CardContent>
                <Skeleton className="h-8 w-24" />
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  const totals = traders.reduce(
    (acc, trader) => {
      acc.totalPayable += trader.payable;
      acc.totalReceivable += trader.receivable;
      acc.totalNetBalance += trader.netBalance;
      return acc;
    },
    { totalPayable: 0, totalReceivable: 0, totalNetBalance: 0 }
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">دفعات الموردين</h1>
          <p className="text-muted-foreground mt-1">
            إدارة دفعات الموردين والمديونيات
          </p>
        </div>
        <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
          <DialogTrigger asChild>
            <Button className="gap-2">
              <Plus className="h-4 w-4" />
              إنشاء دفع جديد
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[500px]">
            <DialogHeader>
              <DialogTitle>إنشاء دفع جديد</DialogTitle>
              <DialogDescription>
                إنشاء دفع يدوي للمورد مع إمكانية إرفاق صورة الفاتورة
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <Label>التاجر</Label>
                <Select
                  value={selectedTrader || ""}
                  onValueChange={setSelectedTrader}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="اختر التاجر" />
                  </SelectTrigger>
                  <SelectContent>
                    {traders
                      .filter((t) => t.netBalance > 0)
                      .map((trader) => (
                        <SelectItem key={trader.traderId} value={trader.traderId}>
                          {trader.trader.companyName || trader.trader.user?.name} -{" "}
                          {formatCurrency(trader.netBalance)}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>المبلغ (EGP)</Label>
                <Input
                  type="number"
                  value={createAmount}
                  onChange={(e) => setCreateAmount(e.target.value)}
                  placeholder="0.00"
                  min="0"
                  step="0.01"
                />
                {selectedTrader && (
                  <p className="text-xs text-muted-foreground mt-1">
                    الرصيد المتاح:{" "}
                    {formatCurrency(
                      traders.find((t) => t.traderId === selectedTrader)
                        ?.netBalance || 0
                    )}
                  </p>
                )}
              </div>
              <div>
                <Label>صورة الفاتورة (اختياري)</Label>
                <Input
                  type="file"
                  accept="image/*"
                  onChange={(e) =>
                    setReceiptFile(e.target.files?.[0] || null)
                  }
                />
                {receiptFile && (
                  <p className="text-xs text-muted-foreground mt-1">
                    {receiptFile.name}
                  </p>
                )}
              </div>
              <div>
                <Label>ملاحظات (اختياري)</Label>
                <Textarea
                  value={createNotes}
                  onChange={(e) => setCreateNotes(e.target.value)}
                  placeholder="ملاحظات إضافية..."
                  rows={3}
                />
              </div>
            </div>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => setCreateDialogOpen(false)}
              >
                إلغاء
              </Button>
              <Button onClick={handleCreatePayout} disabled={uploading}>
                {uploading ? "جاري الإنشاء..." : "إنشاء"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {/* Summary Cards */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              إجمالي المستحقات
            </CardTitle>
            <TrendingUp className="h-4 w-4 text-green-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">
              {formatCurrency(totals.totalPayable)}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              المبلغ المستحق للموردين
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              إجمالي المديونيات
            </CardTitle>
            <TrendingDown className="h-4 w-4 text-red-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-red-600">
              {formatCurrency(totals.totalReceivable)}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              المبلغ المستحق على الموردين
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">الرصيد الصافي</CardTitle>
            <DollarSign className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div
              className={`text-2xl font-bold ${
                totals.totalNetBalance >= 0
                  ? "text-green-600"
                  : "text-red-600"
              }`}
            >
              {formatCurrency(totals.totalNetBalance)}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {totals.totalNetBalance >= 0
                ? "صافي المستحقات"
                : "صافي المديونيات"}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <Card>
        <CardHeader>
          <CardTitle>فلترة الدفعات</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex gap-4">
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="بحث عن تاجر..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-10"
              />
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-[200px]">
                <SelectValue placeholder="حالة الدفع" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">جميع الحالات</SelectItem>
                <SelectItem value="PENDING">معلق</SelectItem>
                <SelectItem value="PENDING_CONFIRMATION">
                  في انتظار التأكيد
                </SelectItem>
                <SelectItem value="COMPLETED">مكتمل</SelectItem>
                <SelectItem value="FAILED">فشل</SelectItem>
              </SelectContent>
            </Select>
            <Button variant="outline" onClick={loadPayouts} className="gap-2">
              <RefreshCw className="h-4 w-4" />
              تحديث
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Payouts Table */}
      <Card>
        <CardHeader>
          <CardTitle>الدفعات</CardTitle>
          <CardDescription>
            عرض جميع الدفعات مع حالتها ({filteredPayouts.length})
          </CardDescription>
        </CardHeader>
        <CardContent>
          {payoutsLoading ? (
            <div className="space-y-2">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-16 w-full" />
              ))}
            </div>
          ) : filteredPayouts.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              لا توجد دفعات
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>التاجر</TableHead>
                  <TableHead>المبلغ</TableHead>
                  <TableHead>الحالة</TableHead>
                  <TableHead>تاريخ الإنشاء</TableHead>
                  <TableHead>صورة الفاتورة</TableHead>
                  <TableHead>الإجراءات</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredPayouts.map((payout) => (
                  <TableRow key={payout.id}>
                    <TableCell>
                      <div>
                        <div className="font-medium">
                          {payout.trader?.companyName ||
                            payout.trader?.user?.name ||
                            "غير معروف"}
                        </div>
                        <div className="text-sm text-muted-foreground">
                          {payout.trader?.user?.email}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="font-bold">
                      {formatCurrency(payout.amount)}
                    </TableCell>
                    <TableCell>{getStatusBadge(payout.status)}</TableCell>
                    <TableCell>
                      {new Date(payout.createdAt).toLocaleDateString("ar-EG")}
                    </TableCell>
                    <TableCell>
                      {payout.receiptImage ? (
                        <a
                          href={payout.receiptImage}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-2 text-primary hover:underline"
                        >
                          <ImageIcon className="h-4 w-4" />
                          عرض
                        </a>
                      ) : (
                        <span className="text-muted-foreground">-</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={async () => {
                            try {
                              const invoice = await apiClient.getPayoutInvoice(
                                payout.id
                              );
                              if (invoice) {
                                window.open(
                                  `/dashboard/invoices/${invoice.id}`,
                                  "_blank"
                                );
                              }
                            } catch (error: any) {
                              toast.error("فشل تحميل الفاتورة");
                            }
                          }}
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

