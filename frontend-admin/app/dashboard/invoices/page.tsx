"use client";

import { arabicLabel } from "@/lib/i18n";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { formatCurrency } from "@/lib/utils";
import { Search, RefreshCw, FileText, Plus, Loader2, CheckCircle2 } from "lucide-react";
import { toast } from "react-hot-toast";

interface CommissionInvoice {
  id: string;
  invoiceNumber: string;
  totalCommission: number;
  status: string;
  dueDate: string;
  createdAt: string;
  issuedAt?: string;
  paidAt?: string;
  periodStart: string;
  periodEnd: string;
  trader: {
    id: string;
    companyName: string | null;
  };
  _count: {
    commissionRecords: number;
  };
}

export default function InvoicesPage() {
  const [invoices, setInvoices] = useState<CommissionInvoice[]>([]);
  const [filteredInvoices, setFilteredInvoices] = useState<CommissionInvoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [markPaidDialogOpen, setMarkPaidDialogOpen] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState<CommissionInvoice | null>(null);
  const [paymentDate, setPaymentDate] = useState("");
  const [receiptUrl, setReceiptUrl] = useState("");
  const [markingPaid, setMarkingPaid] = useState(false);

  const loadInvoices = async () => {
    setLoading(true);
    try {
      const data = await apiClient.getCommissionInvoices();
      // Handle paginated response
      const invoicesList = data.invoices || data || [];
      setInvoices(invoicesList);
      setFilteredInvoices(invoicesList);
    } catch (error) {
      const err = error as { response?: { data?: { message?: string } } };
      toast.error(err?.response?.data?.message || "تعذر تحميل الفواتير");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadInvoices();
  }, []);

  useEffect(() => {
    let filtered = invoices;

    if (statusFilter !== "all") {
      filtered = filtered.filter((inv) => inv.status === statusFilter);
    }

    if (searchQuery) {
      filtered = filtered.filter(
        (inv) =>
          inv.invoiceNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
          inv.trader.companyName?.toLowerCase().includes(searchQuery.toLowerCase())
      );
    }

    setFilteredInvoices(filtered);
  }, [searchQuery, statusFilter, invoices]);

  const getStatusBadge = (status: string) => {
    const variants: Record<
      string,
      "default" | "secondary" | "destructive" | "outline"
    > = {
      DRAFT: "outline",
      ISSUED: "secondary",
      PAID: "default",
      OVERDUE: "destructive",
      CANCELLED: "outline",
    };
    return <Badge variant={variants[status] || "outline"}>{arabicLabel(status)}</Badge>;
  };

  const handleGenerateAll = async () => {
    if (!confirm("هل أنت متأكد من إصدار فواتير لجميع التجار الذين لديهم مستحقات؟")) {
      return;
    }

    setGenerating(true);
    try {
      const results = await apiClient.generateCommissionInvoicesForAll();
      const successCount = results.filter((r: any) => r.success).length;
      const failCount = results.filter((r: any) => !r.success).length;
      
      if (successCount > 0) {
        toast.success(`تم إصدار ${successCount} فاتورة بنجاح`);
      }
      if (failCount > 0) {
        toast.error(`فشل إصدار ${failCount} فاتورة`);
      }
      loadInvoices();
    } catch (error) {
      const err = error as { response?: { data?: { message?: string } } };
      toast.error(err?.response?.data?.message || "تعذر إنشاء الفواتير");
    } finally {
      setGenerating(false);
    }
  };

  const viewInvoice = async (id: string) => {
    try {
      const html = await apiClient.getCommissionInvoiceHTML(id);
      const newWindow = window.open("", "_blank");
      if (newWindow) {
        // The blank window shares the admin origin, so any script in the
        // server-rendered invoice would run with the admin session. The
        // invoice needs none: forbid scripts in that document outright.
        const noScripts =
          '<meta http-equiv="Content-Security-Policy" content="script-src \'none\'; object-src \'none\'; base-uri \'none\'">';
        const doc = /<head[^>]*>/i.test(html)
          ? html.replace(/<head[^>]*>/i, (head: string) => head + noScripts)
          : noScripts + html;
        newWindow.document.write(doc);
        newWindow.document.close();
      }
    } catch (error) {
      const err = error as { response?: { data?: { message?: string } } };
      toast.error(err?.response?.data?.message || "تعذر تحميل الفاتورة");
    }
  };

  const openMarkPaidDialog = (invoice: CommissionInvoice) => {
    setSelectedInvoice(invoice);
    setPaymentDate(new Date().toISOString().split("T")[0]);
    setReceiptUrl("");
    setMarkPaidDialogOpen(true);
  };

  const handleMarkPaid = async () => {
    if (!selectedInvoice) return;

    setMarkingPaid(true);
    try {
      await apiClient.markCommissionInvoicePaid(selectedInvoice.id, {
        paymentDate: paymentDate || undefined,
        receiptUrl: receiptUrl || undefined,
      });
      toast.success("تم تحديد الفاتورة كمدفوعة بنجاح");
      setMarkPaidDialogOpen(false);
      setSelectedInvoice(null);
      loadInvoices();
    } catch (error) {
      const err = error as { response?: { data?: { message?: string } } };
      toast.error(err?.response?.data?.message || "تعذر تسجيل الفاتورة كمدفوعة");
    } finally {
      setMarkingPaid(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold sm:text-3xl">فواتير العمولات</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            إدارة فواتير عمولات التجار
          </p>
        </div>
        <Button
          onClick={handleGenerateAll}
          disabled={generating}
        >
          {generating ? (
            <>
              <Loader2 className="me-2 h-4 w-4 animate-spin" />
              جاري الإصدار...
            </>
          ) : (
            <>
              <Plus className="me-2 h-4 w-4" />
              إصدار فواتير للجميع
            </>
          )}
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>تصفية الفواتير</CardTitle>
          <CardDescription>تصفية الفواتير والبحث فيها</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col gap-4 md:flex-row md:items-center">
            <div className="relative flex-1">
              <Search className="absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="البحث برقم الفاتورة أو اسم التاجر..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="ps-9"
              />
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-full md:w-[200px]">
                <SelectValue placeholder="تصفية حسب الحالة" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">جميع الحالات</SelectItem>
                <SelectItem value="DRAFT">مسودة</SelectItem>
                <SelectItem value="ISSUED">صادرة</SelectItem>
                <SelectItem value="PAID">مدفوعة</SelectItem>
                <SelectItem value="OVERDUE">متأخرة</SelectItem>
                <SelectItem value="CANCELLED">ملغاة</SelectItem>
              </SelectContent>
            </Select>
            <Button
              variant="outline"
              size="icon"
              onClick={loadInvoices}
              disabled={loading}
            >
              <RefreshCw
                className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
              />
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>جميع الفواتير ({filteredInvoices.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center py-8 text-muted-foreground">
              جارٍ تحميل الفواتير...
            </div>
          ) : filteredInvoices.length === 0 ? (
            <div className="flex items-center justify-center py-8 text-muted-foreground">
              لا توجد فواتير
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>الفاتورة رقم </TableHead>
                    <TableHead>التاجر</TableHead>
                    <TableHead>الفترة</TableHead>
                    <TableHead>الإجمالي</TableHead>
                    <TableHead>السجلات</TableHead>
                    <TableHead>الحالة</TableHead>
                    <TableHead>تسجيل الفاتورة كمدفوعة</TableHead>
                    <TableHead>الإجراءات</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredInvoices.map((invoice) => (
                    <TableRow key={invoice.id}>
                      <TableCell className="font-medium">
                        {invoice.invoiceNumber}
                      </TableCell>
                      <TableCell>
                        {invoice.trader.companyName || "غير متاح"}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {new Date(invoice.periodStart).toLocaleDateString("ar-EG", {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })} - {new Date(invoice.periodEnd).toLocaleDateString("ar-EG", {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })}
                      </TableCell>
                      <TableCell className="font-semibold">
                        {formatCurrency(invoice.totalCommission)}
                      </TableCell>
                      <TableCell>
                        {invoice._count.commissionRecords}
                      </TableCell>
                      <TableCell>{getStatusBadge(invoice.status)}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {new Date(invoice.dueDate).toLocaleDateString("ar-EG", {
                          year: "numeric",
                          month: "short",
                          day: "numeric",
                        })}
                      </TableCell>
                      <TableCell>
                        <div className="flex gap-2">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => viewInvoice(invoice.id)}
                          >
                            <FileText className="h-4 w-4" />
                          </Button>
                          {invoice.status !== "PAID" && invoice.status !== "CANCELLED" && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => openMarkPaidDialog(invoice)}
                            >
                              <CheckCircle2 className="h-4 w-4" />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Mark Paid Dialog */}
      <Dialog open={markPaidDialogOpen} onOpenChange={setMarkPaidDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>تسجيل الفاتورة كمدفوعة</DialogTitle>
            <DialogDescription>
              تسجيل الفاتورة {selectedInvoice?.invoiceNumber} كمدفوعة
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="paymentDate">تاريخ الدفع</Label>
              <Input
                id="paymentDate"
                type="date"
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="receiptUrl">رابط الإيصال (اختياري)</Label>
              <Input
                id="receiptUrl"
                type="url"
                placeholder="https://example.com/receipt.jpg"
                value={receiptUrl}
                onChange={(e) => setReceiptUrl(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setMarkPaidDialogOpen(false)}
              disabled={markingPaid}
            >
              إلغاء
            </Button>
            <Button onClick={handleMarkPaid} disabled={markingPaid}>
              {markingPaid ? (
                <>
                  <Loader2 className="me-2 h-4 w-4 animate-spin" />
                  جارٍ المعالجة...
                </>
              ) : (
                "تسجيل كمدفوعة"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
