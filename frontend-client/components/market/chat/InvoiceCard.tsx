"use client";

/**
 * The invoice a trader sent in the chat, as the CUSTOMER reads it: lines, totals, validity and the pay flow.
 * Payment always goes to Montra (wallet, or a bank / InstaPay transfer with its receipt) and Montra confirms it;
 * the trader is never paid directly. After shipping the customer confirms receipt or opens a dispute.
 * The card re-reads the invoice whenever the chat gets a new message (every state change posts one).
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { FileText, Loader2 } from "lucide-react";
import { apiClient } from "@/lib/api/client";
import { cn } from "@/lib/utils";
import { dateOf, INVOICE_STATUS_AR, money, type CustomerInvoice } from "@/lib/market-chat/invoice";

const COPY = {
  title: "فاتورة",
  revised: "فاتورة معدّلة",
  qty: "الكمية",
  goods: "إجمالي الأصناف",
  delivery: "التوصيل",
  fee: "رسوم خدمة مونترا",
  total: "الإجمالي المطلوب",
  valid: "سارية لحد",
  pickup: "استلام من المكان",
  days: "مدة التجهيز بالأيام",
  pay: "ادفع الفاتورة",
  payNote: "الدفع بيتم لمونترا، وبتحتفظ بالمبلغ لحد ما تستلم. التاجر مابيستلمش فلوس كاش منك.",
  wallet: "ادفع من المحفظة",
  walletLow: "رصيد المحفظة مش كافي",
  transfer: "حوّل على حساب مونترا وارفع الإيصال",
  address: "عنوان التسليم",
  addressPh: "المحافظة، المنطقة، الشارع، رقم المبنى",
  receipt: "ارفع إيصال التحويل",
  send: "ابعت الإيصال",
  sent: "الإيصال اتبعت. مونترا هتأكد الدفع وتبلغك هنا.",
  confirmRecv: "استلمت الطلب",
  dispute: "في مشكلة",
  reason: "اشرح المشكلة",
  reasonSend: "ابعت الشكوى لمونترا",
  cancel: "رجوع",
  rejected: "مونترا رفضت الإيصال",
  shipped: "اتشحنت",
  autoRecv: "هيتأكد الاستلام تلقائي يوم",
  failed: "تعذّر تنفيذ العملية",
  needAddress: "اكتب عنوان التسليم",
  needReceipt: "ارفع صورة الإيصال الأول",
};

const BANK_LABELS: Record<string, string> = { bankName: "البنك", accountName: "اسم الحساب", accountNumber: "رقم الحساب", iban: "IBAN", instapay: "إنستا باي" };

function Row({ k, v, strong }: { k: string; v: string; strong?: boolean }) {
  return (
    <div className={cn("flex items-center justify-between gap-3 text-sm", strong && "font-bold")}>
      <span className={strong ? "" : "text-muted-foreground"}>{k}</span>
      <span dir="ltr" className="tabular-nums">{v}</span>
    </div>
  );
}

export function InvoiceCard({ invoiceId, refreshKey }: { invoiceId: string; refreshKey: number }) {
  const [inv, setInv] = useState<CustomerInvoice | null>(null);
  const [mode, setMode] = useState<"none" | "pay" | "dispute">("none");
  const [address, setAddress] = useState("");
  const [reason, setReason] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try {
      setInv(await apiClient.marketInvoices.get(invoiceId));
    } catch {
      /* the card keeps what it had */
    }
  }, [invoiceId]);
  useEffect(() => {
    let live = true;
    apiClient.marketInvoices.get(invoiceId).then((v) => live && setInv(v)).catch(() => undefined);
    return () => {
      live = false;
    };
  }, [invoiceId, refreshKey]);

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
      setMode("none");
      await load();
    } catch (e) {
      const msg = (e as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(msg || COPY.failed);
    } finally {
      setBusy(false);
    }
  };

  if (!inv) return <li className="flex justify-center"><Loader2 aria-hidden className="size-5 animate-spin text-muted-foreground" /></li>;
  const bank = inv.payment?.bankDetails;
  const needsAddress = inv.fulfilment === "DELIVERY";

  return (
    <li className="flex justify-center">
      <article className="w-full max-w-[95%] rounded-lg border-[1.5px] border-border-strong bg-card p-4 shadow-1" aria-label={COPY.title}>
        <header className="mb-3 flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-bold">
            <FileText aria-hidden className="size-4" strokeWidth={1.75} />
            {inv.revises ? COPY.revised : COPY.title} {inv.reference}
          </h3>
          <span className="rounded-md bg-muted px-2 py-1 text-xs font-semibold">{INVOICE_STATUS_AR[inv.status]}</span>
        </header>
        <ul className="mb-3 flex flex-col gap-2 border-b border-border pb-3">
          {inv.lines.map((l, i) => (
            <li key={i} className="flex items-start justify-between gap-3 text-sm">
              <span dir="auto" className="min-w-0 flex-1 break-words">{l.name} <span className="text-muted-foreground">× {l.qty}</span></span>
              <span dir="ltr" className="tabular-nums">{money(l.total, inv.currency)}</span>
            </li>
          ))}
        </ul>
        <div className="flex flex-col gap-1">
          <Row k={COPY.goods} v={money(inv.goodsSubtotal, inv.currency)} />
          {inv.deliveryFee > 0 ? <Row k={COPY.delivery} v={money(inv.deliveryFee, inv.currency)} /> : null}
          {inv.serviceFee > 0 ? <Row k={COPY.fee} v={money(inv.serviceFee, inv.currency)} /> : null}
          <Row k={COPY.total} v={money(inv.total, inv.currency)} strong />
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          {inv.fulfilment === "PICKUP" ? COPY.pickup : COPY.delivery}
          {inv.deliveryDays !== null ? ` · ${COPY.days}: ${inv.deliveryDays}` : ""}
          {inv.status === "OPEN" ? ` · ${COPY.valid} ${dateOf(inv.validUntil)}` : ""}
        </p>
        {inv.terms ? <p dir="auto" className="mt-2 whitespace-pre-wrap break-words text-xs text-muted-foreground">{inv.terms}</p> : null}
        {inv.paymentRejectedReason ? <p role="alert" className="mt-3 rounded-md bg-muted px-3 py-2 text-xs text-destructive">{COPY.rejected}: {inv.paymentRejectedReason}</p> : null}
        {inv.status === "SHIPPED" && inv.autoReceiptAt ? <p className="mt-3 text-xs text-muted-foreground">{COPY.autoRecv} {dateOf(inv.autoReceiptAt)}</p> : null}
        {inv.shipNote ? <p dir="auto" className="mt-2 text-xs text-muted-foreground">{COPY.shipped}: {inv.shipNote}</p> : null}
        {inv.status === "AWAITING_CONFIRMATION" ? <p className="mt-3 text-xs text-muted-foreground">{COPY.sent}</p> : null}

        {mode === "none" ? (
          <div className="mt-3 flex flex-wrap gap-2">
            {inv.can.pay ? (
              <button type="button" onClick={() => setMode("pay")} className="focus-ring press min-h-11 rounded-md bg-action px-4 text-sm font-semibold text-action-foreground">{COPY.pay}</button>
            ) : null}
            {inv.can.confirmReceipt ? (
              <button type="button" disabled={busy} onClick={() => void run(() => apiClient.marketInvoices.confirmReceipt(inv.id))} className="focus-ring press min-h-11 rounded-md bg-action px-4 text-sm font-semibold text-action-foreground disabled:opacity-50">{COPY.confirmRecv}</button>
            ) : null}
            {inv.can.dispute ? (
              <button type="button" onClick={() => setMode("dispute")} className="focus-ring press min-h-11 rounded-md border-[1.5px] border-border-strong bg-card px-4 text-sm font-semibold">{COPY.dispute}</button>
            ) : null}
          </div>
        ) : null}

        {mode === "pay" ? (
          <div className="mt-3 flex flex-col gap-3 border-t border-border pt-3">
            <p className="text-xs text-muted-foreground">{COPY.payNote}</p>
            {needsAddress ? (
              <label className="flex flex-col gap-1 text-sm">
                <span className="font-semibold">{COPY.address}</span>
                <textarea value={address} onChange={(e) => setAddress(e.target.value)} rows={2} maxLength={400} dir="auto" placeholder={COPY.addressPh} className="focus-ring rounded-md border-[1.5px] border-border-strong bg-card px-3 py-3 text-sm" />
              </label>
            ) : null}
            <button
              type="button"
              disabled={busy || !inv.payment?.walletOk}
              onClick={() => {
                if (needsAddress && !address.trim()) return void toast.error(COPY.needAddress);
                void run(() => apiClient.marketInvoices.payWallet(inv.id, address.trim() || undefined));
              }}
              className="focus-ring press min-h-11 rounded-md bg-action px-4 text-sm font-semibold text-action-foreground disabled:opacity-50"
            >
              {COPY.wallet}{inv.payment ? ` (${money(inv.payment.walletBalance, inv.currency)})` : ""}
            </button>
            {inv.payment && !inv.payment.walletOk ? <p className="text-xs text-muted-foreground">{COPY.walletLow}</p> : null}
            <div className="flex flex-col gap-2 rounded-md bg-muted p-3 text-sm">
              <p className="font-semibold">{COPY.transfer}</p>
              {bank ? (
                <dl className="flex flex-col gap-1 text-xs">
                  {Object.keys(BANK_LABELS).map((k) => {
                    const v = (bank as Record<string, string | undefined>)[k];
                    return v ? (
                      <div key={k} className="flex justify-between gap-3"><dt className="text-muted-foreground">{BANK_LABELS[k]}</dt><dd dir="ltr" className="break-all">{v}</dd></div>
                    ) : null;
                  })}
                  {bank.notes ? <p className="mt-1 text-muted-foreground">{bank.notes}</p> : null}
                </dl>
              ) : null}
              <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
              <button type="button" onClick={() => fileRef.current?.click()} className="focus-ring press min-h-11 rounded-md border-[1.5px] border-border-strong bg-card px-4 text-sm font-semibold">
                {file ? file.name : COPY.receipt}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  if (!file) return void toast.error(COPY.needReceipt);
                  if (needsAddress && !address.trim()) return void toast.error(COPY.needAddress);
                  void run(async () => {
                    const { url } = await apiClient.uploadReceipt(file);
                    await apiClient.marketInvoices.submitReceipt(inv.id, url, address.trim() || undefined);
                  });
                }}
                className="focus-ring press min-h-11 rounded-md bg-action px-4 text-sm font-semibold text-action-foreground disabled:opacity-50"
              >
                {busy ? <Loader2 aria-hidden className="mx-auto size-5 animate-spin" /> : COPY.send}
              </button>
            </div>
            <button type="button" onClick={() => setMode("none")} className="focus-ring min-h-11 text-sm font-semibold text-action-text">{COPY.cancel}</button>
          </div>
        ) : null}

        {mode === "dispute" ? (
          <div className="mt-3 flex flex-col gap-3 border-t border-border pt-3">
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-semibold">{COPY.reason}</span>
              <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} maxLength={1000} dir="auto" className="focus-ring rounded-md border-[1.5px] border-border-strong bg-card px-3 py-3 text-sm" />
            </label>
            <div className="flex gap-2">
              <button type="button" disabled={busy || reason.trim().length < 3} onClick={() => void run(() => apiClient.marketInvoices.dispute(inv.id, reason.trim()))} className="focus-ring press min-h-11 rounded-md bg-action px-4 text-sm font-semibold text-action-foreground disabled:opacity-50">{COPY.reasonSend}</button>
              <button type="button" onClick={() => setMode("none")} className="focus-ring min-h-11 px-3 text-sm font-semibold text-action-text">{COPY.cancel}</button>
            </div>
          </div>
        ) : null}
      </article>
    </li>
  );
}
