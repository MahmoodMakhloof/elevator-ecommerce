"use client";

/**
 * «مدفوعات السوق المُدار»: the money loop of the chat invoices. Montra confirms the customer's transfer here (the
 * trader is told «بانتظار تأكيد مونترا» until then), decides disputes (release to the trader, refund to the customer's
 * wallet, or split) and sees what it holds and what was settled. Conservation: toTrader + Montra's dues + refund = what
 * the customer paid, on every path.
 */
import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, ExternalLink, Loader2, XCircle } from "lucide-react";
import { toast } from "react-hot-toast";
import { useAsync } from "@/lib/use-async";
import { apiErrorText } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { DateText, EmptyState, ErrorState, FilterTabs, InfoList, InfoRow, LoadingState, Money, PageHeader, Pagination, ResponsiveTable, Section, StatCard, StatusBadge, useConfirm } from "@/components/admin";
import { marketCompleteAdmin, type PaymentInvoiceRow } from "@/lib/market-complete";

type Group = "QUEUE" | "DISPUTES" | "HELD" | "SETTLED";

const GROUPS: Array<{ value: Group; label: string }> = [
  { value: "QUEUE", label: "تحويلات تنتظر التأكيد" },
  { value: "DISPUTES", label: "شكاوى" },
  { value: "HELD", label: "فلوس محتجزة" },
  { value: "SETTLED", label: "اتسوّت" },
];

const STATUS_AR: Record<string, string> = {
  AWAITING_CONFIRMATION: "بانتظار تأكيد التحويل",
  PAID: "مدفوعة (محتجزة)",
  SHIPPED: "اتشحنت",
  RECEIVED: "الاستلام اتأكد",
  DISPUTED: "شكوى",
  RELEASED: "اتحوّلت للتاجر",
  REFUNDED: "اتردّت للعميل",
  SPLIT: "اتقسمت",
};

const RESOLUTION_AR = { RELEASE: "تحويل للتاجر", REFUND: "رد للعميل (المحفظة)", PARTIAL: "تقسيم" } as const;

export default function MarketPaymentsPage() {
  const [group, setGroup] = useState<Group>("QUEUE");
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState<string | null>(null);
  const [open, setOpen] = useState<PaymentInvoiceRow | null>(null);
  const { confirm, confirmDialog } = useConfirm();
  const summary = useAsync(() => marketCompleteAdmin.paymentsSummary(), []);
  const list = useAsync(() => marketCompleteAdmin.paymentInvoices({ group, page, limit: 20 }), [group, page]);

  const reloadAll = () => {
    summary.reload();
    list.reload();
  };
  const run = async (key: string, fn: () => Promise<unknown>, ok: string) => {
    setBusy(key);
    try {
      await fn();
      toast.success(ok);
      setOpen(null);
      reloadAll();
    } catch (err) {
      toast.error(apiErrorText(err));
    } finally {
      setBusy(null);
    }
  };

  const rejectReceipt = async (r: PaymentInvoiceRow) => {
    const { confirmed, reason } = await confirm({ title: "رفض الإيصال؟", description: "العميل بيتبلّغ بالسبب وبيقدر يدفع تاني.", confirmLabel: "رفض", tone: "destructive", reasonRequired: true, reasonLabel: "سبب الرفض" });
    if (confirmed && reason?.trim()) void run(r.id, () => marketCompleteAdmin.rejectPayment(r.id, reason.trim()), "الإيصال اترفض");
  };

  const s = summary.data;
  return (
    <div className="space-y-6">
      {confirmDialog}
      <PageHeader
        title="مدفوعات السوق المُدار"
        description="العميل بيدفع لمونترا من المحادثة، ومونترا بتأكد التحويل وتحتجز الفلوس لحد الاستلام، وبعدها بتتحوّل للتاجر (بعد عمولة مونترا لو مفعّلة) أو بتتردّ للعميل لو فيه شكوى."
      />
      {s ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <StatCard label="تحويلات بانتظار التأكيد" value={s.awaitingConfirmation} tone={s.awaitingConfirmation ? "warning" : "neutral"} />
          <StatCard label="شكاوى مفتوحة" value={s.disputes} tone={s.disputes ? "danger" : "neutral"} />
          <StatCard label="محتجز عند مونترا" value={Object.entries(s.heldByCurrency).map(([c, v]) => <Money key={c} amount={v} />)} />
          <StatCard label="عمولة السوق المُدار" value={`${s.commissionPercent}%`} hint={s.paymentEnabled ? "الدفع داخل المحادثة مفعّل" : "الدفع داخل المحادثة مقفول"} />
        </div>
      ) : null}
      <FilterTabs value={group} onChange={(g) => { setGroup(g); setPage(1); setOpen(null); }} options={GROUPS} />
      {list.loading ? <LoadingState /> : list.error ? <ErrorState error={list.error} /> : (
        <Section title={`الفواتير (${list.data!.total})`}>
          <ResponsiveTable
            data={list.data!.items}
            getRowKey={(r) => r.id}
            onRowClick={setOpen}
            empty={<EmptyState title="مفيش حاجة هنا" description="الفواتير بتظهر هنا لما العميل يحوّل أو يشتكي." />}
            columns={[
              { key: "ref", header: "الفاتورة", mobile: "title", cell: (r) => `${r.reference} · ${r.requestTitle}` },
              { key: "status", header: "الحالة", mobile: "badge", cell: (r) => <StatusBadge status={r.status} label={STATUS_AR[r.status] ?? r.status} tone={r.status === "DISPUTED" ? "danger" : r.status === "AWAITING_CONFIRMATION" ? "warning" : "neutral"} /> },
              { key: "customer", header: "العميل", cell: (r) => r.customer.name ?? r.customer.phone ?? r.customer.id },
              { key: "trader", header: "التاجر", cell: (r) => r.trader.companyName ?? "—" },
              { key: "pay", header: "المطلوب من العميل", cell: (r) => <Money amount={r.payableTotal} decimals={2} /> },
              { key: "trd", header: "للتاجر", cell: (r) => <Money amount={r.traderTotal} decimals={2} /> },
              { key: "when", header: "آخر تحديث", mobile: "subtitle", cell: (r) => <DateText value={r.paidAt ?? r.createdAt} /> },
            ]}
          />
          <Pagination page={list.data!.page} total={list.data!.total} pageSize={list.data!.limit} onPageChange={setPage} />
        </Section>
      )}
      {open ? <Detail row={open} busy={busy} onClose={() => setOpen(null)} onReject={() => void rejectReceipt(open)} onConfirm={() => void run(open.id, () => marketCompleteAdmin.confirmPayment(open.id), "الدفع اتأكد والفلوس محتجزة")} onResolve={(body) => run(open.id, () => marketCompleteAdmin.resolvePayment(open.id, body), "القرار اتنفّذ")} /> : null}
    </div>
  );
}

function Detail({ row, busy, onClose, onConfirm, onReject, onResolve }: { row: PaymentInvoiceRow; busy: string | null; onClose: () => void; onConfirm: () => void; onReject: () => void; onResolve: (b: { resolution: "RELEASE" | "REFUND" | "PARTIAL"; traderAmount?: number; note: string }) => Promise<void> }) {
  const [resolution, setResolution] = useState<"RELEASE" | "REFUND" | "PARTIAL">("RELEASE");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const working = busy === row.id;
  const canResolve = ["PAID", "SHIPPED", "RECEIVED", "DISPUTED"].includes(row.status);
  return (
    <Section title={`فاتورة ${row.reference}`}>
      <InfoList>
        <InfoRow label="الطلب" value={<Link className="underline" href={`/dashboard/market-chat`}>{row.requestReference} · {row.requestTitle}</Link>} />
        <InfoRow label="العميل" value={`${row.customer.name ?? "—"}${row.customer.phone ? ` (${row.customer.phone})` : ""}`} />
        <InfoRow label="التاجر" value={row.trader.companyName ?? "—"} />
        <InfoRow label="الأصناف" value={<Money amount={row.goodsSubtotal} decimals={2} />} />
        <InfoRow label="التوصيل" value={<Money amount={row.deliveryFee} decimals={2} />} />
        <InfoRow label={`رسوم مونترا (${row.commissionPercent}%)`} value={<Money amount={row.serviceFee} decimals={2} />} />
        <InfoRow label="العميل دفع" value={<Money amount={row.payableTotal} decimals={2} />} />
        <InfoRow label="للتاجر" value={<Money amount={row.traderTotal} decimals={2} />} />
        {row.deliveryAddress ? <InfoRow label="عنوان التسليم" value={row.deliveryAddress} /> : null}
        {row.payment?.referenceCode ? <InfoRow label="مرجع الدفع" value={row.payment.referenceCode} /> : null}
        {row.disputeReason ? <InfoRow label="سبب الشكوى" value={row.disputeReason} /> : null}
        {["RELEASED", "REFUNDED", "SPLIT"].includes(row.status) ? (
          <>
            <InfoRow label="اتحوّل للتاجر" value={<Money amount={row.settledToTrader} decimals={2} />} />
            <InfoRow label="مستحقات مونترا" value={<Money amount={row.platformDues} decimals={2} />} />
            <InfoRow label="اتردّ للعميل" value={<Money amount={row.refundAmount} decimals={2} />} />
          </>
        ) : null}
      </InfoList>
      {row.payment?.receiptUrl ? (
        <a className="mt-3 inline-flex items-center gap-2 text-sm underline" href={row.payment.receiptUrl} target="_blank" rel="noreferrer">
          <ExternalLink aria-hidden className="size-4" />فتح إيصال التحويل
        </a>
      ) : null}
      <div className="mt-4 flex flex-wrap gap-2">
        {row.status === "AWAITING_CONFIRMATION" ? (
          <>
            <Button size="sm" variant="success" disabled={working} onClick={onConfirm}>{working ? <Loader2 className="animate-spin" aria-hidden /> : <CheckCircle2 aria-hidden />}تأكيد التحويل</Button>
            <Button size="sm" variant="destructive" disabled={working} onClick={onReject}><XCircle aria-hidden />رفض الإيصال</Button>
          </>
        ) : null}
        <Button size="sm" variant="ghost" onClick={onClose}>إغلاق</Button>
      </div>
      {canResolve ? (
        <div className="mt-4 space-y-3 rounded-lg border p-4">
          <p className="text-sm font-semibold">قرار مونترا</p>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(RESOLUTION_AR) as Array<keyof typeof RESOLUTION_AR>).map((k) => (
              <Button key={k} size="sm" variant={resolution === k ? "default" : "outline"} onClick={() => setResolution(k)}>{RESOLUTION_AR[k]}</Button>
            ))}
          </div>
          {resolution === "PARTIAL" ? (
            <div className="space-y-1">
              <Label htmlFor="traderAmount">اللي يتحوّل للتاجر (أقل من {row.traderTotal})</Label>
              <Input id="traderAmount" inputMode="decimal" dir="ltr" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </div>
          ) : null}
          <div className="space-y-1">
            <Label htmlFor="resolveNote">سبب القرار (بيتسجّل)</Label>
            <Textarea id="resolveNote" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
          <Button size="sm" disabled={working || note.trim().length < 3 || (resolution === "PARTIAL" && !(Number(amount) > 0))} onClick={() => void onResolve({ resolution, traderAmount: resolution === "PARTIAL" ? Number(amount) : undefined, note: note.trim() })}>
            {working ? <Loader2 className="animate-spin" aria-hidden /> : null}تنفيذ القرار
          </Button>
        </div>
      ) : null}
    </Section>
  );
}
