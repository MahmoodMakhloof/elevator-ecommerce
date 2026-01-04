"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ArrowRightLeft } from "lucide-react";

// Deprecated: payouts are handled via Financial Transfers (PAYOUT/PAYIN).
export default function PayoutsPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/dashboard/financial-transfers");
  }, [router]);

  return (
    <div className="flex items-center justify-center min-h-[400px]">
      <Card className="max-w-xl w-full">
        <CardHeader>
          <CardTitle>الدفعات أصبحت ضمن التحويلات المالية</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">
            استخدم التحويلات المالية (PAYOUT/PAYIN) لكل التسويات. سيتم تحويلك تلقائياً.
          </p>
          <Button className="gap-2" onClick={() => router.push("/dashboard/financial-transfers")}>
            <ArrowRightLeft className="h-4 w-4" />
            الانتقال إلى التحويلات المالية
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
"use client";

import { useState, useEffect } from "react";
import { apiClient } from "@/lib/api/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import {
  DollarSign,
  TrendingUp,
  TrendingDown,
  Plus,
  CheckCircle2,
  Clock,
  Eye,
  Image as ImageIcon,
  RefreshCw,
} from "lucide-react";
import { toast } from "react-hot-toast";

interface Balance {
  payable: number;
  receivable: number;
  netBalance: number;
  breakdown: Array<{
    subOrderId: string;
    orderNumber: string;
    depositAmount: number;
    adminMargin: number;
    internalPrice: number;
    status: string;
  }>;
}

interface Payout {
  id: string;
  amount: number;
  status: string;
  receiptImage?: string;
  notes?: string;
  createdAt: string;
  confirmedAt?: string;
}

export default function PayoutsPage() {
  const [balance, setBalance] = useState<Balance | null>(null);
  const [payouts, setPayouts] = useState<Payout[]>([]);
  const [loading, setLoading] = useState(true);
  const [requestDialogOpen, setRequestDialogOpen] = useState(false);
  const [requestAmount, setRequestAmount] = useState("");
  const [requestNotes, setRequestNotes] = useState("");
  const [requesting, setRequesting] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const [balanceData, payoutsData] = await Promise.all([
        apiClient.getMyPayoutBalance(),
        apiClient.getMyPayouts(),
      ]);
      setBalance(balanceData);
      setPayouts(payoutsData);
    } catch (error: any) {
      console.error("Error loading data:", error);
      toast.error(error?.response?.data?.message || "فشل تحميل البيانات");
    } finally {
      setLoading(false);
    }
  };

  const handleRequestPayout = async () => {
    if (!requestAmount) {
      toast.error("يرجى إدخال المبلغ");
      return;
    }

    const amount = parseFloat(requestAmount);
    if (isNaN(amount) || amount <= 0) {
      toast.error("يرجى إدخال مبلغ صحيح");
      return;
    }

    if (balance && amount > balance.netBalance) {
      toast.error(`المبلغ يتجاوز الرصيد المتاح (${formatCurrency(balance.netBalance)})`);
      return;
    }

    setRequesting(true);
    try {
      await apiClient.requestPayout(amount, requestNotes || undefined);
      toast.success("تم إرسال طلب الدفع بنجاح");
      setRequestDialogOpen(false);
      setRequestAmount("");
      setRequestNotes("");
      loadData();
    } catch (error: any) {
      console.error("Error requesting payout:", error);
      toast.error(error?.response?.data?.message || "فشل إرسال طلب الدفع");
    } finally {
      setRequesting(false);
    }
  };

  const handleConfirmPayout = async (paymentId: string) => {
    try {
      await apiClient.confirmPayout(paymentId);
      toast.success("تم تأكيد الدفع بنجاح");
      loadData();
    } catch (error: any) {
      console.error("Error confirming payout:", error);
      toast.error(error?.response?.data?.message || "فشل تأكيد الدفع");
    }
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("ar-EG", {
      style: "currency",
      currency: "EGP",
      minimumFractionDigits: 2,
    }).format(amount);
  };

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
          <Badge className="bg-red-100 text-red-800">فشل</Badge>
        );
      default:
        return <Badge>{status}</Badge>;
    }
  };

  const pendingPayouts = payouts.filter(
    (p) => p.status === "PENDING_CONFIRMATION"
  );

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

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">الدفعات</h1>
          <p className="text-muted-foreground mt-1">
            عرض رصيدك وطلبات الدفع
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={loadData} className="gap-2">
            <RefreshCw className="h-4 w-4" />
            تحديث
          </Button>
          <Dialog open={requestDialogOpen} onOpenChange={setRequestDialogOpen}>
            <DialogTrigger asChild>
              <Button className="gap-2" disabled={!balance || balance.netBalance <= 0}>
                <Plus className="h-4 w-4" />
                طلب دفع جديد
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>طلب دفع جديد</DialogTitle>
                <DialogDescription>
                  طلب دفع من الرصيد المتاح لديك
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                <div>
                  <Label>المبلغ (EGP)</Label>
                  <Input
                    type="number"
                    value={requestAmount}
                    onChange={(e) => setRequestAmount(e.target.value)}
                    placeholder="0.00"
                    min="0"
                    step="0.01"
                    max={balance?.netBalance || 0}
                  />
                  {balance && (
                    <p className="text-xs text-muted-foreground mt-1">
                      الرصيد المتاح: {formatCurrency(balance.netBalance)}
                    </p>
                  )}
                </div>
                <div>
                  <Label>ملاحظات (اختياري)</Label>
                  <Textarea
                    value={requestNotes}
                    onChange={(e) => setRequestNotes(e.target.value)}
                    placeholder="ملاحظات إضافية..."
                    rows={3}
                  />
                </div>
              </div>
              <DialogFooter>
                <Button
                  variant="outline"
                  onClick={() => setRequestDialogOpen(false)}
                >
                  إلغاء
                </Button>
                <Button onClick={handleRequestPayout} disabled={requesting}>
                  {requesting ? "جاري الإرسال..." : "إرسال الطلب"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* Balance Cards */}
      {balance && (
        <div className="grid gap-4 md:grid-cols-3">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">المستحقات (ليه)</CardTitle>
              <TrendingUp className="h-4 w-4 text-green-600" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-green-600">
                {formatCurrency(balance.payable)}
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                المبلغ المستحق لك
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">المديونيات (عليه)</CardTitle>
              <TrendingDown className="h-4 w-4 text-red-600" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-red-600">
                {formatCurrency(balance.receivable)}
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                المبلغ المستحق عليك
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
                  balance.netBalance >= 0 ? "text-green-600" : "text-red-600"
                }`}
              >
                {formatCurrency(balance.netBalance)}
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                {balance.netBalance >= 0 ? "يمكنك طلب دفع" : "يجب دفع المبلغ"}
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Pending Confirmations */}
      {pendingPayouts.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>دفعات في انتظار التأكيد</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {pendingPayouts.map((payout) => (
                <div
                  key={payout.id}
                  className="flex items-center justify-between p-4 border rounded-lg"
                >
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-2">
                      <span className="font-bold text-lg">
                        {formatCurrency(payout.amount)}
                      </span>
                      {getStatusBadge(payout.status)}
                    </div>
                    <p className="text-sm text-muted-foreground">
                      تاريخ الإنشاء:{" "}
                      {new Date(payout.createdAt).toLocaleDateString("ar-EG")}
                    </p>
                    {payout.receiptImage && (
                      <a
                        href={payout.receiptImage}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-2 text-primary hover:underline text-sm mt-2"
                      >
                        <ImageIcon className="h-4 w-4" />
                        عرض صورة الفاتورة
                      </a>
                    )}
                    {payout.notes && (
                      <p className="text-sm text-muted-foreground mt-2">
                        {payout.notes}
                      </p>
                    )}
                  </div>
                  <Button
                    onClick={() => handleConfirmPayout(payout.id)}
                    className="gap-2"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    تأكيد الدفع
                  </Button>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* All Payouts */}
      <Card>
        <CardHeader>
          <CardTitle>تاريخ الدفعات</CardTitle>
        </CardHeader>
        <CardContent>
          {payouts.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              لا توجد دفعات
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>المبلغ</TableHead>
                  <TableHead>الحالة</TableHead>
                  <TableHead>تاريخ الإنشاء</TableHead>
                  <TableHead>تاريخ التأكيد</TableHead>
                  <TableHead>صورة الفاتورة</TableHead>
                  <TableHead>الإجراءات</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {payouts.map((payout) => (
                  <TableRow key={payout.id}>
                    <TableCell className="font-bold">
                      {formatCurrency(payout.amount)}
                    </TableCell>
                    <TableCell>{getStatusBadge(payout.status)}</TableCell>
                    <TableCell>
                      {new Date(payout.createdAt).toLocaleDateString("ar-EG")}
                    </TableCell>
                    <TableCell>
                      {payout.confirmedAt
                        ? new Date(payout.confirmedAt).toLocaleDateString("ar-EG")
                        : "-"}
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
                        {payout.status === "PENDING_CONFIRMATION" && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleConfirmPayout(payout.id)}
                            className="gap-2"
                          >
                            <CheckCircle2 className="h-4 w-4" />
                            تأكيد
                          </Button>
                        )}
                        {payout.status === "COMPLETED" && (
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
                        )}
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

