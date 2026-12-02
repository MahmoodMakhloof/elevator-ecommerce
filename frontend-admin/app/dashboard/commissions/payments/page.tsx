"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, ExternalLink, Loader2, Receipt, XCircle } from "lucide-react";
import { toast } from "react-hot-toast";
import { useAsync } from "@/lib/use-async";
import { apiErrorText } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { DateText, EmptyState, ErrorState, FilterTabs, LoadingState, Money, PageHeader, ResponsiveTable, StatusBadge, useConfirm } from "@/components/admin";
import {
  COMMISSION_PAYMENT_METHOD_LABELS,
  COMMISSION_PAYMENT_STATUS_LABELS,
  commerceAdminApi,
  type CommissionPaymentRow,
} from "@/lib/commerce";

/**
 * Traders' in-app dues payments («سدّد المستحقات», docs/STORE.md). A transfer
 * receipt waits here; confirming marks the commission invoice paid (PAID ledger
 * entry, balance down). Payments netted from held money arrive already confirmed.
 */
export default function CommissionPaymentsPage() {
  const [status, setStatus] = useState("PENDING_REVIEW");
  const [busy, setBusy] = useState<string | null>(null);
  const { confirm, confirmDialog } = useConfirm();
  const { data, error, loading, refreshing, reload } = useAsync(() => commerceAdminApi.commissionPayments(status), [status]);
  const rows = data ?? [];

  const run = async (key: string, fn: () => Promise<unknown>, ok: string) => {
    setBusy(key);
    try {
      await fn();
      toast.success(ok);
      reload();
    } catch (err) {
      toast.error(apiErrorText(err));
    } finally {
      setBusy(null);
    }
  };

  /**
   * 409 INVOICE_NOT_PAYABLE: the invoice was paid or cancelled meanwhile, so
   * this transfer cannot close it. Offer to reject it right away (the trader is
   * told why, and finance returns the transfer).
   */
  const confirmPayment = async (p: CommissionPaymentRow) => {
    setBusy(p.id);
    try {
      await commerceAdminApi.confirmCommissionPayment(p.id);
      toast.success("تم تأكيد السداد وإغلاق الفاتورة");
      reload();
    } catch (err) {
      const code = (err as { response?: { data?: { code?: string } } })?.response?.data?.code;
      if (code !== "INVOICE_NOT_PAYABLE") {
        toast.error(apiErrorText(err));
        return;
      }
      setBusy(null);
      const { confirmed, reason } = await confirm({
        title: "الفاتورة لم تعد مستحقة السداد",
        description:
          "سُدّدت هذه الفاتورة أو أُلغيت بعد إرسال الإيصال، فلا يمكن تأكيد هذا التحويل. ارفض الإيصال وأعد المبلغ المحوَّل إلى المورد.",
        confirmLabel: "رفض الإيصال",
        tone: "destructive",
        reasonRequired: true,
        reasonLabel: "سبب الرفض",
      });
      if (confirmed && reason?.trim()) {
        await run(p.id, () => commerceAdminApi.rejectCommissionPayment(p.id, reason.trim()), "رُفض الإيصال؛ أعد المبلغ المحوَّل إلى المورد");
      } else {
        reload();
      }
    } finally {
      setBusy((b) => (b === p.id ? null : b));
    }
  };

  const actions = (p: CommissionPaymentRow) =>
    p.status === "PENDING_REVIEW" ? (
      <div className="flex gap-2">
        <Button size="sm" variant="destructive" disabled={!!busy || refreshing} onClick={async () => {
          const { confirmed, reason } = await confirm({ title: "رفض الإيصال؟", description: "يُبلَّغ المورد بالسبب ويمكنه رفع إيصال جديد.", confirmLabel: "رفض", tone: "destructive", reasonRequired: true, reasonLabel: "سبب الرفض" });
          if (confirmed && reason?.trim()) void run(p.id, () => commerceAdminApi.rejectCommissionPayment(p.id, reason.trim()), "رُفض الإيصال");
        }}>
          <XCircle aria-hidden="true" />رفض
        </Button>
        <Button size="sm" variant="success" disabled={!!busy || refreshing} onClick={() => void confirmPayment(p)}>
          {busy === p.id ? <Loader2 className="animate-spin" aria-hidden="true" /> : <CheckCircle2 aria-hidden="true" />}تأكيد
        </Button>
      </div>
    ) : null;

  return (
    <div>
      {confirmDialog}
      <PageHeader backHref="/dashboard/commissions" backLabel="العمولات" title="سداد المستحقات" description="إيصالات تحويل الموردين لفواتير المستحقات، وما سُدّد من المبالغ المحتجزة." />
      <FilterTabs
        className="mb-4"
        value={status}
        onChange={setStatus}
        ariaLabel="تصفية حسب الحالة"
        options={[...Object.entries(COMMISSION_PAYMENT_STATUS_LABELS).map(([value, label]) => ({ value, label })), { value: "all", label: "الكل" }]}
      />
      {loading && !data ? (
        <LoadingState variant="table" />
      ) : error && !data ? (
        <ErrorState error={error} onRetry={reload} />
      ) : (
        <div className={cn("transition-opacity", refreshing && "opacity-60")}>
          <ResponsiveTable
            data={rows}
            getRowKey={(p) => p.id}
            empty={<EmptyState icon={<Receipt />} title="لا توجد مدفوعات" description="تظهر هنا إيصالات سداد المستحقات من الموردين." />}
            columns={[
              { key: "amount", header: "المبلغ", mobile: "title", cell: (p) => <Money amount={p.amount} className="font-semibold" /> },
              { key: "trader", header: "المورد", mobile: "subtitle", cell: (p) => (p.trader ? <Link className="text-primary hover:underline" href={`/dashboard/financial/traders/${p.trader.id}`}>{p.trader.companyName}</Link> : "—") },
              { key: "status", header: "الحالة", mobile: "badge", cell: (p) => <StatusBadge status={p.status} label={COMMISSION_PAYMENT_STATUS_LABELS[p.status]} /> },
              { key: "invoice", header: "الفاتورة", cell: (p) => <bdi dir="ltr" className="font-mono text-xs">{p.invoiceNumber ?? "—"}</bdi> },
              { key: "method", header: "الطريقة", cell: (p) => COMMISSION_PAYMENT_METHOD_LABELS[p.method] },
              { key: "ref", header: "المرجع", cell: (p) => <bdi dir="ltr" className="font-mono text-xs">{p.reference ?? "—"}</bdi> },
              { key: "date", header: "التاريخ", cell: (p) => <DateText value={p.createdAt} withTime /> },
              {
                key: "receipt",
                header: "الإيصال",
                cell: (p) => p.receiptUrl ? (
                  <a href={p.receiptUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm text-primary hover:underline">عرض<ExternalLink className="size-3" aria-hidden="true" /></a>
                ) : <span className="text-muted-foreground">—</span>,
              },
              { key: "actions", header: "الإجراءات", cell: actions },
            ]}
          />
        </div>
      )}
    </div>
  );
}
