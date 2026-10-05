"use client";

import { useMemo, useState, useEffect } from "react";
import { CheckCircle2, FileText, Loader2, Plus, RefreshCw, X } from "lucide-react";
import { toast } from "react-hot-toast";

import { apiClient } from "@/lib/api/client";
import { useAsync } from "@/lib/use-async";
import { cn } from "@/lib/utils";
import { apiErrorText } from "@/lib/i18n";
import { INVOICE_STATUS_LABELS, invoiceStatusLabel } from "@/lib/commissions";
import { formatNumber } from "@/lib/format/format";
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
import {
  DateText,
  EmptyState,
  ErrorState,
  LoadingState,
  Money,
  PageHeader,
  ResponsiveTable,
  SearchInput,
  StatusBadge,
  useConfirm,
} from "@/components/admin";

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
  const [generating, setGenerating] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [markPaidDialogOpen, setMarkPaidDialogOpen] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState<CommissionInvoice | null>(null);
  const [paymentDate, setPaymentDate] = useState("");
  const [receiptUrl, setReceiptUrl] = useState("");
  const [markingPaid, setMarkingPaid] = useState(false);
  const { confirm, confirmDialog } = useConfirm();

  const { data, error, loading, refreshing, reload: loadInvoices } = useAsync(async () => {
    const res = await apiClient.getCommissionInvoices();
    // Handle paginated response
    return ((res?.invoices || res || []) as CommissionInvoice[]);
  }, []);

  // A failed first load (or filter change) toasts as before and shows
  // ErrorState. A failed reload after a write keeps the previous figures on
  // screen, so the toast is the only signal that they may be stale.
  useEffect(() => {
    if (error) toast.error(data ? "تعذّر تحديث البيانات" : "تعذّر تحميل الفواتير");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error]);
  const invoices = useMemo(() => data ?? [], [data]);

  const filteredInvoices = useMemo(() => {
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

    return filtered;
  }, [searchQuery, statusFilter, invoices]);

  const handleGenerateAll = async () => {
    const { confirmed } = await confirm({
      title: "إصدار فواتير للجميع؟",
      description: "سيتم إصدار فواتير لجميع التجار الذين لديهم مستحقات.",
      confirmLabel: "إصدار",
    });
    if (!confirmed) return;

    setGenerating(true);
    try {
      const results = await apiClient.generateCommissionInvoicesForAll();
      const successCount = results.filter((r: { success?: boolean }) => r.success).length;
      const failCount = results.filter((r: { success?: boolean }) => !r.success).length;
      
      if (successCount > 0) {
        toast.success(`تم إصدار ${successCount} فاتورة بنجاح`);
      }
      if (failCount > 0) {
        toast.error(`تعذّر إصدار ${failCount} فاتورة`);
      }
      loadInvoices();
    } catch (error) {
      toast.error(`تعذّر إنشاء الفواتير: ${apiErrorText(error)}`);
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
      toast.error(`تعذّر تحميل الفاتورة: ${apiErrorText(error)}`);
    }
  };

  const openMarkPaidDialog = (invoice: CommissionInvoice) => {
    setSelectedInvoice(invoice);
    setPaymentDate(new Date().toISOString().split("T")[0]);
    setReceiptUrl("");
    setMarkPaidDialogOpen(true);
  };

  const handleMarkPaid = async () => {
    if (!selectedInvoice || markingPaid) return;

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
      toast.error(`تعذّر تسجيل الفاتورة كمدفوعة: ${apiErrorText(error)}`);
    } finally {
      setMarkingPaid(false);
    }
  };

  const hasFilters = !!searchQuery || statusFilter !== "all";

  return (
    <div>
      <PageHeader
        title="الفواتير"
        description="إدارة فواتير عمولات التجار"
        actions={
          <Button variant="electric" onClick={handleGenerateAll} disabled={generating}>
            {generating ? (
              <>
                <Loader2 className="animate-spin" aria-hidden="true" />
                جارٍ الإصدار...
              </>
            ) : (
              <>
                <Plus aria-hidden="true" />
                إصدار فواتير للجميع
              </>
            )}
          </Button>
        }
      />

      <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center">
        <SearchInput
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="ابحث برقم الفاتورة أو اسم التاجر"
          className="md:max-w-sm md:flex-1"
        />
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-full md:w-[200px]" aria-label="تصفية حسب الحالة">
            <SelectValue placeholder="تصفية حسب الحالة" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">جميع الحالات</SelectItem>
            {Object.entries(INVOICE_STATUS_LABELS).map(([value, label]) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button variant="outline" onClick={() => void loadInvoices()} disabled={loading}>
          <RefreshCw className={loading ? "animate-spin" : undefined} aria-hidden="true" />
          تحديث
        </Button>
      </div>

      {loading && !data ? (
        <LoadingState variant="table" />
      ) : error && !data ? (
        <ErrorState error={error} onRetry={loadInvoices} />
      ) : (
        <div aria-busy={refreshing} className={cn("transition-opacity", refreshing && "opacity-60")}>
          <p className="mb-3 text-sm text-muted-foreground">
            جميع الفواتير (<span className="numeric">{formatNumber(filteredInvoices.length)}</span>)
          </p>
          <ResponsiveTable
            data={filteredInvoices}
            getRowKey={(inv) => inv.id}
            empty={
              <EmptyState
                icon={<FileText />}
                title="لا توجد فواتير"
                description={hasFilters ? "جرّب تعديل البحث أو الحالة." : "تظهر فواتير العمولات هنا بعد إصدارها."}
                action={
                  hasFilters ? (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setSearchQuery("");
                        setStatusFilter("all");
                      }}
                    >
                      <X aria-hidden="true" />
                      مسح الفلاتر
                    </Button>
                  ) : null
                }
              />
            }
            columns={[
              {
                key: "number",
                header: "رقم الفاتورة",
                cell: (inv) => <bdi dir="ltr" className="font-medium">{inv.invoiceNumber}</bdi>,
                mobile: "title",
              },
              {
                key: "trader",
                header: "التاجر",
                cell: (inv) => <span dir="auto">{inv.trader.companyName || "غير متاح"}</span>,
                mobile: "subtitle",
              },
              {
                key: "period",
                header: "الفترة",
                cell: (inv) => (
                  <span className="text-sm text-muted-foreground">
                    <DateText value={inv.periodStart} /> - <DateText value={inv.periodEnd} />
                  </span>
                ),
              },
              {
                key: "total",
                header: "الإجمالي",
                cell: (inv) => <Money amount={inv.totalCommission} className="font-semibold" />,
                className: "text-end",
              },
              {
                key: "records",
                header: "السجلات",
                cell: (inv) => <span className="numeric">{formatNumber(inv._count.commissionRecords)}</span>,
              },
              { key: "status", header: "الحالة", cell: (inv) => <StatusBadge status={inv.status} label={invoiceStatusLabel(inv.status)} />, mobile: "badge" },
              {
                key: "due",
                header: "تاريخ الاستحقاق",
                cell: (inv) => <DateText value={inv.dueDate} className="text-sm text-muted-foreground" />,
              },
              {
                key: "actions",
                header: "الإجراءات",
                cell: (inv) => (
                  <div className="flex gap-2">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => viewInvoice(inv.id)}
                      aria-label={`عرض الفاتورة ${inv.invoiceNumber}`}
                      title="عرض الفاتورة"
                    >
                      <FileText aria-hidden="true" />
                    </Button>
                    {inv.status !== "PAID" && inv.status !== "CANCELLED" && (
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => openMarkPaidDialog(inv)}
                        disabled={refreshing}
                        aria-label={`تسجيل الفاتورة ${inv.invoiceNumber} كمدفوعة`}
                        title="تسجيل كمدفوعة"
                      >
                        <CheckCircle2 aria-hidden="true" />
                      </Button>
                    )}
                  </div>
                ),
              },
            ]}
          />
        </div>
      )}

      {/* Mark Paid Dialog */}
      <Dialog open={markPaidDialogOpen} onOpenChange={setMarkPaidDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>تسجيل الفاتورة كمدفوعة</DialogTitle>
            <DialogDescription>
              تسجيل الفاتورة <bdi dir="ltr">{selectedInvoice?.invoiceNumber}</bdi> كمدفوعة
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-4 py-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="paymentDate">تاريخ الدفع</Label>
              <Input
                id="paymentDate"
                type="date"
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="receiptUrl">رابط الإيصال (اختياري)</Label>
              <Input
                id="receiptUrl"
                type="url"
                placeholder="رابط صورة الإيصال"
                dir="ltr"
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
                  <Loader2 className="animate-spin" aria-hidden="true" />
                  جارٍ المعالجة...
                </>
              ) : (
                "تسجيل كمدفوعة"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {confirmDialog}
    </div>
  );
}
