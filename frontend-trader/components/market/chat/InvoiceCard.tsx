"use client";

/**
 * The trader's side of a chat invoice: the composer (lines, delivery fee, terms, validity) and the card with its
 * actions (withdraw while unpaid, ship once Montra confirmed the payment). The customer pays Montra, not the trader,
 * so until Montra confirms the card says «بانتظار تأكيد مونترا» and never «مدفوعة». The trader only ever sees his own
 * price: no Montra fee and no customer total.
 */
import * as React from "react";
import { toast } from "react-hot-toast";
import { FilePlus2, FileText, Loader2, Plus, Trash2 } from "lucide-react";
import { apiClient } from "@/lib/api/client";
import { cn } from "@/lib/utils";
import { dateOf, INVOICE_STATUS_AR, money, type InvoiceStatus, type TraderInvoice } from "@/lib/market-chat/invoice";

const COPY = {
  title: "فاتورة",
  revised: "فاتورة معدّلة",
  open: "أرسل فاتورة",
  item: "الصنف",
  qty: "الكمية",
  price: "سعر الوحدة",
  addLine: "إضافة صنف",
  removeLine: "حذف الصنف",
  deliveryFee: "رسوم التوصيل",
  fulfilment: "التسليم",
  delivery: "توصيل",
  pickup: "استلام من المكان",
  days: "مدة التجهيز (بالأيام)",
  terms: "شروط التسليم والدفع (اختياري)",
  valid: "الفاتورة سارية (أيام)",
  goods: "إجمالي الأصناف",
  total: "إجمالي الفاتورة",
  send: "أرسل الفاتورة إلى العميل",
  note: "إذا كانت هناك فاتورة مفتوحة لم تُدفع بعد، تحلّ الجديدة محلها. يدفع العميل لمونترا، وتستلم مستحقاتك بعد تأكيد الاستلام.",
  cancel: "إلغاء",
  failed: "تعذّر تنفيذ العملية",
  badLines: "اكتب صنفًا واحدًا على الأقل بكمية وسعر",
  withdraw: "اسحب الفاتورة",
  ship: "تم الشحن / جاهز للاستلام",
  shipNote: "ملاحظة الشحن (اختياري)",
  shipSend: "تأكيد الشحن",
  awaiting: "حوّل العميل المبلغ. انتظر تأكيد مونترا قبل أن تجهّز الطلب.",
  paidNote: "أكّدت مونترا الدفع. جهّز الطلب واشحنه.",
  address: "عنوان التسليم",
  autoRecv: "يتأكد الاستلام تلقائيًّا يوم",
  netToYou: "مستحقك",
  releaseAt: "يُحوَّل إليك بعد",
  dispute: "فتح العميل شكوى لدى مونترا",
  refunded: "أعادت مونترا المبلغ إلى العميل",
};

function Row({ k, v, strong }: { k: string; v: string; strong?: boolean }) {
  return (
    <div className={cn("flex items-center justify-between gap-3 text-sm", strong && "font-bold")}>
      <span className={strong ? "" : "text-muted-foreground"}>{k}</span>
      <span dir="ltr" className="tabular-nums">{v}</span>
    </div>
  );
}

const field = "focus-ring min-h-11 w-full rounded-md border-[1.5px] border-border-strong bg-card px-3 text-sm";
const btn = "focus-ring min-h-11 rounded-md px-4 text-sm font-semibold disabled:opacity-50";

function errMsg(e: unknown): string {
  return (e as { response?: { data?: { message?: string } } })?.response?.data?.message || COPY.failed;
}

interface DraftLine { name: string; qty: string; unitPrice: string }

export function InvoiceComposer({ threadId }: { threadId: string }) {
  const [open, setOpen] = React.useState(false);
  const [lines, setLines] = React.useState<DraftLine[]>([{ name: "", qty: "1", unitPrice: "" }]);
  const [deliveryFee, setDeliveryFee] = React.useState("");
  const [fulfilment, setFulfilment] = React.useState<"DELIVERY" | "PICKUP">("DELIVERY");
  const [deliveryDays, setDeliveryDays] = React.useState("");
  const [terms, setTerms] = React.useState("");
  const [validDays, setValidDays] = React.useState("3");
  const [busy, setBusy] = React.useState(false);

  const parsed = lines
    .map((l) => ({ name: l.name.trim(), qty: Number(l.qty), unitPrice: Number(l.unitPrice) }))
    .filter((l) => l.name && l.qty > 0 && l.unitPrice > 0);
  const subtotal = parsed.reduce((a, l) => a + Math.round(l.qty * l.unitPrice * 100) / 100, 0);
  const fee = Math.max(0, Number(deliveryFee) || 0);

  const set = (i: number, patch: Partial<DraftLine>) => setLines((cur) => cur.map((l, j) => (j === i ? { ...l, ...patch } : l)));

  const submit = async () => {
    if (parsed.length === 0) return void toast.error(COPY.badLines);
    setBusy(true);
    try {
      await apiClient.marketInvoices.issue(threadId, {
        lines: parsed,
        deliveryFee: fee || undefined,
        fulfilment,
        deliveryDays: deliveryDays ? Number(deliveryDays) : undefined,
        terms: terms.trim() || undefined,
        validDays: Number(validDays) || undefined,
      });
      setOpen(false);
      setLines([{ name: "", qty: "1", unitPrice: "" }]);
      setDeliveryFee("");
      setTerms("");
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className={cn(btn, "flex items-center justify-center gap-2 border-[1.5px] border-border-strong bg-card text-foreground")}>
        <FilePlus2 aria-hidden className="size-4" strokeWidth={1.75} />
        {COPY.open}
      </button>
    );
  }
  return (
    <div className="flex flex-col gap-3 rounded-lg border-[1.5px] border-border-strong bg-card p-4">
      <p className="text-xs text-muted-foreground">{COPY.note}</p>
      {lines.map((l, i) => (
        <div key={i} className="grid grid-cols-[1fr_5rem_6rem_auto] items-end gap-2">
          <input aria-label={COPY.item} placeholder={COPY.item} value={l.name} maxLength={160} dir="auto" onChange={(e) => set(i, { name: e.target.value })} className={field} />
          <input aria-label={COPY.qty} placeholder={COPY.qty} inputMode="decimal" value={l.qty} dir="ltr" onChange={(e) => set(i, { qty: e.target.value })} className={field} />
          <input aria-label={COPY.price} placeholder={COPY.price} inputMode="decimal" value={l.unitPrice} dir="ltr" onChange={(e) => set(i, { unitPrice: e.target.value })} className={field} />
          <button type="button" aria-label={COPY.removeLine} disabled={lines.length === 1} onClick={() => setLines((c) => c.filter((_, j) => j !== i))} className="focus-ring grid size-11 place-items-center rounded-md text-muted-foreground disabled:opacity-40">
            <Trash2 aria-hidden className="size-4" strokeWidth={1.75} />
          </button>
        </div>
      ))}
      <button type="button" onClick={() => setLines((c) => [...c, { name: "", qty: "1", unitPrice: "" }].slice(0, 30))} className={cn(btn, "flex items-center justify-center gap-2 text-action-text")}>
        <Plus aria-hidden className="size-4" />
        {COPY.addLine}
      </button>
      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1 text-sm"><span className="font-semibold">{COPY.deliveryFee}</span><input inputMode="decimal" dir="ltr" value={deliveryFee} onChange={(e) => setDeliveryFee(e.target.value)} className={field} /></label>
        <label className="flex flex-col gap-1 text-sm"><span className="font-semibold">{COPY.fulfilment}</span>
          <select value={fulfilment} onChange={(e) => setFulfilment(e.target.value as "DELIVERY" | "PICKUP")} className={field}>
            <option value="DELIVERY">{COPY.delivery}</option>
            <option value="PICKUP">{COPY.pickup}</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm"><span className="font-semibold">{COPY.days}</span><input inputMode="numeric" dir="ltr" value={deliveryDays} onChange={(e) => setDeliveryDays(e.target.value)} className={field} /></label>
        <label className="flex flex-col gap-1 text-sm"><span className="font-semibold">{COPY.valid}</span><input inputMode="numeric" dir="ltr" value={validDays} onChange={(e) => setValidDays(e.target.value)} className={field} /></label>
      </div>
      <label className="flex flex-col gap-1 text-sm"><span className="font-semibold">{COPY.terms}</span><textarea rows={2} value={terms} maxLength={600} dir="auto" onChange={(e) => setTerms(e.target.value)} className="focus-ring rounded-md border-[1.5px] border-border-strong bg-card px-3 py-3 text-sm" /></label>
      <div className="flex flex-col gap-1 border-t border-border pt-3">
        <Row k={COPY.goods} v={money(subtotal)} />
        {fee > 0 ? <Row k={COPY.deliveryFee} v={money(fee)} /> : null}
        <Row k={COPY.total} v={money(subtotal + fee)} strong />
      </div>
      <div className="flex gap-2">
        <button type="button" disabled={busy || parsed.length === 0} onClick={() => void submit()} className={cn(btn, "bg-action text-action-foreground")}>
          {busy ? <Loader2 aria-hidden className="mx-auto size-5 animate-spin" /> : COPY.send}
        </button>
        <button type="button" onClick={() => setOpen(false)} className={cn(btn, "text-action-text")}>{COPY.cancel}</button>
      </div>
    </div>
  );
}

const LIVE: InvoiceStatus[] = ["OPEN", "AWAITING_CONFIRMATION", "PAID", "SHIPPED"];

export function InvoiceCard({ invoiceId, refreshKey }: { invoiceId: string; refreshKey: number }) {
  const [inv, setInv] = React.useState<TraderInvoice | null>(null);
  const [shipping, setShipping] = React.useState(false);
  const [note, setNote] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  const load = React.useCallback(async () => {
    try {
      setInv(await apiClient.marketInvoices.get(invoiceId));
    } catch {
      /* keep what we had */
    }
  }, [invoiceId]);
  React.useEffect(() => {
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
      setShipping(false);
      await load();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  if (!inv) return <li className="flex justify-center"><Loader2 aria-hidden className="size-5 animate-spin text-muted-foreground" /></li>;
  const label = inv.awaitingMontra ? "بانتظار تأكيد مونترا" : INVOICE_STATUS_AR[inv.status];

  return (
    <li className="flex justify-center">
      <article className={cn("w-full max-w-[95%] rounded-lg border-[1.5px] bg-card p-4 shadow-1", LIVE.includes(inv.status) ? "border-border-strong" : "border-border")} aria-label={COPY.title}>
        <header className="mb-3 flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-bold">
            <FileText aria-hidden className="size-4" strokeWidth={1.75} />
            {inv.revises ? COPY.revised : COPY.title} {inv.reference}
          </h3>
          <span className="rounded-md bg-muted px-2 py-1 text-xs font-semibold">{label}</span>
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
          {inv.deliveryFee > 0 ? <Row k={COPY.deliveryFee} v={money(inv.deliveryFee, inv.currency)} /> : null}
          <Row k={COPY.total} v={money(inv.total, inv.currency)} strong />
        </div>
        {inv.status === "OPEN" ? <p className="mt-3 text-xs text-muted-foreground">{dateOf(inv.validUntil)}</p> : null}
        {inv.awaitingMontra ? <p className="mt-3 rounded-md bg-muted px-3 py-2 text-xs">{COPY.awaiting}</p> : null}
        {inv.status === "PAID" ? <p className="mt-3 rounded-md bg-muted px-3 py-2 text-xs">{COPY.paidNote}</p> : null}
        {inv.deliveryAddress ? <p dir="auto" className="mt-3 whitespace-pre-wrap break-words text-sm"><span className="font-semibold">{COPY.address}: </span>{inv.deliveryAddress}</p> : null}
        {inv.status === "SHIPPED" && inv.autoReceiptAt ? <p className="mt-3 text-xs text-muted-foreground">{COPY.autoRecv} {dateOf(inv.autoReceiptAt)}</p> : null}
        {inv.status === "RECEIVED" && inv.releaseAt ? <p className="mt-3 text-xs text-muted-foreground">{COPY.releaseAt} {dateOf(inv.releaseAt)}</p> : null}
        {inv.status === "DISPUTED" ? <p className="mt-3 text-xs text-destructive">{COPY.dispute}</p> : null}
        {inv.status === "REFUNDED" ? <p className="mt-3 text-xs text-muted-foreground">{COPY.refunded}</p> : null}
        {["RELEASED", "SPLIT"].includes(inv.status) ? <Row k={COPY.netToYou} v={money(inv.netToTrader, inv.currency)} strong /> : null}

        {inv.can.withdraw || inv.can.ship ? (
          <div className="mt-3 flex flex-col gap-3">
            {!shipping ? (
              <div className="flex flex-wrap gap-2">
                {inv.can.ship ? <button type="button" onClick={() => setShipping(true)} className={cn(btn, "bg-action text-action-foreground")}>{COPY.ship}</button> : null}
                {inv.can.withdraw ? <button type="button" disabled={busy} onClick={() => void run(() => apiClient.marketInvoices.withdraw(inv.id))} className={cn(btn, "border-[1.5px] border-border-strong bg-card")}>{COPY.withdraw}</button> : null}
              </div>
            ) : (
              <div className="flex flex-col gap-3 border-t border-border pt-3">
                <label className="flex flex-col gap-1 text-sm"><span className="font-semibold">{COPY.shipNote}</span><textarea rows={2} value={note} maxLength={400} dir="auto" onChange={(e) => setNote(e.target.value)} className="focus-ring rounded-md border-[1.5px] border-border-strong bg-card px-3 py-3 text-sm" /></label>
                <div className="flex gap-2">
                  <button type="button" disabled={busy} onClick={() => void run(() => apiClient.marketInvoices.ship(inv.id, { note: note.trim() || undefined }))} className={cn(btn, "bg-action text-action-foreground")}>{COPY.shipSend}</button>
                  <button type="button" onClick={() => setShipping(false)} className={cn(btn, "text-action-text")}>{COPY.cancel}</button>
                </div>
              </div>
            )}
          </div>
        ) : null}
      </article>
    </li>
  );
}
