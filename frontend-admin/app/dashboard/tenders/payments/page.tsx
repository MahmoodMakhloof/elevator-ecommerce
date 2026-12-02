"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, ExternalLink, Loader2, Receipt, XCircle } from "lucide-react";
import { toast } from "react-hot-toast";
import { useAsync } from "@/lib/use-async";
import { apiErrorText } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { DateText, EmptyState, ErrorState, FilterTabs, LoadingState, PageHeader, ResponsiveTable, StatusBadge, useConfirm } from "@/components/admin";
import {
  TENDER_PAYMENT_METHOD_LABELS,
  TENDER_PAYMENT_PURPOSE_LABELS,
  TENDER_PAYMENT_STATUS_LABELS,
  fmtAmount,
  tendersAdminApi,
} from "@/lib/tenders";

interface PaymentRow {
  id: string;
  purpose: string;
  method: string;
  amount: number;
  currency: string;
  status: string;
  referenceCode: string;
  proofImageUrl: string | null;
  createdAt: string;
  tender: { id: string; reference: string; title: string; status: string };
  payer: { id: string; name: string; loginPhone?: string | null; proCompanyName?: string | null } | null;
}

/**
 * Bank-transfer receipts for tender fees. Confirming publishes the tender (or
 * lets the company in); if that is no longer possible the fee is refunded to the
 * wallet at once. REFUND_DUE rows (other currency) are paid back by hand.
 */
export default function TenderPaymentsPage() {
  const [status, setStatus] = useState("queue");
  const [busy, setBusy] = useState<string | null>(null);
  const { confirm, confirmDialog } = useConfirm();
  const { data, error, loading, refreshing, reload } = useAsync(() => tendersAdminApi.payments(status), [status]);
  const rows: PaymentRow[] = data?.items ?? [];

  const run = async (key: string, fn: () => Promise<unknown>, ok: string) => {
    setBusy(key);
    try {
      const r: any = await fn(); // eslint-disable-line @typescript-eslint/no-explicit-any
      toast.success(r?.effect === "REFUNDED" ? "تأكد الدفع، وأُعيد المبلغ لمحفظة الدافع لأن المناقصة لم تعد متاحة" : ok);
      reload();
    } catch (err) {
      toast.error(apiErrorText(err));
    } finally {
      setBusy(null);
    }
  };

  const actions = (p: PaymentRow) => {
    if (p.status === "RECEIPT_SUBMITTED") {
      return (
        <div className="flex gap-2">
          <Button size="sm" variant="destructive" disabled={!!busy || refreshing} onClick={async () => {
            const { confirmed, reason } = await confirm({ title: "رفض الإيصال؟", description: "يُبلَّغ الدافع بالسبب ويمكنه الدفع من جديد.", confirmLabel: "رفض", tone: "destructive", reasonRequired: true, reasonLabel: "سبب الرفض" });
            if (confirmed && reason?.trim()) void run(p.id, () => tendersAdminApi.reject(p.id, reason.trim()), "رُفض الإيصال");
          }}>
            <XCircle aria-hidden="true" />رفض
          </Button>
          <Button size="sm" variant="success" disabled={!!busy || refreshing} onClick={() => void run(p.id, () => tendersAdminApi.confirm(p.id), "تم التأكيد")}>
            {busy === p.id ? <Loader2 className="animate-spin" aria-hidden="true" /> : <CheckCircle2 aria-hidden="true" />}تأكيد
          </Button>
        </div>
      );
    }
    if (p.status === "REFUND_DUE") {
      return (
        <Button size="sm" variant="outline" disabled={!!busy} onClick={async () => {
          const { confirmed, reason } = await confirm({ title: "تم رد المبلغ يدويًا؟", description: "اكتب مرجع التحويل الذي رددت به المبلغ.", confirmLabel: "تأكيد الرد", reasonRequired: true, reasonLabel: "مرجع التحويل" });
          if (confirmed && reason?.trim()) void run(p.id, () => tendersAdminApi.markRefunded(p.id, reason.trim()), "سُجّل الرد");
        }}>تم الرد يدويًا</Button>
      );
    }
    return null;
  };

  return (
    <div>
      {confirmDialog}
      <PageHeader backHref="/dashboard/tenders" backLabel="المناقصات" title="إيصالات رسوم المناقصات" description="تحويلات رسوم الإنشاء والدخول بانتظار المراجعة، والمبالغ المستحقة للرد اليدوي." />
      <FilterTabs
        className="mb-4"
        value={status}
        onChange={setStatus}
        ariaLabel="تصفية حسب الحالة"
        options={[{ value: "queue", label: "بانتظار إجراء" }, ...Object.entries(TENDER_PAYMENT_STATUS_LABELS).map(([value, label]) => ({ value, label }))]}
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
            empty={<EmptyState icon={<Receipt />} title="لا توجد مدفوعات" description="تظهر هنا إيصالات رسوم المناقصات." />}
            columns={[
              { key: "amount", header: "المبلغ", mobile: "title", cell: (p) => <span className="font-semibold">{fmtAmount(p.amount, p.currency)}</span> },
              { key: "purpose", header: "النوع", mobile: "subtitle", cell: (p) => `${TENDER_PAYMENT_PURPOSE_LABELS[p.purpose]} · ${TENDER_PAYMENT_METHOD_LABELS[p.method]}` },
              { key: "status", header: "الحالة", mobile: "badge", cell: (p) => <StatusBadge status={p.status} label={TENDER_PAYMENT_STATUS_LABELS[p.status]} /> },
              { key: "tender", header: "المناقصة", cell: (p) => <Link className="text-primary hover:underline" href={`/dashboard/tenders/${p.tender.id}`}>{p.tender.title} <bdi dir="ltr" className="text-xs">{p.tender.reference}</bdi></Link> },
              { key: "payer", header: "الدافع", cell: (p) => <span>{p.payer?.proCompanyName || p.payer?.name} <bdi dir="ltr" className="text-xs text-muted-foreground">{p.payer?.loginPhone ?? ""}</bdi></span> },
              { key: "ref", header: "المرجع", cell: (p) => <bdi dir="ltr" className="font-mono text-xs">{p.referenceCode}</bdi> },
              { key: "date", header: "التاريخ", cell: (p) => <DateText value={p.createdAt} withTime /> },
              {
                key: "receipt",
                header: "الإيصال",
                cell: (p) => p.proofImageUrl ? (
                  <a href={p.proofImageUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm text-primary hover:underline">عرض<ExternalLink className="size-3" aria-hidden="true" /></a>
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
