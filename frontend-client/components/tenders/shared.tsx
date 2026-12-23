"use client";

import { useRef, useState, useMemo } from "react";
import { FileText, Loader2, Paperclip, Upload, Wallet, Landmark, X } from "lucide-react";
import { toast } from "sonner";
import { StatusBadge, type StatusTone } from "@/components/v2/StatusBadge";
import { apiError, useMarket } from "@/components/market/shared";
import { apiClient } from "@/lib/api/client";
import { tendersApi } from "@/lib/tenders/api";
import { tenderCounts } from "@/lib/tenders/counts";
import type { BankDetails, PayMethod, TenderFile, TenderPayment, TenderService, TenderStatus } from "@/lib/tenders/types";
import { useServiceLabel } from "@/lib/tenders/services";

export { apiError };

/** Copy helpers for tenders, on top of the market ones (L, money, name, ago). */
export function useTenders() {
  const m = useMarket();
  const { L, ar } = m;
  // Category names from GET /service-categories; SUPPLY / OTHER / legacy values have fixed labels.
  const serviceLabel: (s: TenderService) => string = useServiceLabel();
  // The month by name («22 ديسمبر 2026»), as the apps write it.
  const day = (iso: string) => new Intl.DateTimeFormat(ar ? "ar-EG-u-nu-latn" : "en-GB", { day: "numeric", month: "long", year: "numeric" }).format(new Date(iso));
  const date = (iso: string | null | undefined) =>
    iso
      ? new Intl.DateTimeFormat(ar ? "ar-EG-u-nu-latn" : "en-GB", { day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(iso))
      : "—";
  const n = useMemo(() => tenderCounts(ar), [ar]);
  const left = (iso: string) => {
    const ms = new Date(iso).getTime() - Date.now();
    if (ms <= 0) return L("انتهى الموعد", "Deadline passed");
    const h = Math.floor(ms / 3_600_000);
    return h < 48 ? n.hoursLeft(Math.max(1, h)) : n.daysLeft(Math.floor(h / 24));
  };
  return { ...m, serviceLabel, date, day, left, n };
}

export const TENDER_STATUS: Record<TenderStatus, [ar: string, en: string, tone: StatusTone]> = {
  DRAFT: ["مسودة", "Draft", "neutral"],
  PENDING_PAYMENT: ["بانتظار الدفع", "Awaiting payment", "signal-soft"],
  OPEN: ["تستقبل العروض", "Receiving bids", "success"],
  CLOSED: ["مغلقة، العروض ظاهرة", "Closed, bids open", "verified"],
  AWARDED: ["تمت الترسية", "Awarded", "verified"],
  CANCELLED: ["ملغاة", "Cancelled", "neutral"],
  EXPIRED_NO_BIDS: ["انتهت دون عروض", "Ended without bids", "neutral"],
};

export function TenderStatusBadge({ status }: { status: TenderStatus }) {
  const { L } = useMarket();
  const [ar, en, tone] = TENDER_STATUS[status];
  return <StatusBadge tone={tone}>{L(ar, en)}</StatusBadge>;
}

export function ServiceChips({ services }: { services: TenderService[] }) {
  const { serviceLabel } = useTenders();
  return (
    <span className="flex flex-wrap gap-2">
      {services.map((s) => (
        <StatusBadge key={s} tone="neutral">
          {serviceLabel(s)}
        </StatusBadge>
      ))}
    </span>
  );
}

const kb = (n: number) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

/** Private files: each click asks the API for a 5-minute signed link. */
export function FileList({ files }: { files: TenderFile[] }) {
  const { L } = useMarket();
  const [busy, setBusy] = useState<string | null>(null);
  if (!files.length) return null;
  const open = async (f: TenderFile) => {
    setBusy(f.url);
    try {
      const { url } = await tendersApi.fileLink(f.url);
      window.open(url, "_blank", "noopener");
    } catch (err) {
      toast.error(apiError(err, L("تعذّر فتح الملف", "Could not open the file")));
    } finally {
      setBusy(null);
    }
  };
  return (
    <ul className="m-0 flex list-none flex-col p-0">
      {files.map((f) => (
        <li key={f.url}>
          <button type="button" onClick={() => void open(f)} className="focus-ring flex min-h-11 max-w-full items-center gap-2 rounded-xs text-sm font-medium text-action-text">
            {busy === f.url ? <Loader2 aria-hidden className="size-5 animate-spin" /> : <FileText aria-hidden className="size-5" strokeWidth={1.75} />}
            <span className="truncate">{f.name}</span>
            <span dir="ltr" className="shrink-0 text-xs font-normal tabular text-muted-foreground">{kb(f.size)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Upload any common document/drawing/image (server checks type and size). */
export function AttachmentsInput({ value, onChange, max = 15 }: { value: TenderFile[]; onChange: (f: TenderFile[]) => void; max?: number }) {
  const { L } = useMarket();
  const ref = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const pick = async (list: FileList | null) => {
    if (!list?.length) return;
    setUploading(true);
    const added: TenderFile[] = [];
    try {
      for (const file of Array.from(list).slice(0, Math.max(0, max - value.length))) {
        added.push(await tendersApi.upload(file));
      }
    } catch (err) {
      toast.error(apiError(err, L("تعذّر رفع الملف", "Upload failed")));
    } finally {
      setUploading(false);
      onChange([...value, ...added]);
      if (ref.current) ref.current.value = "";
    }
  };
  return (
    <div className="flex flex-col gap-2">
      <ul className="m-0 flex list-none flex-col p-0">
        {value.map((f) => (
          <li key={f.url} className="flex min-h-11 items-center gap-2 text-sm">
            <Paperclip aria-hidden className="size-5 shrink-0 text-muted-foreground" strokeWidth={1.75} />
            <span className="min-w-0 flex-1 truncate">{f.name}</span>
            <span dir="ltr" className="shrink-0 text-xs tabular text-muted-foreground">{kb(f.size)}</span>
            <button type="button" aria-label={L("حذف", "Remove")} onClick={() => onChange(value.filter((x) => x.url !== f.url))} className="focus-ring grid size-11 shrink-0 place-items-center rounded-md text-muted-foreground hover:text-destructive">
              <X aria-hidden className="size-5" strokeWidth={1.75} />
            </button>
          </li>
        ))}
      </ul>
      <input
        ref={ref}
        type="file"
        multiple
        hidden
        accept=".pdf,.xlsx,.xls,.csv,.docx,.doc,.dwg,.dxf,.zip,.jpg,.jpeg,.png,.webp,.gif"
        onChange={(e) => void pick(e.target.files)}
      />
      <button type="button" disabled={uploading || value.length >= max} onClick={() => ref.current?.click()} className="focus-ring press flex h-11 items-center justify-center gap-2 self-start rounded-md border-[1.5px] border-border-strong bg-card px-4 text-sm font-semibold disabled:opacity-60">
        {uploading ? <Loader2 aria-hidden className="size-5 animate-spin" /> : <Upload aria-hidden className="size-5" strokeWidth={1.75} />}
        {L("إرفاق ملفات", "Attach files")}
      </button>
      <p className="m-0 text-xs text-muted-foreground">
        {L("PDF، Excel، Word، DWG، ZIP أو صور، حتى 15 ميجابايت للملف. الملفات خاصة ولا يراها إلا من يحق له.", "PDF, Excel, Word, DWG, ZIP or images — up to 15 MB each. Files are private.")}
      </p>
    </div>
  );
}

/**
 * Pay a fee: wallet (instant) or bank transfer + receipt (finance confirms).
 * `onPay` calls /tenders/:id/pay or /bidder/tenders/:id/join.
 */
export function FeePanel({
  amount,
  currency,
  decimals,
  pending,
  onPay,
  onChanged,
  title,
  freeAction,
}: {
  amount: number;
  currency: string;
  decimals: number;
  pending: TenderPayment | null;
  onPay: (m: PayMethod) => Promise<{ bankDetails: BankDetails | null; payment: TenderPayment | null }>;
  onChanged: () => void;
  title: string;
  /** The button when nothing is due: «انشر المناقصة», «انضم إلى المناقصة». */
  freeAction: string;
}) {
  const { L, money } = useMarket();
  const [busy, setBusy] = useState<PayMethod | "receipt" | null>(null);
  const [bank, setBank] = useState<BankDetails | null>(null);
  const [payment, setPayment] = useState<TenderPayment | null>(pending);
  const fileRef = useRef<HTMLInputElement>(null);

  const pay = async (m: PayMethod) => {
    setBusy(m);
    try {
      const r = await onPay(m);
      if (m === "BANK_TRANSFER") {
        setBank(r.bankDetails);
        setPayment(r.payment);
      } else onChanged();
    } catch (err) {
      toast.error(apiError(err, L("تعذّر الدفع", "Payment failed")));
    } finally {
      setBusy(null);
    }
  };

  const receipt = async (files: FileList | null) => {
    const f = files?.[0];
    if (!f || !payment) return;
    setBusy("receipt");
    try {
      const { url } = await apiClient.uploadReceipt(f);
      setPayment(await tendersApi.submitReceipt(payment.id, url));
      toast.success(L("استلمنا الإيصال، وسنراجعه قريبًا", "Receipt received; we will review it soon"));
      onChanged();
    } catch (err) {
      toast.error(apiError(err, L("تعذّر رفع الإيصال", "Could not upload the receipt")));
    } finally {
      setBusy(null);
    }
  };

  const PRIMARY = "focus-ring press flex h-12 items-center justify-center gap-2 rounded-md bg-action px-5 text-[15px] font-semibold text-action-foreground hover:bg-action-hover disabled:opacity-60";
  const SECONDARY = "focus-ring press flex h-12 items-center justify-center gap-2 rounded-md border-[1.5px] border-border-strong bg-card px-5 text-[15px] font-semibold disabled:opacity-60";

  if (payment?.status === "RECEIPT_SUBMITTED") {
    return (
      <section role="status" className="rounded-lg bg-signal-soft p-4 text-sm leading-relaxed text-signal-soft-foreground">
        {L("إيصال التحويل قيد المراجعة. سنُعلمك فور تأكيده.", "Your transfer receipt is under review. We will notify you once confirmed.")}{" "}
        <bdi dir="ltr" className="tabular">({payment.referenceCode})</bdi>
      </section>
    );
  }

  if (amount <= 0) {
    return (
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-card p-4 shadow-1">
        <p className="m-0 text-[15px] font-medium">{title}: {L("مجانًا", "Free")}</p>
        <button type="button" className={PRIMARY} disabled={!!busy} onClick={() => void pay("WALLET")}>
          {busy && <Loader2 aria-hidden className="size-5 animate-spin" />}
          {freeAction}
        </button>
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-4 rounded-lg bg-card p-4 shadow-1">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <p className="m-0 text-[15px] font-medium">{title}</p>
        <bdi dir="ltr" className="text-[22px] font-bold tabular">{money(amount, currency, decimals)}</bdi>
      </div>
      {payment?.status === "REJECTED" && payment.rejectionReason && (
        <p className="m-0 rounded-md bg-destructive-soft px-3 py-2 text-sm text-destructive">{L("رُفض الإيصال السابق: ", "Previous receipt rejected: ")}{payment.rejectionReason}</p>
      )}
      <div className="grid gap-2 sm:grid-cols-2">
        <button type="button" className={PRIMARY} disabled={!!busy} onClick={() => void pay("WALLET")}>
          {busy === "WALLET" ? <Loader2 aria-hidden className="size-5 animate-spin" /> : <Wallet aria-hidden className="size-5" strokeWidth={1.75} />}
          {L("الدفع من المحفظة", "Pay from wallet")}
        </button>
        <button type="button" className={SECONDARY} disabled={!!busy} onClick={() => void pay("BANK_TRANSFER")}>
          {busy === "BANK_TRANSFER" ? <Loader2 aria-hidden className="size-5 animate-spin" /> : <Landmark aria-hidden className="size-5" strokeWidth={1.75} />}
          {L("تحويل بنكي", "Bank transfer")}
        </button>
      </div>
      {(bank || (payment && payment.status === "PENDING")) && (
        <div className="flex flex-col gap-3 border-t border-divider pt-4 text-sm">
          {bank && (
            <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
              {bank.bankName && (<><dt className="text-muted-foreground">{L("البنك", "Bank")}</dt><dd className="m-0">{bank.bankName}</dd></>)}
              {bank.accountName && (<><dt className="text-muted-foreground">{L("اسم الحساب", "Account name")}</dt><dd className="m-0">{bank.accountName}</dd></>)}
              {bank.accountNumber && (<><dt className="text-muted-foreground">{L("رقم الحساب", "Account no.")}</dt><dd dir="ltr" className="m-0 tabular rtl:text-right">{bank.accountNumber}</dd></>)}
              {bank.iban && (<><dt className="text-muted-foreground">IBAN</dt><dd dir="ltr" className="m-0 tabular rtl:text-right">{bank.iban}</dd></>)}
              {bank.instapay && (<><dt className="text-muted-foreground">InstaPay</dt><dd dir="ltr" className="m-0 rtl:text-right">{bank.instapay}</dd></>)}
            </dl>
          )}
          {payment && (
            <p className="m-0">
              {L("اكتب هذا المرجع في ملاحظات التحويل: ", "Write this reference in the transfer note: ")}
              <strong dir="ltr" className="font-bold tabular">{payment.referenceCode}</strong>
            </p>
          )}
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => void receipt(e.target.files)} />
          <button type="button" className={SECONDARY} disabled={!payment || busy === "receipt"} onClick={() => fileRef.current?.click()}>
            {busy === "receipt" ? <Loader2 aria-hidden className="size-5 animate-spin" /> : <Upload aria-hidden className="size-5" strokeWidth={1.75} />}
            {L("رفع صورة الإيصال", "Upload the receipt")}
          </button>
        </div>
      )}
    </section>
  );
}
